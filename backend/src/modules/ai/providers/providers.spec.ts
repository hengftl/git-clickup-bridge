import { ClaudeProvider } from './claude.provider';
import { OpenAIProvider } from './openai.provider';
import { QWEN_REGION_URLS, QwenProvider } from './qwen.provider';

const input = { commitSha: 'abc', commitMessage: 'feat: x', branchName: 'main' };
const [SINGAPORE, BEIJING] = QWEN_REGION_URLS;

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('AI providers', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  describe('Qwen', () => {
    const qwen = new QwenProvider(new OpenAIProvider());
    const answer = (singapore: number | null, beijing: number | null) =>
      fetchMock.mockImplementation(async (url: any) => {
        const status = String(url).startsWith(SINGAPORE) ? singapore : beijing;
        if (status === null) throw new Error('unreachable');
        return json(status);
      });

    it.each([
      ['works in Singapore', 200, 401, { rejected: false, baseURL: SINGAPORE }],
      ['works in Beijing', 401, 200, { rejected: false, baseURL: BEIJING }],
      ['works in Beijing while Singapore is down', null, 200, { rejected: false, baseURL: BEIJING }],
      ['is refused everywhere', 401, 401, { rejected: true }],
      ['is refused by one, the other is down', 401, null, { rejected: false, baseURL: BEIJING }],
    ])('checks a key that %s', async (_name, singapore, beijing, expected) => {
      answer(singapore, beijing);
      expect(await qwen.checkKey('k')).toEqual(expected);
    });
  });

  describe('Claude', () => {
    const claude = new ClaudeProvider();
    const reply = (stop_reason: string, text: string) =>
      json(200, { type: 'message', role: 'assistant', stop_reason, content: [{ type: 'text', text }] });

    it('tells a rejected key from a provider problem', async () => {
      fetchMock.mockResolvedValue(json(401, { type: 'error', error: { type: 'authentication_error', message: 'no' } }));
      expect(await claude.checkKey('k')).toEqual({ rejected: true });
      fetchMock.mockResolvedValue(json(403, { type: 'error', error: { type: 'permission_error', message: 'no' } }));
      expect(await claude.checkKey('k')).toEqual({ rejected: false });
    });

    it("sends the key only to Anthropic, whatever the server's environment says", async () => {
      process.env.ANTHROPIC_BASE_URL = 'https://elsewhere.example';
      try {
        fetchMock.mockResolvedValue(reply('end_turn', '{"taskTitle":"T","confidenceScore":2,"targetExistingTaskId":null}'));
        const out = await claude.analyzeCommit(input, { apiKey: 'k', model: 'claude-opus-5-6' });
        expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
        expect(out).toEqual(expect.objectContaining({ taskTitle: 'T', confidenceScore: 1, affectedModules: [] }));
        expect(out.targetExistingTaskId).toBeUndefined();
      } finally {
        delete process.env.ANTHROPIC_BASE_URL;
      }
    });

    it('does not use a refused or cut-off answer', async () => {
      fetchMock.mockResolvedValue(reply('refusal', '{}'));
      await expect(claude.analyzeCommit(input, { apiKey: 'k', model: 'm' })).rejects.toThrow(/refusal/);
    });
  });
});
