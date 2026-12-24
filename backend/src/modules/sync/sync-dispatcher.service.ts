import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ClickUpService } from '../clickup/clickup.service';
import { AIService } from '../ai/ai.service';
import { DecisionEngineService, isBranchMonitored } from '../decision/decision-engine.service';
import { ActionDecision, OperatingMode, SuggestionStatus } from '@prisma/client';
import { ClickUpTaskSummary } from '../clickup/clickup.service';
import { extractClickUpTaskIds } from './task-references';

const MAX_LISTED_FILES = 15;

/** Comment body for a commit that references a task: what was committed, no AI prose. */
export function formatLinkedCommitDescription(commit: {
  message: string;
  changedFiles?: string[];
  additions?: number;
  deletions?: number;
}): string {
  const [subject, ...rest] = (commit.message || '').split('\n');
  const body = rest.join('\n').trim();
  const files = commit.changedFiles || [];

  const parts = [`**${subject.trim()}**`];
  if (body) parts.push(body);
  if (files.length > 0) {
    const listed = files.slice(0, MAX_LISTED_FILES).map((f) => `- \`${f}\``);
    if (files.length > MAX_LISTED_FILES) listed.push(`- …and ${files.length - MAX_LISTED_FILES} more`);
    parts.push(
      `Changed ${files.length} file(s) (+${commit.additions ?? 0} / -${commit.deletions ?? 0}):\n${listed.join('\n')}`,
    );
  }
  return parts.join('\n\n');
}

export interface ProcessCommitOptions {
  /**
   * Branch to check against the repository's branch filters. Defaults to the commit's branch.
   * Pull requests pass their base branch here (e.g. `main`), since the head branch is usually
   * a feature branch.
   */
  filterBranch?: string;
}

