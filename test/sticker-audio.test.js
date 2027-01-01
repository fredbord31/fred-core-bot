import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateWAMessageContent } from '@whiskeysockets/baileys';
import { ffmpeg } from '../src/lib/h.js';
import { toStickerSound, toStickerWebp } from '../src/commands/tools.js';
import { createCommandRegistry } from '../src/commands/index.js';

test('los stickers con audio salen en un formato que Baileys acepta', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sa-'));
  const make = async (name, args) => { const f = path.join(dir, name); await ffmpeg([...args, f]); return fs.readFile(f); };
  const video = await make('v.mp4', ['-f', 'lavfi', '-i', 'testsrc=d=12:s=320x240', '-f', 'lavfi', '-i', 'sine=d=12', '-shortest', '-pix_fmt', 'yuv420p']);
  const longAudio = await make('a.mp3', ['-f', 'lavfi', '-i', 'sine=d=45']);
  const mute = await make('m.mp4', ['-f', 'lavfi', '-i', 'testsrc=d=1:s=64x64', '-pix_fmt', 'yuv420p']);
  const upload = async () => ({ mediaUrl: 'https://x', directPath: '/x' });

  const sticker = await toStickerWebp(video, true);
  assert.ok(sticker.length <= 1_000_000);
  for (const sound of [await toStickerSound(video, 10), await toStickerSound(longAudio)]) {
    const m = await generateWAMessageContent({ sticker, sound }, { upload, jid: '1@g.us' });
    assert.ok(m.audioStickerMessage.message.stickerMessage.audioMessage);
  }
  assert.equal(await toStickerSound(mute), null);
  for (const cmd of ['sav', 'stickervideo', 'sa', 'guardarudio', 'audios']) assert.ok(createCommandRegistry().has(cmd), cmd);
  await fs.rm(dir, { recursive: true, force: true });
});
