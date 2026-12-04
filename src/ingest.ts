import type { Session, SessionEvent } from './types.js';

export class IngestError extends Error {}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeTimestamp(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'string') throw new IngestError('timestamp must be a string');
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new IngestError(`invalid timestamp: ${v}`);
  return new Date(t).toISOString();
}

function normalizeEvent(raw: unknown, index: number): SessionEvent {
  if (!isRecord(raw)) throw new IngestError(`event ${index}: expected an object`);
  const ts = normalizeTimestamp(raw.timestamp);
  switch (raw.type) {
    case 'prompt': {
      if (typeof raw.text !== 'string' || raw.text.trim() === '')
        throw new IngestError(`event ${index}: prompt requires non-empty text`);
      return { type: 'prompt', text: raw.text.trim(), ...(ts ? { timestamp: ts } : {}) };
    }
    case 'tool_call': {
      if (typeof raw.tool !== 'string' || raw.tool.trim() === '')
        throw new IngestError(`event ${index}: tool_call requires a tool name`);
      const path = raw.path === undefined || raw.path === null ? undefined : raw.path;
      if (path !== undefined && typeof path !== 'string')
        throw new IngestError(`event ${index}: tool_call path must be a string`);
      return {
        type: 'tool_call',
        tool: raw.tool.trim(),
        ...(path ? { path: path.trim() } : {}),
        ...(ts ? { timestamp: ts } : {}),
      };
    }
    case 'cost': {
      const tokens = raw.tokens;
      if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens < 0)
        throw new IngestError(`event ${index}: cost requires a non-negative numeric tokens`);
      const costUsd = raw.costUsd;
      if (costUsd !== undefined && costUsd !== null && (typeof costUsd !== 'number' || !Number.isFinite(costUsd) || costUsd < 0))
        throw new IngestError(`event ${index}: costUsd must be a non-negative number`);
      return {
        type: 'cost',
        tokens,
        ...(costUsd !== undefined && costUsd !== null ? { costUsd } : {}),
        ...(ts ? { timestamp: ts } : {}),
      };
    }
    default:
      throw new IngestError(`event ${index}: unknown event type ${JSON.stringify(raw.type)}`);
  }
}

/** Parse raw input (array of events, JSON string of an array, or JSONL string) into normalized events. */
export function parseEvents(raw: unknown): SessionEvent[] {
  let list: unknown[];
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) throw new IngestError('expected a JSON array of events');
      list = parsed;
    } else {
      list = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
        .map((l) => JSON.parse(l));
    }
  } else if (Array.isArray(raw)) {
    list = raw;
  } else if (isRecord(raw) && Array.isArray(raw.events)) {
    list = raw.events;
  } else {
    throw new IngestError('expected an array of events, a JSON string, or an object with an events array');
  }
  const events = list.map((e, i) => normalizeEvent(e, i));
  // Stable sort by timestamp; events without timestamps keep their relative order at the end.
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const ta = a.e.timestamp ? Date.parse(a.e.timestamp) : Infinity;
      const tb = b.e.timestamp ? Date.parse(b.e.timestamp) : Infinity;
      return ta - tb || a.i - b.i;
    })
    .map(({ e }) => e);
}

/** Ingest raw input into a normalized Session. */
export function ingestSession(raw: unknown, id?: string): Session {
  const events = parseEvents(raw);
  const sessionId = id ?? (isRecord(raw) && typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `session-${Date.now()}`);
  return { id: sessionId, events };
}
