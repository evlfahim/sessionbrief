import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { generateRecap } from './recap.js';
import { Store } from './store.js';
import type { Session, Recap } from './types.js';

export interface ServerOptions {
  storePath?: string;
  port?: number;
  host?: string;
}

function defaultStorePath(): string {
  return process.env.SESSIONBRIEF_STORE || join(homedir(), '.sessionbrief', 'store.json');
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

function sendHtml(res: ServerResponse, html: string): void {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function sendText(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

export function renderPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SessionBrief</title>
<style>
:root {
  --bg: #ffffff; --fg: #111111; --muted: #444444; --card: #f4f4f4;
  --border: #cccccc; --accent: #0057ff; --accent-fg: #ffffff;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #141414; --fg: #f2f2f2; --muted: #c9c9c9; --card: #1f1f1f; --border: #3a3a3a; --accent: #6ea8ff; --accent-fg: #0b0b0b; }
}
@media (prefers-contrast: more) {
  :root { --border: #000000; --muted: #222222; --card: #ffffff; --accent: #0033cc; --accent-fg: #ffffff; }
  nav.sessions li button[aria-current="true"] { outline: 3px solid var(--accent); outline-offset: -3px; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
.skip-link { position: absolute; left: -9999px; top: 0; background: var(--accent); color: var(--accent-fg); padding: 0.5rem 1rem; z-index: 10; border-radius: 0 0 6px 0; }
.skip-link:focus { left: 0; outline: 3px solid var(--fg); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
nav.sessions li button[aria-selected="true"] { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
nav.sessions li button[aria-selected="true"]:focus-visible { outline-color: var(--fg); }
@media (prefers-color-scheme: dark) {
  @media (prefers-contrast: more) {
    :root { --border: #ffffff; --muted: #e0e0e0; --card: #000000; --accent: #9ec1ff; --accent-fg: #000000; }
  }
}
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); line-height: 1.5; }
header { padding: 1rem 1.25rem; border-bottom: 2px solid var(--border); display: flex; align-items: baseline; gap: 0.75rem; }
h1 { font-size: 1.25rem; margin: 0; letter-spacing: 0.02em; }
header .tag { color: var(--muted); font-size: 0.85rem; }
main { display: grid; grid-template-columns: minmax(220px, 300px) 1fr; gap: 1rem; padding: 1rem 1.25rem; max-width: 1100px; margin: 0 auto; }
@media (max-width: 760px) { main { grid-template-columns: 1fr; } }
nav.sessions { border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--card); }
nav.sessions h2 { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin: 0; padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--border); }
nav.sessions ul { list-style: none; margin: 0; padding: 0; max-height: 70vh; overflow: auto; }
nav.sessions li button { display: block; width: 100%; text-align: left; background: none; border: none; color: var(--fg); padding: 0.55rem 0.75rem; font: inherit; cursor: pointer; border-bottom: 1px solid var(--border); }
nav.sessions li:last-child button { border-bottom: none; }
nav.sessions li button[aria-current="true"] { background: var(--accent); color: var(--accent-fg); font-weight: 600; }
nav.sessions li button:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; }
section.recap { border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; background: var(--card); min-height: 40vh; }
section.recap h2 { margin-top: 0; font-size: 1.05rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
.goal { font-size: 1.15rem; font-weight: 600; margin: 0.5rem 0 1rem; }
.stat-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.5rem; margin: 0.75rem 0; }
.stat { border: 1px solid var(--border); border-radius: 6px; padding: 0.5rem 0.6rem; background: var(--bg); }
.stat .label { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
.stat .value { font-size: 1.1rem; font-weight: 700; }
.files { list-style: none; padding: 0; margin: 0.5rem 0; }
.files li { padding: 0.25rem 0; border-bottom: 1px dashed var(--border); font-family: ui-monospace, monospace; font-size: 0.85rem; word-break: break-all; }
.next { margin-top: 1rem; padding: 0.75rem; border-left: 4px solid var(--accent); background: var(--bg); border-radius: 4px; }
.empty { color: var(--muted); padding: 2rem 0; text-align: center; }
footer { padding: 0.75rem 1.25rem; color: var(--muted); font-size: 0.8rem; border-top: 1px solid var(--border); }
kbd { border: 1px solid var(--border); border-bottom-width: 2px; border-radius: 4px; padding: 0 0.3rem; font-size: 0.75em; background: var(--bg); }
</style>
</head>
<body>
<a class="skip-link" href="#recap">Skip to recap</a>
<header><h1>SessionBrief</h1><span class="tag">local-first session recap</span></header>
<main>
  <nav class="sessions" aria-label="Sessions">
    <h2>Sessions</h2>
    <ul id="session-list" role="listbox" aria-label="Stored sessions" tabindex="0"></ul>
  </nav>
  <section class="recap" id="recap" tabindex="-1" aria-live="polite" aria-label="Session recap"></section>
</main>
<footer><kbd>↑</kbd>/<kbd>↓</kbd> or <kbd>j</kbd>/<kbd>k</kbd> navigate · <kbd>Enter</kbd> focus recap · <kbd>Esc</kbd> clear</footer>
<script>
const listEl = document.getElementById('session-list');
const recapEl = document.getElementById('recap');
let sessions = [];
let selected = null;

async function loadSessions() {
  const res = await fetch('/api/sessions');
  sessions = await res.json();
  renderList();
  if (sessions.length && !selected) select(sessions[0].id);
}
function renderList() {
  listEl.innerHTML = '';
  if (!sessions.length) {
    const li = document.createElement('li');
    li.innerHTML = '<button disabled>(no sessions)</button>';
    listEl.appendChild(li);
    return;
  }
  for (const s of sessions) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = s.id;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(s.id === selected));
    btn.tabIndex = s.id === selected ? 0 : -1;
    btn.dataset.id = s.id;
    btn.addEventListener('click', () => select(s.id));
    li.appendChild(btn);
    listEl.appendChild(li);
  }
}
async function select(id) {
  selected = id;
  renderList();
  const res = await fetch('/api/sessions/' + encodeURIComponent(id));
  if (!res.ok) { recapEl.innerHTML = '<div class="empty">Session not found.</div>'; return; }
  const data = await res.json();
  renderRecap(data);
}
function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function renderRecap({ session, recap }) {
  const files = recap.filesTouched.length
    ? '<ul class="files">' + recap.filesTouched.map(f => '<li>' + esc(f) + '</li>').join('') + '</ul>'
    : '<p class="empty">No files touched.</p>';
  recapEl.innerHTML =
    '<h2>' + esc(session.id) + '</h2>' +
    '<p class="goal">' + esc(recap.goal) + '</p>' +
    '<div class="stat-grid">' +
      '<div class="stat"><div class="label">Events</div><div class="value">' + session.events.length + '</div></div>' +
      '<div class="stat"><div class="label">Tool calls</div><div class="value">' + recap.toolCalls + '</div></div>' +
      '<div class="stat"><div class="label">Tokens</div><div class="value">' + recap.totalTokens + '</div></div>' +
      '<div class="stat"><div class="label">Cost</div><div class="value">$' + recap.totalCostUsd.toFixed(4) + '</div></div>' +
    '</div>' +
    '<h2>Files touched</h2>' + files +
    '<div class="next"><strong>Next action:</strong> ' + esc(recap.nextAction) + '</div>';
}
document.addEventListener('keydown', (e) => {
  if (!sessions.length) return;
  const idx = sessions.findIndex(s => s.id === selected);
  if (e.key === 'ArrowDown' || e.key === 'j') {
    e.preventDefault();
    const next = sessions[Math.min(sessions.length - 1, (idx < 0 ? -1 : idx) + 1)];
    if (next) select(next.id);
  } else if (e.key === 'ArrowUp' || e.key === 'k') {
    e.preventDefault();
    const prev = sessions[Math.max(0, (idx < 0 ? sessions.length : idx) - 1)];
    if (prev) select(prev.id);
  } else if (e.key === 'Enter' && selected) {
    e.preventDefault();
    const btn = listEl.querySelector('button[data-id="' + CSS.escape(selected) + '"]');
    if (btn) btn.focus();
    recapEl.focus();
  } else if (e.key === 'Escape') {
    selected = null; renderList();
    recapEl.innerHTML = '<div class="empty">Select a session.</div>';
    listEl.focus();
  }
});
loadSessions();
</script>
</body>
</html>`;
}

export function createApp(options: ServerOptions = {}) {
  const store = new Store(options.storePath || defaultStorePath());

  function handle(req: IncomingMessage, res: ServerResponse): void {
    const url = new URL(req.url || '/', 'http://localhost');
    const path = url.pathname;

    if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
      sendHtml(res, renderPage());
      return;
    }
    if (req.method === 'GET' && path === '/api/sessions') {
      const sessions = store.listSessions();
      sendJson(res, 200, sessions.map((s) => ({ id: s.id, events: s.events.length })));
      return;
    }
    if (req.method === 'GET' && path === '/api/recaps') {
      sendJson(res, 200, store.listRecaps());
      return;
    }
    const m = path.match(/^\/api\/sessions\/([^/]+)$/);
    if (req.method === 'GET' && m) {
      const id = decodeURIComponent(m[1]);
      const session = store.getSession(id);
      if (!session) { sendText(res, 404, 'not found'); return; }
      const recap = store.getRecap(id) ?? generateRecap(session);
      sendJson(res, 200, { session, recap });
      return;
    }
    sendText(res, 404, 'not found');
  }

  const server = createServer(handle);
  return {
    server,
    store,
    listen(port = 0, host = '127.0.0.1'): Promise<{ port: number; host: string }> {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          const addr = server.address();
          const p = typeof addr === 'object' && addr ? addr.port : port;
          resolve({ port: p, host });
        });
      });
    },
    close(): Promise<void> {
      return new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    },
  };
}

export async function startServer(options: ServerOptions = {}): Promise<{ port: number; host: string; close: () => Promise<void> }> {
  const app = createApp(options);
  const { port, host } = await app.listen(options.port ?? 0, options.host ?? '127.0.0.1');
  return { port, host, close: app.close };
}

export { escapeHtml };
export type { Session, Recap };
