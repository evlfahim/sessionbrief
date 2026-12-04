import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, StoreError } from '../src/store.js';
import type { Session, Recap } from '../src/types.js';

let dir: string;
let file: string;
let store: Store;

const session: Session = {
  id: 's1',
  events: [
    { type: 'prompt', text: 'do the thing', timestamp: '2026-01-01T00:00:00.000Z' },
    { type: 'tool_call', tool: 'edit', path: 'src/a.ts', timestamp: '2026-01-01T00:00:01.000Z' },
    { type: 'cost', tokens: 100, costUsd: 0.01, timestamp: '2026-01-01T00:00:02.000Z' },
  ],
};

const recap: Recap = {
  goal: 'do the thing',
  filesTouched: ['src/a.ts'],
  toolCalls: 1,
  totalTokens: 100,
  totalCostUsd: 0.01,
  nextAction: 'Review changes in src/a.ts',
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sessionbrief-store-'));
  file = join(dir, 'store.json');
  store = new Store(file);
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('Store', () => {
  it('saves and retrieves a session', () => {
    store.saveSession(session);
    expect(store.getSession('s1')).toEqual(session);
  });

  it('lists sessions', () => {
    store.saveSession(session);
    store.saveSession({ id: 's2', events: [] });
    expect(store.listSessions().map((s) => s.id).sort()).toEqual(['s1', 's2']);
  });

  it('deletes a session and its recap', () => {
    store.saveSession(session);
    store.saveRecap('s1', recap);
    expect(store.deleteSession('s1')).toBe(true);
    expect(store.getSession('s1')).toBeUndefined();
    expect(store.getRecap('s1')).toBeUndefined();
    expect(store.deleteSession('s1')).toBe(false);
  });

  it('saves and retrieves a recap', () => {
    store.saveRecap('s1', recap);
    expect(store.getRecap('s1')).toEqual(recap);
  });

  it('lists recaps with ids', () => {
    store.saveRecap('s1', recap);
    store.saveRecap('s2', recap);
    expect(store.listRecaps().map((r) => r.id).sort()).toEqual(['s1', 's2']);
  });

  it('rejects invalid sessions', () => {
    expect(() => store.saveSession({ id: '', events: [] })).toThrow(StoreError);
    // @ts-expect-error invalid events
    expect(() => store.saveSession({ id: 'x', events: 'nope' })).toThrow(StoreError);
  });

  it('rejects invalid recaps', () => {
    expect(() => store.saveRecap('', recap)).toThrow(StoreError);
    // @ts-expect-error invalid recap
    expect(() => store.saveRecap('s1', null)).toThrow(StoreError);
  });

  it('throws StoreError on corrupt store file', () => {
    writeFileSync(file, 'not json');
    expect(() => store.listSessions()).toThrow(StoreError);
  });

  it('creates parent directories as needed', () => {
    const nested = new Store(join(dir, 'a', 'b', 'store.json'));
    nested.saveSession(session);
    expect(nested.getSession('s1')).toEqual(session);
  });
});
