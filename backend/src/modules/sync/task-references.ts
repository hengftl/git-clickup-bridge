/**
 * ClickUp task references in commit messages and PR titles/bodies.
 *
 * Supported forms (same convention as ClickUp's own GitHub integration):
 *   - `CU-<task id>`                     e.g. "fix(auth): refresh tokens CU-86b2x1y3z"
 *   - a task link `app.clickup.com/t/…`  e.g. "https://app.clickup.com/t/86b2x1y3z"
 *
 * Task IDs are ClickUp's default IDs (letters and digits). Custom task IDs such as
 * "DEV-123" are not supported: resolving them needs the workspace ID.
 * `#abc123` is deliberately not supported, because `#12` means a GitHub issue or PR.
 */
const CU_PREFIX_RE = /(?<![A-Za-z0-9])[Cc][Uu]-([A-Za-z0-9]{5,15})(?![A-Za-z0-9])/g;
// The ID must end the path segment: in ".../t/<workspace>/DEV-123" (a custom task ID link)
// the workspace number must not be taken for a task ID.
const TASK_URL_RE = /https?:\/\/app\.clickup\.com\/t\/(?:\d+\/)?([A-Za-z0-9]{5,15})(?![A-Za-z0-9/-])/g;

/** Referenced ClickUp task IDs, in order of first appearance, without duplicates. */
export function extractClickUpTaskIds(text: string | null | undefined): string[] {
  if (!text) return [];

  const found: Array<{ index: number; id: string }> = [];
  for (const re of [CU_PREFIX_RE, TASK_URL_RE]) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      found.push({ index: match.index, id: match[1].toLowerCase() });
    }
  }

  return [...new Set(found.sort((a, b) => a.index - b.index).map((f) => f.id))];
}
