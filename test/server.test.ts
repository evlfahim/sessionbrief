import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
import { ingestSession } from '../src/ingest.js';
import { startServer } from '../src/server.js';

let dir: string;
let storePath: string;
let server: { port: number; host: string; close: () => Promise<void> };

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sessionbrief-server-'));
  storePath = join(dir, 'store.json');
  const store = new Store(storePath);
  store.saveSession(ingestSession([
    { type: 'prompt', text: 'Fix the login bug', timestamp: '2026-12-04T10:00:00Z' },
    { type: 'tool_call', tool: 'edit', path: 'src/auth.ts', timestamp: '2026-12-04T10:00:05Z' },
    { type: 'cost', tokens: 120, costUsd: 0.001, timestamp: '2026-12-04T10:00:06Z' },
  ], 'sess-1'));
  server = await startServer({ storePath, port: 0, host: '127.0.0.1' });
});

afterEach(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('web server', () => {
  it('serves the single-page UI at /', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('SessionBrief');
    expect(html).toContain('session-list');
  });

  it('lists sessions via /api/sessions', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/sessions`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
    expect(body[0].id).toBe('sess-1');
  });

  it('returns session + recap via /api/sessions/:id', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/sessions/sess-1`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.session.id).toBe('sess-1');
    expect(body.recap.goal).toBe('Fix the login bug');
    expect(body.recap.filesTouched).toContain('src/auth.ts');
    expect(body.recap.totalTokens).toBe(120);
  });

  it('returns 404 for unknown session', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/sessions/nope`);
    expect(res.status).toBe(404);
  });

  it('returns 404 for unknown path', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/nope`);
    expect(res.status).toBe(404);
  });
});

describe('accessibility', () => {
  it('includes skip link, landmarks and ARIA roles', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    const html = await res.text();
    expect(html).toContain('skip-link');
    expect(html).toContain('role="listbox"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('prefers-contrast');
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain(':focus-visible');
  });

  it('includes keyboard hints in footer', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    const html = await res.text();
    expect(html).toContain('<kbd>j</kbd>');
    expect(html).toContain('<kbd>k</kbd>');
  });
});
