import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ClickUpService } from '../clickup/clickup.service';
import { AIService } from '../ai/ai.service';
import { DecisionEngineService } from '../decision/decision-engine.service';
import { ActionDecision, SuggestionStatus } from '@prisma/client';

@Injectable()
export class SyncDispatcherService {
  private readonly logger = new Logger(SyncDispatcherService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clickUpService: ClickUpService,
    private readonly aiService: AIService,
    private readonly decisionEngine: DecisionEngineService,
  ) {}

  /**
   * Process a commit through AI Analysis, Decision Engine, and ClickUp Sync.
   */
  async processCommit(commitId: string) {
    const startTime = Date.now();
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

    // 1. Gather existing tasks in the target ClickUp list for contextual duplicate prevention
    let existingTasks: Array<{ id: string; title: string; status?: string }> = [];
    if (config?.targetListId) {
      try {
        existingTasks = await this.clickUpService.getTasksInList(config.targetListId);
      } catch (err: any) {
        this.logger.warn(`Could not fetch existing ClickUp tasks: ${err.message}`);
      }
    }

    // 2. Perform AI Analysis
    const aiOutput = await this.aiService.analyze({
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
    });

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
    const decision = this.decisionEngine.evaluate(aiOutput, config, commit.branch);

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
      await this.executeClickUpSync(suggestion.id, config.targetListId, commit, aiOutput);
    } else {
      this.logger.log(`Suggestion ${suggestion.id} kept at status ${decision.status}. Awaiting manual approval or ignored.`);
    }

    return suggestion;
  }

  /**
   * Execute actual ClickUp task creation or update
   */
  async executeClickUpSync(suggestionId: string, listId: string, commitParam?: any, aiOutputParam?: any) {
    const startTime = Date.now();
    const suggestion = await this.prisma.taskSuggestion.findUnique({
      where: { id: suggestionId },
      include: {
        commit: { include: { repository: true } },
        analysis: true,
      },
    });

    if (!suggestion) throw new Error(`Suggestion ${suggestionId} not found`);

    const commit = commitParam || suggestion.commit;
    const repo = commit?.repository;

    try {
      if (suggestion.action === ActionDecision.CREATE_TASK) {
        // Priority mapping: URGENT: 1, HIGH: 2, NORMAL: 3, LOW: 4
        const priorityMap: Record<string, number> = {
          URGENT: 1,
          HIGH: 2,
          NORMAL: 3,
          LOW: 4,
        };
        const priority = suggestion.analysis ? priorityMap[suggestion.analysis.suggestedPriority] || 3 : 3;

        const taskRes = await this.clickUpService.createTask(listId, {
          name: suggestion.proposedTitle,
          description: `${suggestion.proposedDescription}\n\n**Commit Reference:** [${commit.sha.slice(0, 7)}](${commit.url || '#'}) by @${commit.authorName || 'developer'}`,
          priority,
          tags: suggestion.analysis?.affectedModules || [],
        });

        const clickupId = taskRes.id;
        const clickupUrl = taskRes.url || `https://app.clickup.com/t/${clickupId}`;

        // Save local ClickUp task mapping
        await this.prisma.clickUpTask.upsert({
          where: { clickUpId: clickupId },
          create: {
            clickUpId: clickupId,
            url: clickupUrl,
            title: suggestion.proposedTitle,
            description: suggestion.proposedDescription,
            listId,
            repositoryId: repo.id,
            linkedCommitShas: [commit.sha],
          },
          update: {
            linkedCommitShas: { push: commit.sha },
          },
        });

        // Update Suggestion state
        await this.prisma.taskSuggestion.update({
          where: { id: suggestion.id },
          data: {
            status: SuggestionStatus.SYNCED,
            clickupTaskId: clickupId,
            clickupTaskUrl: clickupUrl,
          },
        });

        // Add commit link comment
        await this.clickUpService.addComment(
          clickupId,
          `🚀 **Git-ClickUp Bridge Sync**\nLinked commit [${commit.sha.slice(0, 7)}](${commit.url || '#'}): "${commit.message.split('\n')[0]}"`,
        );

        // Record Sync Log
        await this.prisma.syncLog.create({
          data: {
            repositoryId: repo.id,
            suggestionId: suggestion.id,
            action: 'CREATE_TASK',
            clickUpTaskId: clickupId,
            status: 'SUCCESS',
            durationMs: Date.now() - startTime,
            details: { taskUrl: clickupUrl, commitSha: commit.sha },
          },
        });

        this.logger.log(`Successfully created ClickUp task ${clickupId} for suggestion ${suggestion.id}`);
      } else if (suggestion.action === ActionDecision.UPDATE_TASK && suggestion.targetClickUpTaskId) {
        const taskId = suggestion.targetClickUpTaskId;
        await this.clickUpService.addComment(
          taskId,
          `🔄 **Update via Git-ClickUp Bridge**\n\n${suggestion.proposedDescription}\n\nCommit: [${commit.sha.slice(0, 7)}](${commit.url || '#'})`,
        );

        await this.prisma.taskSuggestion.update({
          where: { id: suggestion.id },
          data: {
            status: SuggestionStatus.SYNCED,
            clickupTaskId: taskId,
          },
        });

        await this.prisma.syncLog.create({
          data: {
            repositoryId: repo.id,
            suggestionId: suggestion.id,
            action: 'UPDATE_TASK',
            clickUpTaskId: taskId,
            status: 'SUCCESS',
            durationMs: Date.now() - startTime,
          },
        });
      }
    } catch (err: any) {
      this.logger.error(`Failed to synchronize ClickUp task for suggestion ${suggestion.id}: ${err.message}`);
      await this.prisma.taskSuggestion.update({
        where: { id: suggestion.id },
        data: { status: SuggestionStatus.FAILED },
      });
      await this.prisma.syncLog.create({
        data: {
          repositoryId: repo.id,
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
