import { Injectable } from '@nestjs/common';
import { AIAnalysisInput, AIAnalysisOutput, IAIProvider } from '../interfaces/ai-provider.interface';
import { redactSensitiveData } from '../../../common/security/redact.util';

@Injectable()
export class HeuristicProvider implements IAIProvider {
  async analyzeCommit(input: AIAnalysisInput): Promise<AIAnalysisOutput> {
    const cleanMsg = redactSensitiveData(input.commitMessage || '');
    const msg = cleanMsg.toLowerCase();
    const files = input.changedFiles || [];

    // Category detection
    let category: AIAnalysisOutput['category'] = 'Feature';
    let priority: AIAnalysisOutput['suggestedPriority'] = 'NORMAL';
    let action: AIAnalysisOutput['recommendedAction'] = 'CREATE_TASK';

    const allMarkdown = files.length > 0 && files.every((f) => f.endsWith('.md'));
    const allLockfiles =
      files.length > 0 &&
      files.every((f) => f.endsWith('.lock') || f.endsWith('package-lock.json') || f.endsWith('yarn.lock'));

    // Conventional-commit type (e.g. "fix(auth): ...") is the strongest signal we have
    const subject = msg.split('\n')[0];
    const conventionalType = subject.match(/^(\w+)(\([^)]*\))?!?:/)?.[1];

    // Whole-word matching, so "docker" isn't "docs" and "prefix" isn't "fix"
    const BUG_RE = /\b(fix|fixes|fixed|hotfix|bug|bugs|bugfix|patch|issue)\b/;
    const REFACTOR_RE = /\b(refactor|refactors|refactored|cleanup|clean up|reorganize|restructure)\b/;
    const DOCS_RE = /\b(docs?|documentation|readme)\b/;
    const CHORE_RE = /\b(chore|bump|bumps|deps|dependencies|dependency)\b/;

    const typeCategory: Record<string, AIAnalysisOutput['category']> = {
      feat: 'Feature',
      feature: 'Feature',
      fix: 'Bug Fix',
      hotfix: 'Bug Fix',
      refactor: 'Refactoring',
      perf: 'Refactoring',
      docs: 'Documentation',
      chore: 'Maintenance',
      build: 'Maintenance',
      ci: 'Maintenance',
      deps: 'Maintenance',
    };

    if (conventionalType && typeCategory[conventionalType]) {
      category = typeCategory[conventionalType];
    } else if (BUG_RE.test(msg)) {
      category = 'Bug Fix';
    } else if (REFACTOR_RE.test(msg)) {
      category = 'Refactoring';
    } else if (DOCS_RE.test(msg) || allMarkdown) {
      category = 'Documentation';
    } else if (CHORE_RE.test(msg) || allLockfiles) {
      category = 'Maintenance';
    }

    if (category === 'Bug Fix') priority = 'HIGH';
    else if (category !== 'Feature') priority = 'LOW';

    // Action decision heuristics
    const isTiny = (input.additions || 0) + (input.deletions || 0) < 5 && files.length <= 1;
    const isLockfileOnly =
      allLockfiles ||
      (files.length === 1 && (files[0].includes('lock') || files[0].includes('.git')));

    if (isLockfileOnly) {
      action = 'IGNORE';
    } else if (isTiny && category === 'Documentation') {
      action = 'ADD_ACTIVITY';
    }

    // Check if matching an existing task
    let targetExistingTaskId: string | undefined;
    if (input.existingTasks && input.existingTasks.length > 0) {
      for (const t of input.existingTasks) {
        if (
          (t.title && msg.includes(t.title.toLowerCase())) ||
          (t.id && msg.includes(t.id.toLowerCase()))
        ) {
          action = 'UPDATE_TASK';
          targetExistingTaskId = t.id;
          break;
        }
      }
    }

    const titleWords = cleanMsg
      .split('\n')[0]
      .replace(/^(feat|fix|chore|docs|refactor|test)(\(.*\))?:\s*/i, '')
      .trim();
    const taskTitle =
      titleWords.length > 5
        ? titleWords.charAt(0).toUpperCase() + titleWords.slice(1)
        : `Implement: ${cleanMsg.slice(0, 40)}`;

    const modules = Array.from(new Set(files.map((f) => f.split('/')[0] || f.split('\\')[0]))).filter(
      Boolean,
    );

    return {
      taskTitle: taskTitle.slice(0, 100),
      taskDescription: `### Context\nThis task was automatically synthesized by Git-ClickUp Bridge for commit \`${input.commitSha.slice(0, 7)}\` on branch \`${input.branchName}\`.\n\n### Commit Summary\n> ${cleanMsg}\n\n### Changed Modules\n${modules.map((m) => `- \`${m}\``).join('\n') || '- Global'}`,
      developmentObjective: `Address and implement changes designated in commit ${input.commitSha.slice(0, 7)}: "${titleWords}".`,
      implementationSummary: `- Modified ${files.length} file(s) across branch ${input.branchName}.\n- Added ${input.additions || 0} line(s) and deleted ${input.deletions || 0} line(s).\n- Category assessed as ${category}.`,
      technicalDetails: `Touched entities:\n${files.slice(0, 10).map((f) => `  * ${f}`).join('\n') || '  * (Not available)'}`,
      affectedModules: modules.slice(0, 6),
      category,
      suggestedPriority: priority,
      confidenceScore: this.scoreConfidence(action, Boolean(conventionalType), files.length, input),
      reasoning: `Categorized as ${category} with recommended action ${action} based on commit message semantic analysis and file change distribution.`,
      recommendedAction: action,
      targetExistingTaskId,
    };
  }

  /**
   * Keyword rules are a guess, not an analysis. Their confidence stays below the default
   * auto-approve threshold (0.80), so in AUTOMATIC mode heuristic results go to the Review
   * Center instead of creating a ClickUp task for every commit. Teams that trust the
   * heuristic can lower the repository's autoApproveMinScore.
   */
  private scoreConfidence(
    action: AIAnalysisOutput['recommendedAction'],
    hasConventionalType: boolean,
    fileCount: number,
    input: AIAnalysisInput,
  ): number {
    // Lockfile-only commits are reliably noise
    if (action === 'IGNORE') return 0.9;

    let score = 0.5;
    if (hasConventionalType) score += 0.15;
    if (fileCount > 0) score += 0.05;
    if (input.rawDiff) score += 0.05;
    return Math.min(HEURISTIC_MAX_CONFIDENCE, Number(score.toFixed(2)));
  }
}

export const HEURISTIC_MAX_CONFIDENCE = 0.75;
