import { extractClickUpTaskIds } from './task-references';
import { formatLinkedCommitDescription } from './sync-dispatcher.service';

describe('extractClickUpTaskIds', () => {
  it('finds CU-<id> references', () => {
    expect(extractClickUpTaskIds('fix(auth): rotate refresh tokens CU-86b2x1y3z')).toEqual(['86b2x1y3z']);
    expect(extractClickUpTaskIds('cu-86B2X1Y3Z: lower-case prefix')).toEqual(['86b2x1y3z']);
  });

  it('finds task links, with or without a workspace ID', () => {
    expect(extractClickUpTaskIds('See https://app.clickup.com/t/z8vk7pd9zj for context')).toEqual(['z8vk7pd9zj']);
    expect(extractClickUpTaskIds('https://app.clickup.com/t/90181158372/z8vk7pd9zj')).toEqual(['z8vk7pd9zj']);
  });

  it('keeps order of appearance and drops duplicates', () => {
    expect(
      extractClickUpTaskIds('CU-bbbbb22 and CU-aaaaa11, again CU-bbbbb22 https://app.clickup.com/t/aaaaa11'),
    ).toEqual(['bbbbb22', 'aaaaa11']);
  });

  it('ignores GitHub refs, custom task IDs and look-alikes', () => {
    expect(extractClickUpTaskIds('Merge pull request #12, closes #abc123')).toEqual([]);
    expect(extractClickUpTaskIds('fix DEV-123 and ABCU-12345 and CU-12')).toEqual([]);
    expect(extractClickUpTaskIds('https://app.clickup.com/t/90181158372/DEV-123')).toEqual([]);
    expect(extractClickUpTaskIds(undefined)).toEqual([]);
  });
});

describe('formatLinkedCommitDescription', () => {
  it('shows the commit subject, body and changed files', () => {
    const text = formatLinkedCommitDescription({
      message: 'fix(auth): rotate tokens CU-86b2x1y3z\n\nRefresh tokens are now single-use.',
      changedFiles: ['src/auth/refresh.ts', 'src/auth/auth.controller.ts'],
      additions: 40,
      deletions: 5,
    });
    expect(text).toContain('**fix(auth): rotate tokens CU-86b2x1y3z**');
    expect(text).toContain('Refresh tokens are now single-use.');
    expect(text).toContain('Changed 2 file(s) (+40 / -5)');
    expect(text).toContain('- `src/auth/refresh.ts`');
  });

  it('caps the file list', () => {
    const files = Array.from({ length: 20 }, (_, i) => `f${i}.ts`);
    const text = formatLinkedCommitDescription({ message: 'chore: many files', changedFiles: files });
    expect(text).toContain('…and 5 more');
    expect(text).not.toContain('f19.ts');
  });
});
