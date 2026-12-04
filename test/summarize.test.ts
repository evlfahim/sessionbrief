import { describe, it, expect } from 'vitest';
import { summarizeSession, createCliSummarizer, heuristicSummarizer } from '../src/summarize.js';
import { ingestSession } from '../src/ingest.js';
import { generateRecap } from '../src/recap.js';

const events = [
  { type: 'prompt', text: 'Fix the login bug', timestamp: '2026-12-04T10:00:00Z' },
  { type: 'tool_call', tool: 'edit', path: 'src/auth.ts', timestamp: '2026-12-04T10:00:05Z' },
  { type: 'cost', tokens: 100, costUsd: 0.001, timestamp: '2026-12-04T10:00:06Z' },
];

describe('summarizeSession', () => {
  it('falls back to heuristic when no summarizer given', async () => {
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s);
    expect(r.source).toBe('heuristic');
    expect(r.recap.goal).toBe(generateRecap(s).goal);
  });

  it('uses model goal/nextAction when provided', async () => {
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, async () => ({ goal: 'Model goal', nextAction: 'Model action' }));
    expect(r.source).toBe('model');
    expect(r.recap.goal).toBe('Model goal');
    expect(r.recap.nextAction).toBe('Model action');
    expect(r.recap.toolCalls).toBe(1);
  });

  it('falls back on model error', async () => {
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, async () => { throw new Error('boom'); });
    expect(r.source).toBe('heuristic');
    expect(r.error).toBe('boom');
  });

  it('falls back when model returns empty', async () => {
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, heuristicSummarizer);
    expect(r.source).toBe('heuristic');
  });

  it('partial model output keeps heuristic fields', async () => {
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, async () => ({ goal: 'Only goal' }));
    expect(r.recap.goal).toBe('Only goal');
    expect(r.recap.nextAction).toBe(generateRecap(s).nextAction);
  });
});

describe('createCliSummarizer', () => {
  it('parses JSON from a command', async () => {
    const sum = createCliSummarizer('node -e "let d=\'\';process.stdin.on(\'data\',c=>d+=c).on(\'end\',()=>console.log(JSON.stringify({goal:\'CLI goal\'})))"');
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, sum);
    expect(r.source).toBe('model');
    expect(r.recap.goal).toBe('CLI goal');
  });

  it('falls back on command failure', async () => {
    const sum = createCliSummarizer('exit 1');
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, sum);
    expect(r.source).toBe('heuristic');
  });

  it('falls back on invalid JSON output', async () => {
    const sum = createCliSummarizer('echo not-json');
    const s = ingestSession(events, 's1');
    const r = await summarizeSession(s, sum);
    expect(r.source).toBe('heuristic');
  });
});
