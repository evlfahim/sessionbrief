#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ingestSession } from './ingest.js';
import { generateRecap } from './recap.js';
import { summarizeSession, createCliSummarizer, type Summarizer } from './summarize.js';
import { Store, StoreError } from './store.js';
import { startServer } from './server.js';
import { exportRecap, type ExportFormat } from './export.js';
import type { Session, Recap } from './types.js';

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

function defaultStorePath(): string {
  return process.env.SESSIONBRIEF_STORE || join(homedir(), '.sessionbrief', 'store.json');
}

export function formatRecap(session: Session, recap: Recap): string {
  const lines: string[] = [];
  lines.push('SessionBrief — one-page recap');
  lines.push('='.repeat(40));
  lines.push(`Session:  ${session.id}`);
  lines.push(`Goal:     ${recap.goal}`);
  lines.push('');
  lines.push(`Events:   ${session.events.length}`);
  lines.push(`Tool calls: ${recap.toolCalls}`);
  lines.push(`Tokens:   ${recap.totalTokens}`);
  lines.push(`Cost:     $${recap.totalCostUsd.toFixed(4)}`);
  lines.push('');
  lines.push('Files touched:');
  if (recap.filesTouched.length === 0) lines.push('  (none)');
  else for (const f of recap.filesTouched) lines.push(`  - ${f}`);
  lines.push('');
  lines.push(`Next action: ${recap.nextAction}`);
  return lines.join('\n');
}

function loadSessionFromFile(path: string): Session {
  const raw = readFileSync(path, 'utf8');
  const trimmed = raw.trim();
  if (!trimmed) throw new Error(`events file is empty: ${path}`);
  // Whole-file JSON (session object or event array)
  try {
    const obj = JSON.parse(trimmed);
    if (Array.isArray(obj) || (obj && typeof obj === 'object' && Array.isArray(obj.events))) {
      return ingestSession(obj);
    }
  } catch {
    // not whole-file JSON — fall through to JSONL
  }
  // JSONL: one JSON event per non-empty line
  return ingestSession(trimmed);
}

function modelSummarizer(env: NodeJS.ProcessEnv, flag?: string): Summarizer | undefined {
  const cmd = flag || env.SESSIONBRIEF_MODEL_CMD;
  if (!cmd) return undefined;
  return createCliSummarizer(cmd);
}

function resolveSession(arg: string, store: Store): Session {
  if (existsSync(arg)) return loadSessionFromFile(arg);
  const fromStore = store.getSession(arg);
  if (fromStore) return fromStore;
  throw new Error(`session "${arg}" not found (not a file and not in store ${store.filePath})`);
}

const HELP = `sessionbrief — local-first AI session brief

Usage:
  sessionbrief recap <session>   Print the one-page recap (session id or events file)
  sessionbrief add <file> [--id <id>]   Ingest an events file into the local store
  sessionbrief list              List stored sessions
  sessionbrief export <session> <html|markdown|json> [file]   Export a one-page recap (file must differ from format; omit for stdout)
  sessionbrief serve [--port N]  Start the local web UI (default port 4173)

Options:
  --model=<cmd>   Cheap-model command (stdin: JSON {session, recap}; stdout: JSON {goal?, nextAction?})

  sessionbrief help              Show this help

Environment:
  SESSIONBRIEF_STORE       Path to the JSON store (default ~/.sessionbrief/store.json)
  SESSIONBRIEF_MODEL_CMD   Cheap-model command (same as --model=<cmd>)
`;

