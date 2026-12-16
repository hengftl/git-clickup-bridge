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

    if (msg.includes('fix') || msg.includes('bug') || msg.includes('patch') || msg.includes('issue')) {
      category = 'Bug Fix';
      priority = 'HIGH';
    } else if (msg.includes('refactor') || msg.includes('clean') || msg.includes('reorganize')) {
      category = 'Refactoring';
      priority = 'LOW';
    } else if (msg.includes('doc') || msg.includes('readme') || allMarkdown) {
      category = 'Documentation';
      priority = 'LOW';
    } else if (msg.includes('chore') || msg.includes('bump') || msg.includes('deps') || allLockfiles) {
      category = 'Maintenance';
      priority = 'LOW';
    }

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
      confidenceScore: 0.88,
      reasoning: `Categorized as ${category} with recommended action ${action} based on commit message semantic analysis and file change distribution.`,
      recommendedAction: action,
      targetExistingTaskId,
    };
  }
}
