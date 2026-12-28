import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
const DIR = process.env.DATA_DIR || 'database';
const FILE = path.join(DIR, 'data.json');
const empty = () => ({ seq: 0, entries: [], profiles: {}, log: [], settings: { whatsapp: '' }, admin: null });
let queue = Promise.resolve();
export async function read() {
  try { return JSON.parse(await fs.readFile(FILE, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return empty(); throw e; } // fichier corrompu : on n'écrase jamais
}
// Une seule instance du serveur : la file sérialise les écritures
export function update(fn) {
  const run = queue.then(async () => {
    await fs.mkdir(path.join(DIR, 'backups'), { recursive: true, mode: 0o700 });
    const db = await read();
    const result = fn(db);
    const day = new Date().toISOString().slice(0, 10);
    await fs.copyFile(FILE, path.join(DIR, 'backups', `${day}.json`)).catch(e => { if (e.code !== 'ENOENT') throw e; });
    const tmp = `${FILE}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db), { mode: 0o600 });
    await fs.rename(tmp, FILE);
    // les sauvegardes respectent la même durée de conservation
    const limit = new Date(Date.now() - Number(process.env.RETENTION_DAYS || 90) * 864e5).toISOString().slice(0, 10);
    for (const f of await fs.readdir(path.join(DIR, 'backups')))
      if (f.slice(0, 10) < limit) await fs.rm(path.join(DIR, 'backups', f));
    return result;
  });
  queue = run.catch(() => {});
  return run;
}
