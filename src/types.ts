export type SessionEvent =
  | { type: 'prompt'; text: string; timestamp?: string }
  | { type: 'tool_call'; tool: string; path?: string; timestamp?: string }
  | { type: 'cost'; tokens: number; costUsd?: number; timestamp?: string };

export interface Session {
  id: string;
  events: SessionEvent[];
}

export interface Recap {
  goal: string;
  filesTouched: string[];
  toolCalls: number;
  totalTokens: number;
  totalCostUsd: number;
  nextAction: string;
}
