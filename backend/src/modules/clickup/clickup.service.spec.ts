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
