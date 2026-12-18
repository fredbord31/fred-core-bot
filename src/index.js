import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import fs from 'node:fs/promises';
import pino from 'pino';
import { loadDB, saveDB } from './db.js';
import { createCommandRegistry } from './commands/index.js';

const OWNER_NUM = (process.env.OWNER_JID_NUMBER || '393927483420').replace(/\D/g, '');
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'fredbord31@gmail.com';
const PREFIXES = [...new Set([process.env.BOT_PREFIX || '.', '.', '#'])];
const PAIRING_PHONE = (process.env.PAIRING_PHONE || '').replace(/\D/g, '');
const normNum = (j = '') => j.replace(/@.+$/, '').replace(/:\d+$/, '').replace(/\D/g, '');

const MENU = [
  '╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮',
  '│  ⚡ FRED CORE BOT  •  MENÚ MASIVO ÚNICO (1000+ | MULTI-BOT)     │',
  '│  👑 SUPER OWNER: Fred [ACREDITADO]                            │',
  '│  📱 Tel: +39 392 748 3420     📧 fredbord31@gmail.com          │',
  '│  🤖 Modo: BOT PRINCIPAL       🎵 Audio Banner: ACTIVO           │',
  '│  🌐 API: https://tu-api.ejemplo.com   🔒 Banner: BLOQUEADO     │',
  '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
  '',
  '👑 ⌈ SECTOR ⌋ SUPER OWNER / ACREDITACIÓN (SOLO +39 392 748 3420)',
  '  ⚡ .adminme         ⚡ .demoteme        ⚡ .superowner      ⚡ .badge           ⚡ .forcepromote',
  '  ⚡ .setbanner       ⚡ .setbannerimg    ⚡ .setbanneraudio  ⚡ .setmenumusic    ⚡ .delbanneraudio',
  '  ⚡ .lockbanner      ⚡ .syncidentity    ⚡ .eval            ⚡ .exec            ⚡ .reload',
  '  ⚡ .restart         ⚡ .shutdown        ⚡ .broadcast       ⚡ .bcgroup         ⚡ .join',
  '  ⚡ .leave           ⚡ .setprefix       ⚡ .setname         ⚡ .setbio          ⚡ .setppbot',
  '  ⚡ .block           ⚡ .unblock         ⚡ .banuser         ⚡ .unbanuser       ⚡ .vipadd',
  '  ⚡ .vipdel          ⚡ .viplist         ⚡ .owneradd        ⚡ .ownerdel        ⚡ .auditowner',
  '  ⚡ .logs            ⚡ .dbbackup        ⚡ .apiroot         ⚡ .apihealth       ⚡ .apikey',
  '  ⚡ .maintenance     ⚡ .claimbot',
  '',
  '🔌 ⌈ SECTOR ⌋ BOT PRINCIPAL & SUBBOTS (CONTROL DE VINCULACIÓN)',
  '  🔌 .subbot          🔌 .serbot          🔌 .code            🔌 .bots            🔌 .listsubbots',
  '  🔌 .infosubbot      🔌 .delsubbot       🔌 .stopsubbot      🔌 .restartsubbot   🔌 .bansubbot',
  '  🔌 .unbansubbot     🔌 .subbotperms     🔌 .subbotstats     🔌 .mybot           🔌 .delbot',
  '  (Nota: Subbots NO pueden cambiar banner maestro, foto oficial, música del menú ni permisos de Super Owner)',
  '',
  '🛡️ ⌈ SECTOR ⌋ ADMIN DE GRUPO',
  '  ⚔️ .kick            ⚔️ .ban             ⚔️ .unban           ⚔️ .promote         ⚔️ .demote',
  '  ⚔️ .abrir           ⚔️ .cerrar          ⚔️ .link            ⚔️ .revoke          ⚔️ .tag',
  '  ⚔️ .tagall          ⚔️ .hidetag         ⚔️ .warn            ⚔️ .unwarn          ⚔️ .warns',
  '  ⚔️ .del             ⚔️ .purge           ⚔️ .mute            ⚔️ .unmute          ⚔️ .welcome',
  '  ⚔️ .bye             ⚔️ .setdesc         ⚔️ .setppgc         ⚔️ .setnamegc       ⚔️ .antilink',
  '  ⚔️ .antispam        ⚔️ .antinsfw        ⚔️ .antitoxic       ⚔️ .antiraid        ⚔️ .modoadmin',
  '  ⚔️ .antibot         ⚔️ .antifake        ⚔️ .antiviewonce    ⚔️ .listadmins      ⚔️ .fantasmas',
  '  ⚔️ .kickfantasmas   ⚔️ .rules           ⚔️ .setrules        ⚔️ .pin             ⚔️ .unpin',
  '  ⚔️ .poll            ⚔️ .sorteo          ⚔️ .lockcmds        ⚔️ .unlockcmds      ⚔️ .logsgroup',
  '',
  '🎴 ⌈ SECTOR ⌋ RW, ANIME, HAREM & SPOTIFY',
  '  🌸 .rw              🌸 .claim           🌸 .harem           🌸 .vote            🌸 .trade',
  '  🌸 .givechar        🌸 .lockchar        🌸 .topharem        🌸 .charinfo        🌸 .searchchar',
  '  🎧 .spotify         🎧 .spsearch        🎧 .playlist        🎧 .lyrics          🎧 .cover',
  '  🎧 .queue           🎧 .play            🎧 .play2           🎧 .ytmp3           🎧 .scdl',
  '',
  '🎨 ⌈ SECTOR ⌋ STICKERS, STICKER+AUDIO & EDICIÓN (140+ FUNCIONES)',
  '  🎬 .saudio          ✨ .s               ✨ .sticker         ✨ .sgif            ✨ .svideo',
  '  ✨ .surl            ✨ .sai             ✨ .savatar         ✨ .sanime          ✨ .s3d',
  '  ✨ .spixel          ✨ .scomic          ✨ .sneon           ✨ .sglass          ✨ .schibi',
  '  ✨ .sretro          ✨ .scyberpunk      ✨ .sremovebg       ✨ .scrop           ✨ .sfit',
  '  ✨ .sflip           ✨ .srotate         ✨ .sborder         ✨ .stext           ✨ .scaption',
  '  ✨ .smeta           ✨ .setpack         ✨ .setauthor       ✨ .delmeta         ✨ .toimg',
  '  ✨ .tovid           ✨ .togif           ✨ .steal           ✨ .findsticker     ✨ .packdl',
  '  ✨ .emojimix        ✨ .brat            ✨ .qc              ✨ .fakechat        ✨ .tweet',
  '',
  '🤖 ⌈ SECTOR ⌋ IA, VISIÓN, VOZ Y AGENTES (120+ FUNCIONES)',
  '  🧠 .ai .gpt .gpt4 .o3 .claude .gemini .deepseek .llama .mistral .qwen .perplexity',
  '  🧠 .vision .ocr .pdfai .docai .summarize .translate .rewrite .grammar .codeai .debug',
  '  🧠 .sqlai .regex .promptgen .jailbreakcheck .persona .memory .clearmem .tts .stt',
  '  🧠 .voiceclone .rvc .denoise .diarize .agent .research .websearch .factcheck .explain',
  '',
  '🎮 ⌈ SECTOR ⌋ JUEGOS, CREADOR DE JUEGOS Y ARCADES (220+ FUNCIONES)',
  '  🕹️ .gamecreator .playgame .gametest .exportgame .ttt .connect4 .chess .checkers .uno',
  '  🕹️ .poker .blackjack .roulette .slots .mines .sudoku .wordle .hangman .trivia .quiz',
  '  🕹️ .akinator .truth .dare .rps .dice .coin .8ball .russian .duel .tank .race .tetris',
  '  🕹️ .snake .pong .flappy .dungeon .rpg .raid .boss .guild .arena .pet .farm .fishing',
  '',
  '📥 ⌈ SECTOR ⌋ DESCARGAS, MULTIMEDIA Y STREAMING (130+ FUNCIONES)',
  '  ⬇️ .yt .ytmp4 .ttslide .ig .igstory .fb .tw .x .reddit .pinterest .pinimg .mediafire',
  '  ⬇️ .mega .gdrive .apk .modapk .torrent .anime .manga .hentaicheck .wallpaper .hd',
  '  ⬇️ .shazam .subtitles .m3u8 .streamdl',
  '',
  '💰 ⌈ SECTOR ⌋ ECONOMÍA, BANCO, EMPRESAS Y GACHA (150+ FUNCIONES)',
  '  💎 .bal .saldo .daily .weekly .monthly .work .crime .slut .rob .robbank .dep .with',
  '  💎 .transfer .shop .buy .sell .inventory .empresa .hire .fire .invest .crypto .stocks',
  '  💎 .loan .payloan .lottery .casino .gacha .marry .divorce .top',
  '',
  '🛠️ ⌈ SECTOR ⌋ UTILIDADES, DEV, CONVERSORES Y RED (160+ FUNCIONES)',
  '  🔧 .ping .runtime .system .menu .help .info .owner .report .calc .unit .currency .weather',
  '  🔧 .time .worldclock .qr .barcode .shorturl .unshort .whois .dns .ip .pinghost .ssl',
  '  🔧 .json .yaml .base64 .hash .uuid .password .zip .unzip .pdfmerge .img2pdf .compress',
  '  🔧 .ffmpeg .pitch .bass .nightcore .slowed .reverb .rmbg .upscale .colorize .exif .cdn',
  '',
  '🎉 ⌈ SECTOR ⌋ SOCIAL, ANIME, MEMES Y DIVERSIÓN (100+ FUNCIONES)',
  '  🎭 .ship .love .gay .hot .IQ .simprate .roast .compliment .horoscope .tarot .cg .hug',
  '  🎭 .kiss .slap .pat .cry .angry .baka .dance .poke .bonk .kill .cuddle .smile .wink',
  '  🎭 .confess .anon .say .repeat .spoiler .ascii .figlet .zalgo .emojify .randomuser',
  '',
  '╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮',
  '│  👑 SUPER ACREDITADO: FRED  •  +39 392 748 3420                 │',
  '│  📩 fredbord31@gmail.com  |  PRINCIPAL + SUBBOTS SINCRONIZADOS │',
  '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
].join('\n');

