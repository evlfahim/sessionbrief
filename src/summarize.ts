import { spawn } from 'node:child_process';
import type { Session, Recap } from './types.js';
import { generateRecap } from './recap.js';

export interface ModelSummary {
  goal?: string;
  nextAction?: string;
}

export type Summarizer = (session: Session, recap: Recap) => Promise<ModelSummary | null>;

export interface SummarizeResult {
  recap: Recap;
  source: 'model' | 'heuristic';
  error?: string;
}

function clean(s: unknown): string | undefined {
  if (typeof s !== 'string') return undefined;
  const t = s.trim();
  return t ? t : undefined;
}

/** Heuristic-only summarizer: never calls out, always succeeds. */
export const heuristicSummarizer: Summarizer = async () => null;

/**
 * Cheap-model hook: invokes an external command (e.g. a fast local model CLI).
 * The command receives a JSON payload {session, recap} on stdin and must print
 * a JSON object {goal?, nextAction?} on stdout. Any failure falls back to heuristic.
 */
export function createCliSummarizer(command: string, timeoutMs = 15000): Summarizer {
  return (session, recap) =>
    new Promise((resolve) => {
      let child;
      try {
        child = spawn(command, { shell: true, stdio: ['pipe', 'pipe', 'pipe'] });
      } catch {
        resolve(null);
        return;
      }
      let out = '';
      let errOut = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { child.kill('SIGKILL'); } catch { /* ignore */ }
          resolve(null);
        }
      }, timeoutMs);
      child.stdout?.on('data', (d) => (out += d));
      child.stderr?.on('data', (d) => (errOut += d));
      child.on('error', () => {
        if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) { resolve(null); return; }
        try {
          const parsed = JSON.parse(out.trim());
          if (!parsed || typeof parsed !== 'object') { resolve(null); return; }
          const summary: ModelSummary = {};
          const goal = clean((parsed as Record<string, unknown>).goal);
          const nextAction = clean((parsed as Record<string, unknown>).nextAction);
          if (goal) summary.goal = goal;
          if (nextAction) summary.nextAction = nextAction;
          resolve(Object.keys(summary).length > 0 ? summary : null);
        } catch {
          resolve(null);
        }
      });
      try {
        child.stdin?.write(JSON.stringify({ session, recap }));
        child.stdin?.end();
      } catch {
        if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
      }
    });
}

/**
 * Generate a recap, optionally refining goal/nextAction with a cheap model.
 * Falls back to the pure heuristic recap on any model failure.
 */
export async function summarizeSession(
  session: Session,
  summarizer?: Summarizer,
): Promise<SummarizeResult> {
  const heuristic = generateRecap(session);
  if (!summarizer) return { recap: heuristic, source: 'heuristic' };
  try {
    const model = await summarizer(session, heuristic);
    if (!model) return { recap: heuristic, source: 'heuristic' };
    const goal = clean(model.goal);
    const nextAction = clean(model.nextAction);
    if (!goal && !nextAction) return { recap: heuristic, source: 'heuristic' };
    return {
      recap: {
        ...heuristic,
        ...(goal ? { goal } : {}),
        ...(nextAction ? { nextAction } : {}),
      },
      source: 'model',
    };
  } catch (e) {
    return { recap: heuristic, source: 'heuristic', error: e instanceof Error ? e.message : String(e) };
  }
}
