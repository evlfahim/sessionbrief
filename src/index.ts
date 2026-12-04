// SessionBrief core — framework-free, plugin-ready entry point.
export type { SessionEvent, Session, Recap } from './types.js';
export { IngestError, parseEvents, ingestSession } from './ingest.js';
export { generateRecap } from './recap.js';
export { Store, StoreError, type StoreData } from './store.js';
export { exportRecap, toHtml, toMarkdown, toJson, type ExportFormat } from './export.js';
export {
  heuristicSummarizer,
  createCliSummarizer,
  summarizeSession,
  type Summarizer,
  type ModelSummary,
  type SummarizeResult,
} from './summarize.js';
export { createApp, startServer, renderPage, type ServerOptions } from './server.js';
