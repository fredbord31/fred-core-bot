import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('.play manda la ficha antes que el audio', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [{ artistName: 'A', trackName: 'T', artworkUrl100: 'https://x/100x100.jpg' }] }));
  const fake = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'ytf-')), 'yt-dlp');
  await fs.writeFile(fake, `#!/bin/sh
[ "$1" = --version ] && exit 0
while [ $# -gt 0 ]; do [ "$1" = -o ] && out=$2; shift; done
echo x > "\${out%.*}.mp3"
echo '{"ext":"mp3","title":"T"}'
`, { mode: 0o755 });
  process.env.YTDLP_BIN = fake;
  const sent = [];
  try {
    const { mediaCommands: fresh } = await import('../src/commands/media.js');
    await fresh.play({ jid: '1@g.us', msg: { key: {} }, args: ['a', 't'], sock: { sendMessage: async (_, c) => sent.push(c) } });
  } finally { globalThis.fetch = realFetch; }
  assert.deepEqual(sent.filter((c) => !c.react).map((c) => (c.image ? 'ficha' : c.audio ? 'audio' : c.text)), ['ficha', 'audio']);
});
