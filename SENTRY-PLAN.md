# SessionBrief

> SessionBrief — a local-first one-page recap that turns an AI session's prompts, tool calls, files touched and token cost into a portable, shareable summary with a clear next action, designed to later become a browser extension.

Task: SessionBrief: local-first AI session brief that turns prompts, tools, files and cost into a one-page recap with next action; better than chat logs by making the session portable, later a browser extension #productivity #web #browser _(idea from Jarvis)_

## Why it is better than what exists
- chat logs that scroll away and are not portable
- pi-recap's in-terminal-only panel with no cost/file/next-action view
- WWDC-Recap-style static markdown with no live session data

## Features
- Auto-derived session goal from first turn (cheap local/fast model or heuristic fallback)
- One-page recap: goal, last turns, files touched, tool calls, token/cost totals, next action
- Portable export: single HTML page + Markdown + JSON, no account needed
- Local-first: all data in a local SQLite/JSON store, no network required
- Cheap summarization: heuristic-first, optional fast model, near-zero cost
- Keyboard-navigable panel and CLI, theme-agnostic high-contrast styling
- Plugin-ready core: pure logic module separate from UI

## Stack
TypeScript/Node (CLI + local web UI), plain HTML/CSS/JS frontend, JSON/SQLite local store, no paid services

## Becoming a plugin
Core logic (session ingestion, recap generation, export) lives in a framework-free TS module; wrap as a pi/Claude-Code-style extension by importing the module and rendering the panel, or as a browser extension by exposing the same core to a content script and popup

## Steps
- [x] 1. Scaffold npm project (TypeScript, vitest) and add a failing test for recap generation
- [x] 2. Implement session ingestion: parse prompt/tool/file/cost events into a normalized session model
- [x] 3. Implement heuristic recap generator (goal, turns, files, cost, next action) with tests
- [x] 4. Add local store (JSON file) for sessions and recaps with tests
- [x] 5. Build CLI: `sessionbrief recap <session>` prints the one-page recap
- [x] 6. Build local web UI (single-page recap view) served by a tiny Node server
- [x] 7. Add export: HTML, Markdown and JSON one-page output with tests
- [x] 8. Add optional cheap-model summarization hook with heuristic fallback
- [x] 9. Add keyboard navigation and theme-agnostic styling to the web UI
- [x] 10. Write README: how to run CLI/web UI and how to wrap the core as a plugin or browser extension
- [x] 11. Parse JSONL files line-by-line in loadSessionFromFile (detect multi-line JSONL and JSON.parse each non-empty line)
- [ ] 12. Document or fix the export out-file/format ambiguity (e.g. require a distinct out-file argument or validate it)
- [ ] 13. Print the startup line only after the server is listening and show a friendly EADDRINUSE hint
- [ ] 14. Add a test covering JSONL input for both `recap <file>` and `add <file>`
