import type { Session, Recap } from './types.js';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

export function toJson(session: Session, recap: Recap): string {
  return JSON.stringify({ session: { id: session.id, events: session.events }, recap }, null, 2);
}

export function toMarkdown(session: Session, recap: Recap): string {
  const lines: string[] = [];
  lines.push('# SessionBrief — one-page recap');
  lines.push('');
  lines.push(`**Session:** \`${session.id}\``);
  lines.push('');
  lines.push('## Goal');
  lines.push('');
  lines.push(recap.goal);
  lines.push('');
  lines.push('## Stats');
  lines.push('');
  lines.push(`- Events: ${session.events.length}`);
  lines.push(`- Tool calls: ${recap.toolCalls}`);
  lines.push(`- Tokens: ${recap.totalTokens}`);
  lines.push(`- Cost: $${recap.totalCostUsd.toFixed(4)}`);
  lines.push('');
  lines.push('## Files touched');
  lines.push('');
  if (recap.filesTouched.length === 0) lines.push('_(none)_');
  else for (const f of recap.filesTouched) lines.push(`- \`${f}\``);
  lines.push('');
  lines.push('## Next action');
  lines.push('');
  lines.push(recap.nextAction);
  lines.push('');
  return lines.join('\n');
}

export function toHtml(session: Session, recap: Recap): string {
  const files = recap.filesTouched.length === 0
    ? '<li><em>(none)</em></li>'
    : recap.filesTouched.map((f) => `<li>${escapeHtml(f)}</li>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SessionBrief — ${escapeHtml(session.id)}</title>
<style>
:root { --bg:#fff; --fg:#111; --muted:#444; --card:#f4f4f4; --border:#ccc; --accent:#0057ff; }
@media (prefers-color-scheme: dark) { :root { --bg:#141414; --fg:#f2f2f2; --muted:#c9c9c9; --card:#1f1f1f; --border:#3a3a3a; --accent:#6ea8ff; } }
* { box-sizing: border-box; }
body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--fg); line-height:1.5; }
main { max-width:760px; margin:0 auto; padding:2rem 1.25rem; }
h1 { font-size:1.4rem; margin:0 0 0.25rem; }
.tag { color:var(--muted); font-size:0.85rem; margin:0 0 1.25rem; }
.card { border:1px solid var(--border); border-radius:8px; padding:1rem 1.25rem; background:var(--card); margin-bottom:1rem; }
h2 { font-size:0.8rem; text-transform:uppercase; letter-spacing:0.08em; color:var(--muted); margin:0 0 0.5rem; }
.goal { font-size:1.15rem; font-weight:600; margin:0; }
.stats { display:grid; grid-template-columns:repeat(auto-fill,minmax(130px,1fr)); gap:0.5rem; }
.stat { border:1px solid var(--border); border-radius:6px; padding:0.5rem 0.6rem; background:var(--bg); }
.stat .label { font-size:0.7rem; text-transform:uppercase; letter-spacing:0.08em; color:var(--muted); }
.stat .value { font-size:1.1rem; font-weight:700; }
ul.files { list-style:none; padding:0; margin:0; }
ul.files li { padding:0.25rem 0; border-bottom:1px dashed var(--border); font-family:ui-monospace,monospace; font-size:0.85rem; word-break:break-all; }
.next { border-left:4px solid var(--accent); background:var(--bg); padding:0.75rem 1rem; border-radius:4px; }
</style>
</head>
<body>
<main>
<h1>SessionBrief</h1>
<p class="tag">Session <code>${escapeHtml(session.id)}</code></p>
<div class="card"><h2>Goal</h2><p class="goal">${escapeHtml(recap.goal)}</p></div>
<div class="card"><h2>Stats</h2><div class="stats">
<div class="stat"><div class="label">Events</div><div class="value">${session.events.length}</div></div>
<div class="stat"><div class="label">Tool calls</div><div class="value">${recap.toolCalls}</div></div>
<div class="stat"><div class="label">Tokens</div><div class="value">${recap.totalTokens}</div></div>
<div class="stat"><div class="label">Cost</div><div class="value">$${recap.totalCostUsd.toFixed(4)}</div></div>
</div></div>
<div class="card"><h2>Files touched</h2><ul class="files">
${files}
</ul></div>
<div class="next"><strong>Next action:</strong> ${escapeHtml(recap.nextAction)}</div>
</main>
</body>
</html>
`;
}

export type ExportFormat = 'html' | 'markdown' | 'json';

export function exportRecap(session: Session, recap: Recap, format: ExportFormat): string {
  if (format === 'html') return toHtml(session, recap);
  if (format === 'markdown') return toMarkdown(session, recap);
  if (format === 'json') return toJson(session, recap);
  throw new Error(`unknown export format: ${format}`);
}
