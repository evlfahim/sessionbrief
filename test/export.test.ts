import { describe, it, expect } from 'vitest';
import { toHtml, toMarkdown, toJson, exportRecap } from '../src/export.js';
import type { Session, Recap } from '../src/types.js';

const session: Session = {
  id: 'test-session',
  events: [
    { type: 'prompt', text: 'Fix the bug' },
    { type: 'tool_call', tool: 'edit', path: 'src/a.ts' },
    { type: 'cost', tokens: 100, costUsd: 0.01 },
  ],
};
const recap: Recap = {
  goal: 'Fix the bug',
  filesTouched: ['src/a.ts'],
  toolCalls: 1,
  totalTokens: 100,
  totalCostUsd: 0.01,
  nextAction: 'Review changes in src/a.ts and verify the goal is met.',
};

describe('export', () => {
  it('json round-trips session and recap', () => {
    const parsed = JSON.parse(toJson(session, recap));
    expect(parsed.session.id).toBe('test-session');
    expect(parsed.recap.goal).toBe('Fix the bug');
    expect(parsed.session.events).toHaveLength(3);
  });

  it('markdown contains goal, stats and files', () => {
    const md = toMarkdown(session, recap);
    expect(md).toContain('# SessionBrief');
    expect(md).toContain('Fix the bug');
    expect(md).toContain('`src/a.ts`');
    expect(md).toContain('Tokens: 100');
    expect(md).toContain('$0.0100');
  });

  it('html is a full document with escaped content', () => {
    const html = toHtml({ ...session, id: 'a<b>' }, { ...recap, goal: '<script>x</script>' });
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('a&lt;b&gt;');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('src/a.ts');
  });

  it('exportRecap dispatches and rejects unknown format', () => {
    expect(exportRecap(session, recap, 'json')).toContain('test-session');
    expect(exportRecap(session, recap, 'markdown')).toContain('# SessionBrief');
    expect(exportRecap(session, recap, 'html')).toContain('<!doctype html>');
    // @ts-expect-error invalid format
    expect(() => exportRecap(session, recap, 'xml')).toThrow();
  });

  it('handles empty files list', () => {
    const r = { ...recap, filesTouched: [] };
    expect(toMarkdown(session, r)).toContain('_(none)_');
    expect(toHtml(session, r)).toContain('(none)');
  });
});
