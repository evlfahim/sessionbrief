# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-04

### Added

- Session ingestion: parse prompt/tool/file/cost events into a normalized session model (JSON session or JSON/JSONL event list).
- Heuristic recap generator: auto-derived goal from the first turn, last turns, files touched, tool calls, token/cost totals, and a clear next action.
- Local JSON file store for sessions and recaps (`SESSIONBRIEF_STORE`, default `~/.sessionbrief/store.json`).
- CLI: `recap`, `add`, `list`, `export`, `serve`.
- Local web UI: single-page recap view with keyboard navigation and theme-agnostic high-contrast styling, plus a JSON API (`/api/sessions`, `/api/sessions/:id`, `/api/recaps`).
- Portable export: standalone self-contained HTML, Markdown, and JSON one-page output.
- Optional cheap-model summarization hook (`--model=<cmd>` / `SESSIONBRIEF_MODEL_CMD`) with heuristic fallback on timeout, error or invalid JSON.
- Plugin-ready core: framework-free TypeScript module exported from the package root.
