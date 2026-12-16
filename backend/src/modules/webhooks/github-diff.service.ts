import { Injectable, Logger } from '@nestjs/common';

export interface CommitDiffStats {
  additions: number;
  deletions: number;
  changedFiles: string[];
  rawDiff?: string;
}

@Injectable()
export class GitHubDiffService {
  private readonly logger = new Logger(GitHubDiffService.name);
  private readonly maxDiffBytes = 24_000;

  async fetchCommitDiff(repoFullName: string, sha: string): Promise<CommitDiffStats | null> {
    if (!repoFullName || !sha || !/^[0-9a-f]{7,40}$/i.test(sha)) {
      return null;
    }

    const token = process.env.GITHUB_TOKEN?.trim();
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'git-clickup-bridge',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const url = `https://api.github.com/repos/${repoFullName}/commits/${sha}`;
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        this.logger.warn(
          `GitHub diff fetch skipped for ${repoFullName}@${sha.slice(0, 7)} (HTTP ${res.status}).`,
        );
        return null;
      }

      const data: any = await res.json();
      const files: any[] = Array.isArray(data.files) ? data.files : [];

      const changedFiles = files.map((f) => f.filename).filter(Boolean);
      const patchChunks: string[] = [];
      let totalLength = 0;

      for (const file of files) {
        if (!file.patch) continue;
        const chunk = `--- ${file.filename} (+${file.additions || 0}/-${file.deletions || 0})\n${file.patch}\n`;
        if (totalLength + chunk.length > this.maxDiffBytes) {
          patchChunks.push(chunk.slice(0, Math.max(0, this.maxDiffBytes - totalLength)));
          break;
        }
        patchChunks.push(chunk);
        totalLength += chunk.length;
      }

      return {
        additions: Number(data.stats?.additions) || 0,
        deletions: Number(data.stats?.deletions) || 0,
        changedFiles,
        rawDiff: patchChunks.length > 0 ? patchChunks.join('\n') : undefined,
      };
    } catch (err: any) {
      this.logger.warn(`GitHub diff fetch error for ${repoFullName}@${sha.slice(0, 7)}: ${err.message}`);
      return null;
    }
  }
}
