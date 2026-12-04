import { describe, it, expect } from 'vitest';
import { generateRecap } from '../src/recap.js';
import type { Session } from '../src/types.js';

const session: Session = {
  id: 's1',
  events: [
    { type: 'prompt', text: 'Fix the login bug', timestamp: '2024-01-01T00:00:00Z' },
    { type: 'tool_call', tool: 'read_file', path: 'src/auth.ts', timestamp: '2024-01-01T00:00:01Z' },
    { type: 'tool_call', tool: 'edit_file', path: 'src/auth.ts', timestamp: '2024-01-01T00:00:02Z' },
    { type: 'cost', tokens: 1200, costUsd: 0.03, timestamp: '2024-01-01T00:00:03Z' },
  ],
};

describe('generateRecap', () => {
  it('derives a goal from the first prompt', () => {
    const recap = generateRecap(session);
    expect(recap.goal).toBe('Fix the login bug');
  });

  it('aggregates files touched, tool calls and cost', () => {
    const recap = generateRecap(session);
    expect(recap.filesTouched).toEqual(['src/auth.ts']);
    expect(recap.toolCalls).toBe(2);
    expect(recap.totalTokens).toBe(1200);
    expect(recap.totalCostUsd).toBeCloseTo(0.03);
  });

  it('produces a next action', () => {
    const recap = generateRecap(session);
    expect(recap.nextAction.length).toBeGreaterThan(0);
  });
});

describe('generateRecap edge cases', () => {
  it('handles an empty session', () => {
    const recap = generateRecap({ id: 'e', events: [] });
    expect(recap.goal).toBe('No goal recorded');
    expect(recap.filesTouched).toEqual([]);
    expect(recap.toolCalls).toBe(0);
    expect(recap.totalTokens).toBe(0);
    expect(recap.totalCostUsd).toBe(0);
    expect(recap.nextAction.length).toBeGreaterThan(0);
  });

  it('truncates very long goals', () => {
    const long = 'x'.repeat(300);
    const recap = generateRecap({ id: 'l', events: [{ type: 'prompt', text: long }] });
    expect(recap.goal.length).toBeLessThanOrEqual(140);
  });

  it('falls back to last prompt when no files touched', () => {
    const recap = generateRecap({
      id: 'p',
      events: [{ type: 'prompt', text: 'Do the thing' }],
    });
    expect(recap.nextAction).toContain('Do the thing');
  });
});