const MENU_CMDS = new Set([...MENU.matchAll(/(?<=[\s.])\.([a-z0-9]+)/gi)].map((x) => x[1].toLowerCase()));

const FRASES = [
  '「 El que no abandona a sus amigos vale más que la basura 」',
  '「 Si no te gusta tu destino, no lo aceptes 」',
  '「 Cree en ti, yo creo en el que cree en ti 」',
  '「 Los sueños no mueren mientras sigas luchando 」',
  '「 Hoy es un buen día para ser leyenda 」',
];
const ADORNOS = ['✦', '❀', '✧', '☾', '♡', '✿', '⚔️', '🌸'];

// Banners oficiales de animes populares (AniList), no imágenes generadas por IA
async function randomBanner() {
  try {
    const page = 1 + Math.floor(Math.random() * 10);
    const r = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        query: `query($page:Int){Page(page:$page,perPage:25){media(type:ANIME,sort:POPULARITY_DESC,isAdult:false){title{romaji} bannerImage}}}`,
        variables: { page },
      }),
    });
    const list = (await r.json()).data.Page.media.filter((m) => m.bannerImage);
    const pick = list[Math.floor(Math.random() * list.length)];
    return pick ? { url: pick.bannerImage, title: pick.title.romaji } : null;
  } catch {
    return null;
  }
}

