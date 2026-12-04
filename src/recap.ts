import type { Session, Recap } from './types.js';

const MAX_GOAL_LEN = 140;

function deriveGoal(session: Session): string {
  const firstPrompt = session.events.find((e) => e.type === 'prompt');
  if (!firstPrompt || firstPrompt.type !== 'prompt') return 'No goal recorded';
  const text = firstPrompt.text.trim();
  if (text.length <= MAX_GOAL_LEN) return text;
  return text.slice(0, MAX_GOAL_LEN - 1).trimEnd() + '…';
}

function deriveNextAction(filesTouched: string[], toolCalls: number, lastPrompt?: string): string {
  if (filesTouched.length > 0) {
    const shown = filesTouched.slice(0, 3).join(', ');
    const extra = filesTouched.length > 3 ? ` (+${filesTouched.length - 3} more)` : '';
    return `Review changes in ${shown}${extra} and verify the goal is met.`;
  }
  if (toolCalls > 0) return 'Review the tool results and confirm the goal is met.';
  if (lastPrompt) return `Continue: ${lastPrompt}`;
  return 'Start a new session with a clear goal.';
}

export function generateRecap(session: Session): Recap {
  const files = new Set<string>();
  let toolCalls = 0;
  let totalTokens = 0;
  let totalCostUsd = 0;
  let lastPrompt: string | undefined;

  for (const e of session.events) {
    if (e.type === 'prompt') lastPrompt = e.text;
    else if (e.type === 'tool_call') {
      toolCalls++;
      if (e.path) files.add(e.path);
    } else if (e.type === 'cost') {
      totalTokens += e.tokens;
      totalCostUsd += e.costUsd ?? 0;
    }
  }

  const filesTouched = [...files];
  return {
    goal: deriveGoal(session),
    filesTouched,
    toolCalls,
    totalTokens,
    totalCostUsd,
    nextAction: deriveNextAction(filesTouched, toolCalls, lastPrompt),
  };
}
