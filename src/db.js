import fs from 'node:fs/promises';
import path from 'node:path';

const DB_PATH = path.resolve('./data/db.json');
const DEFAULT_DB = { users: {}, groups: {}, subbots: {}, bannerLocked: true };

export async function loadDB() {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    return { ...DEFAULT_DB, ...JSON.parse(raw) };
  } catch {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await saveDB(DEFAULT_DB);
    return structuredClone(DEFAULT_DB);
  }
}

export async function saveDB(data) {
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2));
}
