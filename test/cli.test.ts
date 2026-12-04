import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, formatRecap } from '../src/cli.js';
import { ingestSession } from '../src/ingest.js';
import { generateRecap } from '../src/recap.js';

let dir: string;
let storePath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sessionbrief-cli-'));
  storePath = join(dir, 'store.json');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const sampleEvents = [
  { type: 'prompt', text: 'Fix the login bug', timestamp: '2026-12-04T10:00:00Z' },
  { type: 'tool_call', tool: 'edit', path: 'src/auth.ts', timestamp: '2026-12-04T10:00:05Z' },
  { type: 'cost', tokens: 120, costUsd: 0.001, timestamp: '2026-12-04T10:00:06Z' },
];

describe('formatRecap', () => {
  it('renders a one-page recap', () => {
    const session = ingestSession(sampleEvents, 's1');
    const recap = generateRecap(session);
    const text = formatRecap(session, recap);
    expect(text).toContain('SessionBrief');
    expect(text).toContain('s1');
    expect(text).toContain('Fix the login bug');
    expect(text).toContain('src/auth.ts');
    expect(text).toContain('Next action');
  });
});

describe('runCli', () => {
  it('recap prints recap for an events file', async () => {
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify(sampleEvents));
    const r = await runCli(['recap', file], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Fix the login bug');
    expect(r.stdout).toContain('src/auth.ts');
  });

  it('add then recap by id round-trips through the store', async () => {
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify(sampleEvents));
    const add = await runCli(['add', file, '--id', 'sess-1'], { SESSIONBRIEF_STORE: storePath });
    expect(add.code).toBe(0);
    const r = await runCli(['recap', 'sess-1'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('sess-1');
  });

  it('list shows stored sessions', async () => {
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify(sampleEvents));
    await runCli(['add', file, '--id', 'sess-2'], { SESSIONBRIEF_STORE: storePath });
    const r = await runCli(['list'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('sess-2');
  });

  it('recap with missing arg returns code 2', async () => {
    const r = await runCli(['recap'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(2);
  });

  it('recap with unknown session returns code 1', async () => {
    const r = await runCli(['recap', 'nope'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('nope');
  });

  it('help prints usage', async () => {
    const r = await runCli(['help'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Usage');
  });
});