function decorateMenu() {
  const a = ADORNOS[Math.floor(Math.random() * ADORNOS.length)];
  const frase = FRASES[Math.floor(Math.random() * FRASES.length)];
  const line = `${a} ━━━━━━━━━━━━━━━━━━━━━━━━ ${a}`;
  return `${line}\n${frase}\n${line}\n\n${MENU}\n\n${line}\n🌸 Prueba: *.play yellow coldplay*  •  *.rw*  •  *.claim*\n${line}`;
}

const db = await loadDB();
const registry = createCommandRegistry();
const startTime = Date.now();

async function startBot(dir, opts = {}) {
  const isSub = opts.type === 'SUBBOT';
  const { state, saveCreds } = await useMultiFileAuthState(process.env.AUTH_DIR ? `${process.env.AUTH_DIR}/${dir.replace(/^\.\//, '')}` : dir);
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: Browsers.ubuntu('Chrome') });
  sock.ev.on('creds.update', saveCreds);

  let codeRequested = false;
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && opts.phone && !state.creds.registered && !codeRequested) {
      codeRequested = true;
      try { console.log('🔑 CÓDIGO:', await sock.requestPairingCode(opts.phone)); }
      catch (e) { console.error('Error pidiendo código:', e.message); codeRequested = false; }
    } else if (qr && !opts.phone) qrcode.generate(qr, { small: true });
    if (connection === 'open') console.log('✅ ONLINE:', isSub ? 'SUBBOT' : 'MAIN_OWNER');
    if (connection === 'close' && lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) setTimeout(() => startBot(dir, opts), 3000);
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      try { await handleMessage(sock, m); }
      catch (e) { console.error('Error en comando:', e?.message || e); }
    }
  });
}

