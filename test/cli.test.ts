import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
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

describe('export command', () => {
  it('exports markdown to stdout', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-export-'));
    const storePath = join(dir, 'store.json');
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify([{ type: 'prompt', text: 'Do a thing' }]));
    const env = { SESSIONBRIEF_STORE: storePath } as NodeJS.ProcessEnv;
    await runCli(['add', file, '--id', 'exp1'], env);
    const res = await runCli(['export', 'exp1', 'markdown'], env);
    expect(res.code).toBe(0);
    expect(res.stdout).toContain('# SessionBrief');
    expect(res.stdout).toContain('Do a thing');
  });

  it('exports json to a file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-export-'));
    const storePath = join(dir, 'store.json');
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify([{ type: 'prompt', text: 'Do a thing' }]));
    const env = { SESSIONBRIEF_STORE: storePath } as NodeJS.ProcessEnv;
    await runCli(['add', file, '--id', 'exp2'], env);
    const outFile = join(dir, 'out.json');
    const res = await runCli(['export', 'exp2', 'json', outFile], env);
    expect(res.code).toBe(0);
    const parsed = JSON.parse(readFileSync(outFile, 'utf8'));
    expect(parsed.session.id).toBe('exp2');
  });

  it('rejects out-file identical to format argument', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-export-'));
    const storePath = join(dir, 'store.json');
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify([{ type: 'prompt', text: 'Do a thing' }]));
    const env = { SESSIONBRIEF_STORE: storePath } as NodeJS.ProcessEnv;
    await runCli(['add', file, '--id', 'exp3'], env);
    const res = await runCli(['export', 'exp3', 'json', 'json'], env);
    expect(res.code).toBe(2);
    expect(res.stderr).toContain('out-file');
  });

  it('rejects invalid format', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sb-export-'));
    const env = { SESSIONBRIEF_STORE: join(dir, 's.json') } as NodeJS.ProcessEnv;
    const res = await runCli(['export', 'x', 'xml'], env);
    expect(res.code).toBe(2);
  });
});

describe('model summarization', () => {
  it('recap uses --model=<cmd> and marks model source', async () => {
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify(sampleEvents));
    const cmd = 'node -e "let d=\'\';process.stdin.on(\'data\',c=>d+=c).on(\'end\',()=>console.log(JSON.stringify({goal:\'Model goal\',nextAction:\'Model action\'})))"';
    const r = await runCli(['recap', file, `--model=${cmd}`], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Model goal');
    expect(r.stdout).toContain('Model action');
  });

  it('recap falls back to heuristic without model', async () => {
    const file = join(dir, 'events.json');
    writeFileSync(file, JSON.stringify(sampleEvents));
    const r = await runCli(['recap', file], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Fix the login bug');
  });
});

describe('JSONL input', () => {
  it('recap <file> parses JSONL', async () => {
    const file = join(dir, 'events.jsonl');
    writeFileSync(file, sampleEvents.map((e) => JSON.stringify(e)).join('\n') + '\n');
    const r = await runCli(['recap', file], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Fix the login bug');
    expect(r.stdout).toContain('src/auth.ts');
  });

  it('recap <file> and add <file> skip blank lines in JSONL', async () => {
    const file = join(dir, 'events-blank.jsonl');
    writeFileSync(file, '\n' + sampleEvents.map((e) => JSON.stringify(e)).join('\n\n') + '\n\n');
    const r = await runCli(['recap', file], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Fix the login bug');
    const a = await runCli(['add', file, '--id', 'jsonl-blank'], { SESSIONBRIEF_STORE: storePath });
    expect(a.code).toBe(0);
    expect(a.stdout).toContain('3 events');
  });

  it('add <file> parses JSONL', async () => {
    const file = join(dir, 'events.jsonl');
    writeFileSync(file, sampleEvents.map((e) => JSON.stringify(e)).join('\n') + '\n');
    const r = await runCli(['add', file, '--id', 'jsonl-1'], { SESSIONBRIEF_STORE: storePath });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('3 events');
    const recap = await runCli(['recap', 'jsonl-1'], { SESSIONBRIEF_STORE: storePath });
    expect(recap.code).toBe(0);
    expect(recap.stdout).toContain('Fix the login bug');
  });
});

describe('serve', () => {
  it('reports a friendly EADDRINUSE hint and exits 1', async () => {
    const { startServer } = await import('../src/server.js');
    const app = await startServer({ storePath, port: 0, host: '127.0.0.1' });
    const r = await runCli(['serve', '--port', String(app.port)], { SESSIONBRIEF_STORE: storePath });
    await app.close();
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('already in use');
    expect(r.stderr).toContain(String(app.port));
  });
});
