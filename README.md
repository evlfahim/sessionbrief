# SessionBrief

**A local-first one-page recap that turns an AI session's prompts, tool calls, files touched and token cost into a portable, shareable summary with a clear next action — no account, no network required.**

![SessionBrief desktop](docs/screenshots/desktop.png)
![SessionBrief mobile](docs/screenshots/mobile.png)

## Why it's better

| | Chat logs | pi-recap | WWDC-Recap-style static markdown | **SessionBrief** |
|---|---|---|---|---|
| Portable (exportable) | ❌ scrolls away | ❌ terminal-only | ✅ static file | ✅ HTML / Markdown / JSON |
| Live session data | ❌ | ✅ | ❌ | ✅ |
| Files touched | ❌ | ❌ | ❌ | ✅ |
| Token / cost totals | ❌ | ❌ | ❌ | ✅ |
| Clear next action | ❌ | ❌ | ❌ | ✅ |
| Local-first, no account | ❌ | ✅ | ✅ | ✅ |

## Features

- Auto-derived session goal from the first turn (heuristic, with an optional cheap-model refinement)
- One-page recap: goal, last turns, files touched, tool calls, token/cost totals, next action
- Portable export: single self-contained HTML page, Markdown, or JSON
- Local-first: all data in a local JSON store — no network, no account
- Cheap summarization: heuristic-first, optional fast model, near-zero cost
- Keyboard-navigable web UI and CLI, theme-agnostic high-contrast styling
- Plugin-ready core: pure logic module separate from the UI

## Install and run

```sh
npm install
npm run build      # compiles TypeScript to dist/
npm test           # runs the vitest suite
npm run typecheck  # tsc --noEmit
```

The CLI is exposed as `sessionbrief` (via the `bin` entry). After `npm run build` you can run it with `node dist/cli.js ...` or link it with `npm link`.

```sh
sessionbrief add sample.json --id demo   # ingest an events file
sessionbrief recap demo                   # print the one-page recap
sessionbrief export demo html recap.html  # portable export
sessionbrief serve                        # local web UI on http://127.0.0.1:4173/
```

## CLI

```sh
sessionbrief recap <session>                      # print the one-page recap (id or events file)
sessionbrief add <file> [--id <id>]               # ingest an events file into the store
sessionbrief list                                 # list stored sessions
sessionbrief export <session> <html|markdown|json> [file]   # export a one-page recap
sessionbrief serve [--port N]                     # start the local web UI (default 4173)
```

Options:

- `--model=<cmd>` — cheap-model command. Receives `{session, recap}` on stdin and must print `{goal?, nextAction?}` on stdout. Any failure falls back to the heuristic recap. Also settable via `SESSIONBRIEF_MODEL_CMD`.
- Store path via `SESSIONBRIEF_STORE` (default `~/.sessionbrief/store.json`).

## Web UI

```sh
sessionbrief serve            # http://127.0.0.1:4173/
```

Single-page recap view with keyboard navigation (↑/↓/j/k to move, Enter to focus the recap, Esc to clear), theme-agnostic high-contrast styling (`prefers-color-scheme`, `prefers-contrast: more`, `prefers-reduced-motion`), skip link and ARIA listbox roles.

JSON API:

- `GET /api/sessions` — list stored sessions
- `GET /api/sessions/:id` — session + recap (recap generated on the fly if not stored)
- `GET /api/recaps` — stored recaps

## Export

`sessionbrief export <session> <html|markdown|json> [file]` prints to stdout or writes a file. The optional `[file]` must differ from the format argument (e.g. `export s json out.json`, not `export s json json`); omit it to print to stdout. The HTML output is a standalone, self-contained page; Markdown and JSON are plain text. Exports are also saved to the store.

## Cheap-model summarization

The heuristic recap (goal from the first prompt, files touched, tool calls, token/cost totals, next action) is always computed. Optionally pass `--model=<cmd>` (or set `SESSIONBRIEF_MODEL_CMD`) to refine `goal` and `nextAction` with a fast local model. The command receives `{session, recap}` on stdin and must print `{goal?, nextAction?}` on stdout; on timeout, error or invalid JSON the heuristic recap is used unchanged.

## Becoming a plugin

The core is a framework-free TypeScript module (`src/index.ts`, exported from the package root). No UI, no Node-only dependencies beyond the standard library.

```ts
import {
  ingestSession, generateRecap, summarizeSession,
  Store, exportRecap, createApp,
} from 'sessionbrief';

const session = ingestSession(eventsJson, 'my-session');
const recap = generateRecap(session);                    // heuristic
const { recap: refined, source } = await summarizeSession(session, mySummarizer);
const html = exportRecap(session, recap, 'html');
```

### As a pi / Claude-Code-style extension

Import the core in the extension's entry point, ingest the session events, generate the recap, and render it in the panel (e.g. as a Markdown or HTML block). Use `summarizeSession` with your own `Summarizer` (a `(session, recap) => Promise<{goal?, nextAction?} | null>`) to plug in your model.

### As a browser extension

Expose the same core to a content script / popup:

- Content script captures prompts/tool calls/cost events from the page (or receives them via `chrome.storage` / `postMessage`).
- Popup imports the core (bundle `dist/index.js` with esbuild/rollup), calls `ingestSession` → `generateRecap` → `exportRecap(..., 'html')` and renders the HTML in the popup.
- No network needed; all state lives in the local store (or `chrome.storage.local`).

## Project layout

```
src/
  types.ts       — Session/Recap/SessionEvent types
  ingest.ts      — event parsing/normalization
  recap.ts       — heuristic recap generator
  store.ts       — JSON file store
  export.ts      — HTML/Markdown/JSON export
  summarize.ts   — cheap-model hook + heuristic fallback
  server.ts      — tiny Node HTTP server + web UI
  cli.ts         — CLI entry
  index.ts       — plugin-ready core entry
test/            — vitest suite
```

## License

MIT