export async function runCli(argv: string[], env: NodeJS.ProcessEnv = process.env): Promise<CliResult> {
  const out: string[] = [];
  const err: string[] = [];
  const stdout = (s: string) => out.push(s);
  const stderr = (s: string) => err.push(s);
  const args = [...argv];
  const cmd = args.shift();

  try {
    if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
      stdout(HELP);
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    const store = new Store(env.SESSIONBRIEF_STORE || defaultStorePath());

    if (cmd === 'recap') {
      const arg = args.shift();
      if (!arg) {
        stderr('error: recap requires a session id or events file');
        return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      const session = resolveSession(arg, store);
      const modelFlag = args.find((a) => a.startsWith('--model='))?.slice('--model='.length);
      const { recap, source } = await summarizeSession(session, modelSummarizer(env, modelFlag));
      store.saveRecap(session.id, recap);
      stdout(formatRecap(session, recap));
      if (source === 'model') stdout('(goal/next action refined by model)');
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    if (cmd === 'export') {
      const arg = args.shift();
      const format = args.shift() as ExportFormat | undefined;
      if (!arg || !format || !['html','markdown','json'].includes(format)) {
        stderr('error: export requires <session> and a format (html|markdown|json)');
        return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      const outFile = args.find((a) => !a.startsWith('--'));
      if (outFile && outFile === format) {
        stderr(`error: out-file must differ from the format argument (got "${outFile}" twice); pass a distinct file path or omit the out-file to print to stdout`);
        return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      const session = resolveSession(arg, store);
      const modelFlag = args.find((a) => a.startsWith('--model='))?.slice('--model='.length);
      const { recap } = await summarizeSession(session, modelSummarizer(env, modelFlag));
      store.saveRecap(session.id, recap);
      const text = exportRecap(session, recap, format);
      const target = outFile;
      if (target) {
        writeFileSync(target, text);
        stdout(`exported ${format} to ${target}`);
      } else {
        stdout(text);
      }
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    if (cmd === 'add') {
      const file = args.shift();
      if (!file) {
        stderr('error: add requires an events file');
        return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      let id: string | undefined;
      const rest = args;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '--id' && rest[i + 1]) {
          id = rest[i + 1];
          i++;
        }
      }
      const session = loadSessionFromFile(file);
      const finalId = id ?? session.id;
      const toSave = { ...session, id: finalId };
      store.saveSession(toSave);
      stdout(`saved session ${finalId} (${toSave.events.length} events)`);
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    if (cmd === 'serve') {
      let port = 4173;
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '--port' && args[i + 1]) { port = Number(args[i + 1]); i++; }
      }
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        stderr('error: invalid --port');
        return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      let app: { port: number; host: string; close: () => Promise<void> };
      try {
        app = await startServer({ storePath: store.filePath, port, host: '127.0.0.1' });
      } catch (e) {
        const code = (e as NodeJS.ErrnoException)?.code;
        if (code === 'EADDRINUSE') {
          stderr(`error: port ${port} is already in use — is another SessionBrief server running? Try --port <other> or stop the process using port ${port}.`);
        } else {
          stderr(`error: could not start server: ${e instanceof Error ? e.message : String(e)}`);
        }
        return { code: 1, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      // print the startup line only after the server is listening
      // print the startup line only after the server is listening
      process.stdout.write(`SessionBrief UI running at http://127.0.0.1:${app.port}/\n`);
      // keep process alive; close on SIGINT/SIGTERM
      await new Promise<void>((resolve) => {
        const shutdown = () => { app.close().then(() => resolve(), () => resolve()); };
        process.once('SIGINT', shutdown);
        process.once('SIGTERM', shutdown);
      });
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    if (cmd === 'list') {
      const sessions = store.listSessions();
      if (sessions.length === 0) {
        stdout('(no sessions stored)');
        return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
      }
      for (const s of sessions) stdout(`${s.id}  (${s.events.length} events)`);
      return { code: 0, stdout: out.join('\n'), stderr: err.join('\n') };
    }

    stderr(`error: unknown command "${cmd}"`);
    stderr(HELP);
    return { code: 2, stdout: out.join('\n'), stderr: err.join('\n') };
  } catch (e) {
    stderr(`error: ${e instanceof StoreError || e instanceof Error ? e.message : String(e)}`);
    return { code: 1, stdout: out.join('\n'), stderr: err.join('\n') };
  }
}

/* istanbul ignore next */
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv.slice(2)).then((result) => {
    if (result.stdout) process.stdout.write(result.stdout + '\n');
    if (result.stderr) process.stderr.write(result.stderr + '\n');
    process.exit(result.code);
  });
}
