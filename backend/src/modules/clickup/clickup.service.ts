import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { decryptSecret, SecretDecryptionError } from '../../common/security/crypto.util';

export interface ClickUpTaskPayload {
  name: string;
  /** Plain-text description. ClickUp shows this field literally (markdown is not rendered). */
  description?: string;
  /** Markdown description. ClickUp renders it as rich text and prefers it over `description`. */
  markdown_content?: string;
  priority?: number; // 1: Urgent, 2: High, 3: Normal, 4: Low
  status?: string;
  tags?: string[];
}

export interface ClickUpTaskSummary {
  id: string;
  name: string;
  url: string;
  status?: string;
  listId?: string;
}

export class ClickUpApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`ClickUp API Error ${status}: ${body}`);
    this.name = 'ClickUpApiError';
  }
}

/**
 * ClickUp's `comment_text` field is plain text, so markdown such as `## heading`,
 * `**bold**` or `[label](url)` would show up literally. Convert it to readable plain text.
 */
export function markdownToPlainText(markdown: string): string {
  return (markdown || '')
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '') // headings
    .replace(/^\s*-{3,}\s*$/gm, '') // horizontal rules
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1 ($2)') // images
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)') // links
    .replace(/\*\*([^*\n]+)\*\*/g, '$1') // bold
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2') // italic
    .replace(/`([^`\n]+)`/g, '$1') // inline code
    .replace(/^>\s?/gm, '') // blockquotes
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

@Injectable()
export class ClickUpService {
  private readonly logger = new Logger(ClickUpService.name);
  private readonly baseUrl = 'https://api.clickup.com/api/v2';

  constructor(private readonly prisma: PrismaService) {}

  async getApiToken(): Promise<string> {
    // 1. Look in environment variable first
    if (process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token) {
      return (process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token)!;
    }

    // 2. Look in database integration table
    const integration = await this.prisma.integration.findUnique({
      where: { provider: 'clickup' },
    });
    if (integration && integration.isActive) {
      try {
        return decryptSecret(integration.encryptedKey);
      } catch (err) {
        if (err instanceof SecretDecryptionError) {
          throw new Error(
            'The saved ClickUp API token can no longer be decrypted (ENCRYPTION_KEY changed since it was saved). Enter the token again on the ClickUp page, or set CLICKUP_API_TOKEN on the server.',
          );
        }
        throw err;
      }
    }

    throw new Error('ClickUp API token is not configured. Please set CLICKUP_API_TOKEN in .env or configure in UI.');
  }

  private async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = await this.getApiToken();
    const headers = {
      'Authorization': token,
      'Content-Type': 'application/json',
      ...((options.headers as any) || {}),
    };

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
      signal: options.signal ?? AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      const errText = await res.text();
      this.logger.error(`ClickUp API error [${res.status}] ${endpoint}: ${errText}`);
      throw new ClickUpApiError(res.status, errText);
    }

    return res.json() as Promise<T>;
  }

  /**
   * A task by its ClickUp ID, or null when it doesn't exist or this token can't see it.
   * Other failures (rate limit, ClickUp down, network) throw, so callers can retry later
   * instead of treating a real task as missing.
   */
  async getTask(taskId: string): Promise<ClickUpTaskSummary | null> {
    try {
      const t = await this.request<any>(`/task/${encodeURIComponent(taskId)}`);
      return {
        id: t.id,
        name: t.name,
        url: t.url || `https://app.clickup.com/t/${t.id}`,
        status: t.status?.status,
        listId: t.list?.id,
      };
    } catch (err) {
      // ClickUp answers 401 "Team not authorized" for tasks in workspaces this token can't access
      if (err instanceof ClickUpApiError && [400, 401, 403, 404].includes(err.status)) {
        return null;
      }
      throw err;
    }
  }

  async verifyAuth(): Promise<{ authenticated: boolean; user?: any }> {
    try {
      const data = await this.request<{ user: any }>('/user');
      return { authenticated: true, user: data.user };
    } catch (err: any) {
      return { authenticated: false };
    }
  }

  async getWorkspaces() {
    const data = await this.request<{ teams: any[] }>('/team');
    return data.teams || [];
  }

  async getSpaces(teamId: string) {
    const data = await this.request<{ spaces: any[] }>(`/team/${teamId}/space`);
    return data.spaces || [];
  }

  async getFolders(spaceId: string) {
    const data = await this.request<{ folders: any[] }>(`/space/${spaceId}/folder`);
    return data.folders || [];
  }

  async getFolderlessLists(spaceId: string) {
    const data = await this.request<{ lists: any[] }>(`/space/${spaceId}/list`);
    return data.lists || [];
  }

  async getListsInFolder(folderId: string) {
    const data = await this.request<{ lists: any[] }>(`/folder/${folderId}/list`);
    return data.lists || [];
  }

  async createTask(listId: string, payload: ClickUpTaskPayload) {
    this.logger.log(`Creating ClickUp task in list ${listId}: "${payload.name}"`);
    return this.request(`/list/${listId}/task`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateTask(taskId: string, payload: Partial<ClickUpTaskPayload>) {
    this.logger.log(`Updating ClickUp task ${taskId}`);
    return this.request(`/task/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async addComment(taskId: string, commentText: string) {
    this.logger.log(`Adding comment to ClickUp task ${taskId}`);
    return this.request(`/task/${taskId}/comment`, {
      method: 'POST',
      body: JSON.stringify({ comment_text: markdownToPlainText(commentText), notify_all: false }),
    });
  }

  async getTasksInList(listId: string) {
    const data = await this.request<{ tasks: any[] }>(`/list/${listId}/task?archived=false`);
    return (data.tasks || []).map(t => ({
      id: t.id,
      title: t.name,
      status: t.status?.status,
      url: t.url,
    }));
  }
}