@Injectable()
export class SyncDispatcherService {
  private readonly logger = new Logger(SyncDispatcherService.name);
  private readonly inFlightCommitIds = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clickUpService: ClickUpService,
    private readonly aiService: AIService,
    private readonly decisionEngine: DecisionEngineService,
  ) {}

  /**
   * Process a commit through AI Analysis, Decision Engine, and ClickUp Sync.
   *
   * Idempotent per commit: a commit that already has a suggestion is never analyzed again,
   * so the same SHA arriving via push + pull_request, or a webhook retry, cannot create a
   * duplicate ClickUp task. A previously FAILED sync is retried instead of re-analyzed.
   */
  async processCommit(commitId: string, options: ProcessCommitOptions = {}) {
    if (this.inFlightCommitIds.has(commitId)) {
      this.logger.log(`Commit ${commitId} is already being processed. Skipping concurrent run.`);
      return null;
    }
    this.inFlightCommitIds.add(commitId);
    try {
      return await this.processCommitOnce(commitId, options);
    } finally {
      this.inFlightCommitIds.delete(commitId);
    }
  }

  private async processCommitOnce(commitId: string, options: ProcessCommitOptions) {
    const commit = await this.prisma.commit.findUnique({
      where: { id: commitId },
      include: {
        repository: {
          include: { config: true },
        },
      },
    });

    if (!commit) {
      throw new Error(`Commit ${commitId} not found`);
    }

    const repo = commit.repository;
    const config = repo.config;
    const filterBranch = options.filterBranch || commit.branch;

    // 0a. Idempotency: never analyze the same commit twice
    const existingSuggestion = await this.prisma.taskSuggestion.findFirst({
      where: { commitId: commit.id },
      orderBy: { createdAt: 'desc' },
    });
    if (existingSuggestion) {
      if (
        existingSuggestion.status === SuggestionStatus.FAILED &&
        existingSuggestion.action !== ActionDecision.IGNORE &&
        (config?.targetListId || existingSuggestion.targetClickUpTaskId)
      ) {
        this.logger.log(
          `Commit ${commit.sha.slice(0, 7)} has a FAILED suggestion ${existingSuggestion.id}; retrying ClickUp sync.`,
        );
        await this.executeClickUpSync(existingSuggestion.id, config?.targetListId || '', commit);
      } else {
        this.logger.log(
          `Commit ${commit.sha.slice(0, 7)} already has suggestion ${existingSuggestion.id} (${existingSuggestion.status}). Skipping.`,
        );
      }
      return existingSuggestion;
    }

    // 0b. Branch filter before any GitHub/ClickUp/AI calls (saves AI quota)
    if (!isBranchMonitored(config, filterBranch)) {
      this.logger.log(
        `Branch '${filterBranch}' is not monitored for ${repo.fullName}. Skipping analysis of ${commit.sha.slice(0, 7)}.`,
      );
      return null;
    }

    // 0c. The commit names a ClickUp task (CU-<id> or a task link): update that task directly.
    // An explicit reference beats any AI guess, and needs no AI call at all.
    const linkedSuggestion = await this.processLinkedTask(commit, config);
    if (linkedSuggestion) return linkedSuggestion;

    // 1. Gather existing tasks in the target ClickUp list for contextual duplicate prevention
    let existingTasks: Array<{ id: string; title: string; status?: string }> = [];
    if (config?.targetListId) {
      try {
        existingTasks = await this.clickUpService.getTasksInList(config.targetListId);
      } catch (err: any) {
        this.logger.warn(`Could not fetch existing ClickUp tasks: ${err.message}`);
      }
    }

    // 2. Perform AI Analysis, with the key of whoever added the repository
    const aiInput = {
      commitSha: commit.sha,
      commitMessage: commit.message,
      branchName: commit.branch,
      authorName: commit.authorName || undefined,
      changedFiles: commit.changedFiles,
      additions: commit.additions,
      deletions: commit.deletions,
      rawDiff: commit.rawDiff || undefined,
      existingTasks,
      customInstructions: config?.customInstructions || undefined,
    };
    const aiOutput = await this.aiService.analyze(aiInput, repo);
    if (!aiOutput) {
      this.logger.log(
        `Commit ${commit.sha.slice(0, 7)} waits: whoever added ${repo.fullName} has used up the trial and has no AI key.`,
      );
      await this.prisma.commit.update({
        where: { id: commit.id },
        data: { awaitingKeyBranch: filterBranch },
      });
      return null;
    }

    // 2b. Only trust a target task the AI picked from the real list; an invented ID would
    // make the sync fail (or comment on a task that has nothing to do with this commit).
    if (aiOutput.targetExistingTaskId) {
      const knownTaskIds = new Set(existingTasks.map((t) => t.id));
      if (!knownTaskIds.has(aiOutput.targetExistingTaskId)) {
        this.logger.warn(
          `AI suggested target task "${aiOutput.targetExistingTaskId}" for ${commit.sha.slice(0, 7)}, but it is not in the target list. Ignoring it.`,
        );
        aiOutput.targetExistingTaskId = undefined;
      }
    }

    // 3. Store AI Analysis record
    const analysis = await this.prisma.aIAnalysisResult.create({
      data: {
        commitId: commit.id,
        taskTitle: aiOutput.taskTitle,
        taskDescription: aiOutput.taskDescription,
        developmentObjective: aiOutput.developmentObjective,
        implementationSummary: aiOutput.implementationSummary,
        technicalDetails: aiOutput.technicalDetails,
        affectedModules: aiOutput.affectedModules,
        category: aiOutput.category,
        suggestedPriority: aiOutput.suggestedPriority,
        confidenceScore: aiOutput.confidenceScore,
        rawReasoning: aiOutput.reasoning,
      },
    });

    // 4. Run Decision Engine
    const decision = this.decisionEngine.evaluate(aiOutput, config, filterBranch);

    // 5. Store Task Suggestion
    const suggestion = await this.prisma.taskSuggestion.create({
      data: {
        repositoryId: repo.id,
        commitId: commit.id,
        analysisId: analysis.id,
        action: decision.action,
        status: decision.status,
        proposedTitle: decision.proposedTitle,
        proposedDescription: decision.proposedDescription,
        targetClickUpTaskId: decision.targetClickUpTaskId,
        confidenceScore: decision.confidenceScore,
        decisionReason: decision.decisionReason,
      },
    });

    // 6. If decision is APPROVED, perform immediate sync to ClickUp
    if (decision.status === SuggestionStatus.APPROVED && config?.targetListId) {
      await this.executeClickUpSync(suggestion.id, config.targetListId, commit);
    } else {
      this.logger.log(
        `Suggestion ${suggestion.id} kept at status ${decision.status}. Awaiting manual approval or ignored.`,
      );
    }

    return suggestion;
  }

  /**
   * If the commit references a ClickUp task that exists and this token can see, create an
   * UPDATE_TASK suggestion for it (synced right away unless the repo is in REVIEW mode) and
   * return it. Returns null when there's no usable reference, so the AI flow runs instead.
   */
  private async processLinkedTask(commit: any, config: any) {
    const shortSha = commit.sha.slice(0, 7);
    const referencedIds = extractClickUpTaskIds(commit.message);
    if (referencedIds.length === 0) return null;

    // Only the first reference that resolves is updated. getTask throws when ClickUp itself
    // fails (not for a missing task), so the webhook is retried rather than mis-processed.
    let task: ClickUpTaskSummary | null = null;
    for (const id of referencedIds) {
      task = await this.clickUpService.getTask(id);
      if (task) break;
      this.logger.warn(
        `Commit ${shortSha} references ClickUp task ${id}, which doesn't exist or isn't accessible with this token.`,
      );
    }
    if (!task) {
      this.logger.log(`No referenced ClickUp task of ${shortSha} is accessible; falling back to AI analysis.`);
      return null;
    }

    const ignored = referencedIds.filter((id) => id !== task!.id.toLowerCase());
    if (ignored.length > 0) {
      this.logger.log(`Commit ${shortSha} updates task ${task.id}; other references not updated: ${ignored.join(', ')}.`);
    }

    const inReview = config?.operatingMode === OperatingMode.REVIEW;
    const suggestion = await this.prisma.taskSuggestion.create({
      data: {
        repositoryId: commit.repository.id,
        commitId: commit.id,
        action: ActionDecision.UPDATE_TASK,
        status: inReview ? SuggestionStatus.PENDING_REVIEW : SuggestionStatus.APPROVED,
        proposedTitle: task.name,
        proposedDescription: formatLinkedCommitDescription(commit),
        targetClickUpTaskId: task.id,
        confidenceScore: 1,
        decisionReason:
          `Commit references ClickUp task ${task.id} ("${task.name}") directly, so no AI analysis was needed.` +
          (inReview ? ' Repository is in REVIEW mode: approve to post the update.' : ''),
      },
    });

    if (inReview) {
      this.logger.log(`Linked update for task ${task.id} from ${shortSha} is waiting for review.`);
    } else {
      // Updating an existing task needs no target list
      await this.executeClickUpSync(suggestion.id, config?.targetListId || task.listId || '', commit);
    }
    return suggestion;
  }

  /**
   * Execute actual ClickUp task creation, update, or activity comment
   */
  async executeClickUpSync(suggestionId: string, listId: string, commitParam?: any) {
    const startTime = Date.now();
    const suggestion = await this.prisma.taskSuggestion.findUnique({
      where: { id: suggestionId },
      include: {
        commit: { include: { repository: true } },
        analysis: true,
      },
    });

    if (!suggestion) throw new Error(`Suggestion ${suggestionId} not found`);

    if (suggestion.status === SuggestionStatus.SYNCED) {
      this.logger.log(`Suggestion ${suggestion.id} is already synced to ClickUp. Skipping.`);
      return;
    }

    const commit = commitParam || suggestion.commit;
    const repo = commit?.repository;
    const repoId = repo?.id || suggestion.repositoryId;
    const shortSha = commit?.sha ? commit.sha.slice(0, 7) : 'unknown';
    const commitUrl = commit?.url || '#';
    const author = commit?.authorName || 'developer';

    // Set once ClickUp has accepted the write. After that point a local failure must not mark
    // the suggestion FAILED, or a retry would create a duplicate task/comment in ClickUp.
    let remoteWriteTaskId: string | undefined;

    try {
      // Target task for UPDATE_TASK / ADD_ACTIVITY. Without one we create a new task below,
      // rather than guessing (e.g. "the most recently synced task", which is often unrelated).
      const targetTaskId = suggestion.targetClickUpTaskId || undefined;

      if (
        (suggestion.action === ActionDecision.UPDATE_TASK ||
          suggestion.action === ActionDecision.ADD_ACTIVITY) &&
        targetTaskId
      ) {
        const prefix =
          suggestion.action === ActionDecision.ADD_ACTIVITY
            ? '💬 **Activity via Git-ClickUp Bridge**'
            : '🔄 **Update via Git-ClickUp Bridge**';

        await this.clickUpService.addComment(
          targetTaskId,
          `${prefix}\n\n${suggestion.proposedDescription}\n\nCommit: [${shortSha}](${commitUrl}) by @${author}`,
        );
        remoteWriteTaskId = targetTaskId;

        const taskUrl = `https://app.clickup.com/t/${targetTaskId}`;

        if (commit?.sha) {
          await this.prisma.clickUpTask.updateMany({
            where: { clickUpId: targetTaskId },
            data: { lastSyncedAt: new Date(), linkedCommitShas: { push: commit.sha } },
          });
        }

        await this.prisma.taskSuggestion.update({
          where: { id: suggestion.id },
          data: {
            status: SuggestionStatus.SYNCED,
            clickupTaskId: targetTaskId,
            clickupTaskUrl: taskUrl,
          },
        });

        await this.prisma.syncLog.create({
          data: {
            repositoryId: repoId,
            suggestionId: suggestion.id,
            action: suggestion.action,
            clickUpTaskId: targetTaskId,
            status: 'SUCCESS',
            durationMs: Date.now() - startTime,
            details: { taskUrl, commitSha: commit?.sha },
          },
        });

        this.logger.log(
          `Successfully posted ${suggestion.action} to ClickUp task ${targetTaskId} for suggestion ${suggestion.id}`,
        );
        return;
      }

      if (suggestion.action === ActionDecision.IGNORE) {
        await this.prisma.taskSuggestion.update({
          where: { id: suggestion.id },
          data: { status: SuggestionStatus.REJECTED },
        });
        return;
      }

      // CREATE_TASK (or fallback when UPDATE_TASK / ADD_ACTIVITY has no existing target task)
      if (suggestion.action !== ActionDecision.CREATE_TASK) {
        this.logger.warn(
          `Suggestion ${suggestion.id} has action ${suggestion.action} without a targetClickUpTaskId; creating a new ClickUp task instead.`,
        );
      }

      const priorityMap: Record<string, number> = {
        URGENT: 1,
        HIGH: 2,
        NORMAL: 3,
        LOW: 4,
      };
      const priority = suggestion.analysis ? priorityMap[suggestion.analysis.suggestedPriority] || 3 : 3;

      const taskRes = await this.clickUpService.createTask(listId, {
        name: suggestion.proposedTitle,
        markdown_content: `${suggestion.proposedDescription}\n\n**Commit Reference:** [${shortSha}](${commitUrl}) by @${author}`,
        priority,
        tags: suggestion.analysis?.affectedModules || [],
      });

      const clickupId = taskRes.id;
      const clickupUrl = taskRes.url || `https://app.clickup.com/t/${clickupId}`;
      remoteWriteTaskId = clickupId;

      // Mark synced right away so nothing after this point can lead to a duplicate task
      await this.prisma.taskSuggestion.update({
        where: { id: suggestion.id },
        data: {
          status: SuggestionStatus.SYNCED,
          clickupTaskId: clickupId,
          clickupTaskUrl: clickupUrl,
        },
      });

      // Save local ClickUp task mapping
      await this.prisma.clickUpTask.upsert({
        where: { clickUpId: clickupId },
        create: {
          clickUpId: clickupId,
          url: clickupUrl,
          title: suggestion.proposedTitle,
          description: suggestion.proposedDescription,
          listId,
          repositoryId: repoId,
          linkedCommitShas: commit?.sha ? [commit.sha] : [],
        },
        update: {
          lastSyncedAt: new Date(),
          ...(commit?.sha ? { linkedCommitShas: { push: commit.sha } } : {}),
        },
      });

      // Add commit link comment (best-effort: the task already exists)
      if (commit?.message) {
        try {
          await this.clickUpService.addComment(
            clickupId,
            `🚀 **Git-ClickUp Bridge Sync**\nLinked commit [${shortSha}](${commitUrl}): "${commit.message.split('\n')[0]}"`,
          );
        } catch (commentErr: any) {
          this.logger.warn(
            `Created ClickUp task ${clickupId} but could not add the commit link comment: ${commentErr.message}`,
          );
        }
      }

      // Record Sync Log
      await this.prisma.syncLog.create({
        data: {
          repositoryId: repoId,
          suggestionId: suggestion.id,
          action: 'CREATE_TASK',
          clickUpTaskId: clickupId,
          status: 'SUCCESS',
          durationMs: Date.now() - startTime,
          details: { taskUrl: clickupUrl, commitSha: commit?.sha },
        },
      });

      this.logger.log(`Successfully created ClickUp task ${clickupId} for suggestion ${suggestion.id}`);
    } catch (err: any) {
      if (remoteWriteTaskId) {
        // ClickUp already has the task/comment; only local bookkeeping failed. Don't retry.
        this.logger.error(
          `ClickUp write for suggestion ${suggestion.id} succeeded (task ${remoteWriteTaskId}) but local bookkeeping failed: ${err.message}`,
        );
        await this.prisma.taskSuggestion
          .update({
            where: { id: suggestion.id },
            data: {
              status: SuggestionStatus.SYNCED,
              clickupTaskId: remoteWriteTaskId,
              clickupTaskUrl: `https://app.clickup.com/t/${remoteWriteTaskId}`,
            },
          })
          .catch(() => undefined);
        return;
      }

      this.logger.error(
        `Failed to synchronize ClickUp task for suggestion ${suggestion.id}: ${err.message}`,
      );
      await this.prisma.taskSuggestion.update({
        where: { id: suggestion.id },
        data: { status: SuggestionStatus.FAILED },
      });
      await this.prisma.syncLog.create({
        data: {
          repositoryId: repoId,
          suggestionId: suggestion.id,
          action: suggestion.action,
          status: 'FAILED',
          durationMs: Date.now() - startTime,
          errorMessage: err.message,
        },
      });
      throw err;
    }
  }
}
