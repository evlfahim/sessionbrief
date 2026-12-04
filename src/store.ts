import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Session, Recap } from './types.js';

export interface StoreData {
  sessions: Record<string, Session>;
  recaps: Record<string, Recap>;
}

export class StoreError extends Error {}

function emptyData(): StoreData {
  return { sessions: {}, recaps: {} };
}

export class Store {
  constructor(public readonly filePath: string) {}

  private load(): StoreData {
    if (!existsSync(this.filePath)) return emptyData();
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.filePath, 'utf8'));
    } catch (err) {
      throw new StoreError(`failed to parse store file ${this.filePath}: ${(err as Error).message}`);
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
      throw new StoreError('store file must contain a JSON object');
    const data = raw as Partial<StoreData>;
    return {
      sessions: data.sessions && typeof data.sessions === 'object' ? data.sessions : {},
      recaps: data.recaps && typeof data.recaps === 'object' ? data.recaps : {},
    };
  }

  private save(data: StoreData): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = join(dirname(this.filePath), `.tmp-${process.pid}-${Date.now()}`);
    writeFileSync(tmp, JSON.stringify(data, null, 2));
    renameSync(tmp, this.filePath);
  }

  saveSession(session: Session): Session {
    if (!session || typeof session.id !== 'string' || !session.id.trim())
      throw new StoreError('session requires a non-empty id');
    if (!Array.isArray(session.events)) throw new StoreError('session requires an events array');
    const data = this.load();
    data.sessions[session.id] = session;
    this.save(data);
    return session;
  }

  getSession(id: string): Session | undefined {
    return this.load().sessions[id];
  }

  listSessions(): Session[] {
    return Object.values(this.load().sessions);
  }

  deleteSession(id: string): boolean {
    const data = this.load();
    if (!(id in data.sessions)) return false;
    delete data.sessions[id];
    delete data.recaps[id];
    this.save(data);
    return true;
  }

  saveRecap(id: string, recap: Recap): Recap {
    if (!id || !id.trim()) throw new StoreError('recap requires a session id');
    if (!recap || typeof recap !== 'object') throw new StoreError('recap must be an object');
    const data = this.load();
    data.recaps[id] = recap;
    this.save(data);
    return recap;
  }

  getRecap(id: string): Recap | undefined {
    return this.load().recaps[id];
  }

  listRecaps(): Array<{ id: string; recap: Recap }> {
    return Object.entries(this.load().recaps).map(([id, recap]) => ({ id, recap }));
  }
}