async function handleMessage(sock, m) {
    if (!m?.message) return;
    const jid = m.key.remoteJid;
    if (jid === 'status@broadcast') return;
    // Mensajes enviados desde el propio número del bot (el dueño) también cuentan como comandos
    const num = m.key.fromMe ? OWNER_NUM : normNum(m.key.participant || jid);
    const body = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.videoMessage?.caption || '';
    const usedPrefix = PREFIXES.find(p => body.startsWith(p));
    if (!usedPrefix) return;
    const [raw, ...args] = body.slice(usedPrefix.length).trim().split(/\s+/);
    const cmd = (raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (cmd === 'menu' || cmd === 'help' || cmd === 'menu2') {
      const banner = await randomBanner();
      const caption = decorateMenu() + (banner ? `\n🎞️ Banner: ${banner.title}` : '');
      await sock.sendMessage(jid, banner ? { image: { url: banner.url }, caption } : { text: caption }, { quoted: m });
      return;
    }
    if (cmd === 'adminme' && num === OWNER_NUM && jid.endsWith('@g.us')) {
      await sock.groupParticipantsUpdate(jid, [`${OWNER_NUM}@s.whatsapp.net`], 'promote');
      await sock.sendMessage(jid, { text: '👑 Ya eres admin.' }, { quoted: m });
      return;
    }
    if ((cmd === 'subbot' || cmd === 'code') && args[0]) {
      const p = normNum(args[0]);
      const isMe = p === OWNER_NUM;
      startBot(isMe ? './auth_main' : `./auth_subbots/${p}`, { type: isMe ? 'MAIN_OWNER' : 'SUBBOT', phone: p });
      await sock.sendMessage(jid, { text: isMe ? '👑 Vinculando MAIN_OWNER...' : `🔌 Vinculando subbot +${p}...` }, { quoted: m });
      return;
    }
    if (!registry.has(cmd) && MENU_CMDS.has(cmd)) {
      await sock.sendMessage(jid, { text: `🚧 *${PREFIXES[0]}${cmd}* todavía no está disponible. Usa *.menu* y prueba otro comando.` }, { quoted: m });
      return;
    }
    if (registry.has(cmd)) {
      try {
      await registry.run(cmd, {
        sock,
        jid,
        msg: m,
        args,
        senderNum: num,
        ownerNum: OWNER_NUM,
        isSuperOwner: num === OWNER_NUM,
        normNum,
        db,
        saveDB,
        startTime,
      });
      } catch (e) {
        console.error(`Error en .${cmd}:`, e?.message || e);
        await sock.sendMessage(jid, { text: `❌ Falló *.${cmd}*: ${e?.message || 'error desconocido'}` }, { quoted: m });
      }
    }
}

startBot('./auth_main', { type: 'MAIN_OWNER', phone: PAIRING_PHONE });
