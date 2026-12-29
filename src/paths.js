// Todo lo que el bot guarda (sesión de WhatsApp, base de datos, yt-dlp) vive en una sola carpeta,
// para que baste con conservar esa carpeta (o montar un volumen en ella).
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const AUTH_BASE = path.resolve(process.env.AUTH_DIR || DATA_DIR);
export const MAIN_AUTH = path.join(AUTH_BASE, 'auth_main');
export const SUBBOTS_DIR = path.join(AUTH_BASE, 'auth_subbots');
export const subbotAuth = (phone) => path.join(SUBBOTS_DIR, String(phone).replace(/\D/g, ''));
