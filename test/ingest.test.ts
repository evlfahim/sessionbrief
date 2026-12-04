import { describe, it, expect } from 'vitest';
import { parseEvents, ingestSession, IngestError } from '../src/ingest.js';

describe('parseEvents', () => {
  it('parses a JSON array of events', () => {
    const events = parseEvents([
      { type: 'prompt', text: '  Fix the bug  ' },
      { type: 'tool_call', tool: 'read_file', path: 'src/a.ts' },
      { type: 'cost', tokens: 100, costUsd: 0.01 },
    ]);
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ type: 'prompt', text: 'Fix the bug' });
    expect(events[2]).toMatchObject({ type: 'cost', tokens: 100, costUsd: 0.01 });
  });

  it('parses JSONL strings', () => {
    const raw = '{"type":"prompt","text":"hi"}\n{"type":"cost","tokens":5}';
    const events = parseEvents(raw);
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ type: 'cost', tokens: 5 });
  });

  it('parses a JSON string array', () => {
    const events = parseEvents('[{"type":"prompt","text":"hello"}]');
    expect(events[0]).toMatchObject({ type: 'prompt', text: 'hello' });
  });

  it('sorts events by timestamp', () => {
    const events = parseEvents([
      { type: 'cost', tokens: 1, timestamp: '2024-01-01T00:00:02Z' },
      { type: 'prompt', text: 'first', timestamp: '2024-01-01T00:00:01Z' },
    ]);
    expect(events[0].type).toBe('prompt');
    expect(events[1].type).toBe('cost');
  });

  it('normalizes timestamps to ISO', () => {
    const events = parseEvents([{ type: 'prompt', text: 'x', timestamp: '2024-01-01 10:00:00Z' }]);
    expect(events[0].timestamp).toBe('2024-01-01T10:00:00.000Z');
  });

  it('rejects invalid events', () => {
    expect(() => parseEvents([{ type: 'prompt', text: '' }])).toThrow(IngestError);
    expect(() => parseEvents([{ type: 'cost', tokens: -1 }])).toThrow(IngestError);
    expect(() => parseEvents([{ type: 'bogus' }])).toThrow(IngestError);
    expect(() => parseEvents([{ type: 'prompt', text: 'x', timestamp: 'not-a-date' }])).toThrow(IngestError);
  });
});

describe('ingestSession', () => {
  it('builds a session with a provided id', () => {
    const s = ingestSession([{ type: 'prompt', text: 'hi' }], 'abc');
    expect(s.id).toBe('abc');
    expect(s.events).toHaveLength(1);
  });

  it('uses id from raw object when provided', () => {
    const s = ingestSession({ id: 'from-raw', events: [{ type: 'prompt', text: 'hi' }] });
    expect(s.id).toBe('from-raw');
  });

  it('generates an id when none is provided', () => {
    const s = ingestSession([{ type: 'prompt', text: 'hi' }]);
    expect(s.id.length).toBeGreaterThan(0);
  });
});
