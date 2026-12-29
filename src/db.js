import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './paths.js';

export const DB_PATH = path.join(DATA_DIR, 'db.json');
const DEFAULT_DB = { users: {}, groups: {}, subbots: {}, bannerLocked: true };

export async function loadDB() {
  let raw;
  try {
    raw = await fs.readFile(DB_PATH, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    const fresh = structuredClone(DEFAULT_DB);
    await saveDB(fresh);
    return fresh;
  }
  try {
    return { ...structuredClone(DEFAULT_DB), ...JSON.parse(raw) };
  } catch (e) {
    // Nunca pisar unos datos dañados: se apartan para poder recuperarlos.
    const backup = `${DB_PATH}.danado-${Date.now()}`;
    await fs.rename(DB_PATH, backup);
    console.error(`⚠️ Base de datos dañada (${e.message}). Guardada en ${backup}; empiezo con una nueva.`);
    return structuredClone(DEFAULT_DB);
  }
}

// Escrituras en fila y con renombrado: un corte a mitad no deja el archivo a medias.
let queue = Promise.resolve();
export function saveDB(data) {
  const json = JSON.stringify(data, null, 2);
  const run = queue.then(async () => {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    const tmp = `${DB_PATH}.tmp`;
    await fs.writeFile(tmp, json);
    await fs.rename(tmp, DB_PATH);
  });
  queue = run.catch(() => {});
  return run;
}
