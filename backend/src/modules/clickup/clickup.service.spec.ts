import { ClickUpService, markdownToPlainText } from './clickup.service';

describe('ClickUpService', () => {
  it('converts markdown to readable plain text for comments', () => {
    const md = [
      '🔄 **Update via Git-ClickUp Bridge**',
      '',
      '## 🎯 Development Objective',
      'Use `AuthService` and *rotate* tokens.',
      '',
      '---',
      'Commit: [abc1234](https://github.com/acme/app/commit/abc1234) by @dev',
    ].join('\n');

    const text = markdownToPlainText(md);

    expect(text).not.toMatch(/\*\*|##|`|\]\(/);
    expect(text).toContain('Update via Git-ClickUp Bridge');
    expect(text).toContain('🎯 Development Objective');
    expect(text).toContain('Use AuthService and rotate tokens.');
    expect(text).toContain('abc1234 (https://github.com/acme/app/commit/abc1234)');
  });

  describe('getTask', () => {
    const respond = (status: number, body: any) =>
      jest.spyOn(global, 'fetch' as any).mockResolvedValue({
        ok: status < 400,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body),
      } as any);

    beforeEach(() => {
      process.env.CLICKUP_API_TOKEN = 'pk_test';
    });
    afterEach(() => {
      jest.restoreAllMocks();
      delete process.env.CLICKUP_API_TOKEN;
    });

    it('returns a summary of an existing task', async () => {
      respond(200, { id: 'abc12345', name: 'Login page', url: 'https://app.clickup.com/t/abc12345', status: { status: 'to do' }, list: { id: 'list-1' } });
      await expect(new ClickUpService({} as any).getTask('abc12345')).resolves.toEqual({
        id: 'abc12345',
        name: 'Login page',
        url: 'https://app.clickup.com/t/abc12345',
        status: 'to do',
        listId: 'list-1',
      });
    });

    it('returns null for a missing task or one in another workspace', async () => {
      respond(401, { err: 'Team not authorized', ECODE: 'OAUTH_027' });
      await expect(new ClickUpService({} as any).getTask('abc12345')).resolves.toBeNull();
      jest.restoreAllMocks();
      respond(404, { err: 'Task not found' });
      await expect(new ClickUpService({} as any).getTask('abc12345')).resolves.toBeNull();
    });

    it('throws when ClickUp itself fails, so callers can retry', async () => {
      respond(503, { err: 'unavailable' });
      await expect(new ClickUpService({} as any).getTask('abc12345')).rejects.toThrow(/503/);
    });
  });

  it('sends comments as plain text', async () => {
    process.env.CLICKUP_API_TOKEN = 'pk_test';
    const fetchMock = jest
      .spyOn(global, 'fetch' as any)
      .mockResolvedValue({ ok: true, json: async () => ({}) } as any);
    try {
      await new ClickUpService({} as any).addComment('task-1', '**Bold** [link](https://x.y)');
      const body = JSON.parse((fetchMock.mock.calls[0][1] as any).body);
      expect(body.comment_text).toBe('Bold link (https://x.y)');
    } finally {
      fetchMock.mockRestore();
      delete process.env.CLICKUP_API_TOKEN;
    }
  });
});
