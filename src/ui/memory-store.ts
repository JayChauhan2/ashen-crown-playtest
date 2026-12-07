import type { MemoryEntry } from '../sim/royal-memory';
import type { State } from '../sim/types';

type Row = { battle: string; index: number; note: MemoryEntry };
// A compound key makes retries idempotent. Different tabs append to different battles.
export async function openRoyalArchive() {
  let db: IDBDatabase | undefined;
  let history: MemoryEntry[] = [];
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('ashen-crown.royal-archive', 1);
      open.onupgradeneeded = () =>
        open.result.createObjectStore('observations', { keyPath: ['battle', 'index'] });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const rows = await new Promise<Row[]>((resolve, reject) => {
      const read = db!.transaction('observations').objectStore('observations').getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    history = rows.map((row) => row.note);
  } catch {
    db = undefined;
  }
  let battle = '',
    copied = 0;
  const retry: Row[] = [];
  return {
    history,
    start() {
      battle = Date.now().toString().padStart(16, '0') + '-' + crypto.randomUUID();
      copied = 0;
    },
    save(s: State | undefined) {
      if (!s || s.options.practice) return;
      const notes = s.memory.notes;
      if (!retry.length && s.memory.prior + copied === notes.length) return;
      const rows = retry.splice(0);
      for (let i = s.memory.prior + copied; i < notes.length; i++) {
        history.push(notes[i]);
        rows.push({ battle, index: copied++, note: notes[i] });
      }
      if (!db) return;
      try {
        const tx = db.transaction('observations', 'readwrite'),
          store = tx.objectStore('observations');
        for (const row of rows) store.put(row);
        tx.onabort = () => {
          for (const row of rows) retry.push(row);
        };
      } catch {
        for (const row of rows) retry.push(row);
      }
    },
  };
}
