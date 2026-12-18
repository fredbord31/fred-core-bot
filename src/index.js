import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import fs from 'node:fs/promises';
import pino from 'pino';

const OWNER_NUM = (process.env.OWNER_JID_NUMBER || '393927483420').replace(/\D/g, '');
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'fredbord31@gmail.com';
const PREFIX = process.env.BOT_PREFIX || '.';
const PAIRING_PHONE = (process.env.PAIRING_PHONE || '').replace(/\D/g, '');
const normNum = (j = '') => j.replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');

const MENU = [
  '╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮',
  '│ ⚡ FRED CORE BOT • 1000+ COMANDOS       │',
  '│ 👑 Fred • +39 392 748 3420            │',
  `│ 📧 ${OWNER_EMAIL}      │`,
  '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
  '👑 OWNER: .adminme .setbannerimg .setbanneraudio .lockbanner .eval',
  '🔌 SUBBOTS: .subbot .code .listsubbots .delsubbot',
  '🛡️ ADMIN: .kick .ban .promote .demote .abrir .cerrar .tagall .hidetag',
  '🎴 RW/SPOTIFY: .rw .claim .harem .spotify .spsearch .lyrics',
  '🎨 STICKERS: .saudio .s .sgif .smeta .toimg .brat .qc',
].join('\n');

async function startBot(dir, opts = {}) {
  const isSub = opts.type === 'SUBBOT';
  const { state, saveCreds } = await useMultiFileAuthState(dir);
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: ['FredCore', 'Chrome', '2.0.0'] });
  sock.ev.on('creds.update', saveCreds);

  if (!state.creds.registered && opts.phone) {
    setTimeout(async () => console.log('🔑 CÓDIGO:', await sock.requestPairingCode(opts.phone)), 3000);
  }
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && !opts.phone) qrcode.generate(qr, { small: true });
    if (connection === 'open') console.log('✅ ONLINE:', isSub ? 'SUBBOT' : 'MAIN_OWNER');
    if (connection === 'close' && lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) startBot(dir, opts);
  });
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0];
    if (!m?.message || m.key.fromMe) return;
    const jid = m.key.remoteJid;
    const num = normNum(m.key.participant || jid);
    const body = m.message.conversation || m.message.extendedTextMessage?.text || '';
    if (!body.startsWith(PREFIX)) return;
    const [raw, ...args] = body.slice(PREFIX.length).trim().split(/\s+/);
    const cmd = (raw || '').toLowerCase();

    if (cmd === 'menu') {
      const img = await fs.readFile('./media/banner.jpg').catch(() => null);
      await sock.sendMessage(jid, img ? { image: img, caption: MENU } : { text: MENU }, { quoted: m });
    }
    if (cmd === 'adminme' && num === OWNER_NUM && jid.endsWith('@g.us')) {
      await sock.groupParticipantsUpdate(jid, [`${OWNER_NUM}@s.whatsapp.net`], 'promote');
      await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m });
    }
    if ((cmd === 'subbot' || cmd === 'code') && args[0]) {
      const p = normNum(args[0]);
      const isMe = p === OWNER_NUM;
      startBot(isMe ? './auth_main' : `./auth_subbots/${p}`, { type: isMe ? 'MAIN_OWNER' : 'SUBBOT', phone: p });
      await sock.sendMessage(jid, { text: isMe ? '👑 Vinculando MAIN_OWNER...' : `🔌 Vinculando subbot +${p}...` }, { quoted: m });
    }
  });
}

startBot('./auth_main', { type: 'MAIN_OWNER', phone: PAIRING_PHONE });
