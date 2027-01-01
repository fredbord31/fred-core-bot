// Extrae un .zip sin depender de "unzip", que muchos servidores no traen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

export async function unzip(zip, dest) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06'));
  if (end < 0) throw new Error('Zip no válido');
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i -= 1) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const mode = zip.readUInt32LE(at + 38) >>> 16;
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);

    const file = path.join(dest, name);
    if (!file.startsWith(path.join(dest, path.sep))) throw new Error('Zip con rutas no permitidas');
    if (name.endsWith('/')) { await fs.mkdir(file, { recursive: true }); continue; }
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    await fs.mkdir(path.dirname(file), { recursive: true });
    if ((mode & 0o170000) === 0o120000) await fs.symlink(data.toString(), file);
    else await fs.writeFile(file, data, { mode: mode & 0o777 || 0o644 });
  }
}
