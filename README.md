# FRED CORE BOT 🤖

Bot de WhatsApp (Baileys) con música, descargas, anime/RW, economía, juegos, IA, stickers y administración de grupos.

## 👑 Super owner acreditado
**+39 392 748 3420** — siempre reconocido como dueño principal (bot principal), aunque WhatsApp oculte el número con IDs `@lid`.  
Comprobación: escribe `.yoowner` (o `#yoowner`) y verás `👑 SUPER OWNER ACREDITADO`.

## 📱 Menú 🎄 (¡FELIZ NAVIDAD!)
- Escribe `.menu`, `#menu` (también `menu` / `menú` sin prefijo).
- Sale un **banner animado** (video GIF) con el menú como pie.
- **Decoración y frases de Navidad** 🎅🏻🎄☃️: árbol navideño, Santa, nieve, renos, luces y mensajes bonitos de Navidad que rotan en cada menú.
- **Cada vez cambia el diseño**: navidad 🎄, santa 🎅🏻, nieve ❄️, renos 🦌, luces ✨ y muérdago 💖 (rota en ese orden).
- Cada comando lleva su explicación/ejemplo.
- `.menu <categoría>` → solo esa categoría. Ej: `.menu música`, `.menu economía`
- `.help <comando>` → explicación con ejemplo de uso.

## 🔑 Código de vinculación
El código **no se puede dar de antemano**: lo genera WhatsApp cuando el bot arranca sin sesión.
1. Arranca el bot (`npm start` o despliega en Fly). En los logs verás, en grande:
   ```
   ╔══════════════════════════════════════╗
   ║  🔑 CÓDIGO DE VINCULACIÓN WHATSAPP  ║
   ║        +393927483420          ║
   ║           XXXX-XXXX                     ║
   ╚══════════════════════════════════════╝
   ```
2. En tu WhatsApp (+39 392 748 3420): **Dispositivos enlazados → Enlazar con número de teléfono** y escribe el código.
3. Si caduca (el QR dura ~20 s), el bot pide uno nuevo solo y lo vuelve a mostrar en los logs.

## 🔆 Siempre encendido (24/7)
- En el código: si se cae la conexión, el bot **se reconecta solo** cada 3 s.
- En Fly (`fly.toml`): `auto_stop_machines = 'off'` y `min_machines_running = 1` → la máquina **nunca se duerme ni se apaga**. Ya no hace falta tocar nada para que despierte.
- OJO: si la sesión se cierra (**loggedOut**), WhatsApp exige vincular otra vez (borra `auth_main`, arranca y usa el código nuevo). No borres la carpeta `auth_main` ni el volumen entre reinicios o perderás la sesión.

## 🎧 Descargas (con fuentes de respaldo automáticas)
| Comando | Qué hace |
|---|---|
| `.play <canción o enlace>` | Audio completo con ficha (artista, álbum, género, año) |
| `.ytmp3` | Solo audio de YouTube |
| `.yt` / `.ytmp4` | Video de YouTube (máx. 10 min) |
| `.tiktok <enlace>` | TikTok sin marca de agua |
| `.instagram <enlace>` | Reel/foto de Instagram |
| `.facebook <enlace>` | Video de Facebook |
| `.twitter <enlace>` | Video de X/Twitter |
| `.mediafire <enlace>` | Archivo directo de MediaFire |
| `.spotifydl <enlace>` | Canción de Spotify |
| `.lyrics artista - canción` | Letra |
| `.cover <canción>` | Portada del álbum |

Orden de descarga: **yt-dlp → Piped → Invidious → ytdl-core**, así si una fuente falla prueba la siguiente.

## ▶️ Ejecutar
```bash
npm install
npm start
```
- Sin `PAIRING_PHONE`: escanea el QR de la consola.
- Con `PAIRING_PHONE=393927483420`: te da un código de vinculación de 8 dígitos para ese número.
- Para que `.play`/descargas sean fiables instala yt-dlp (`pip install yt-dlp` o el binario en el PATH). El Dockerfile ya lo incluye.
- IA: pon `GROQ_API_KEY` para respuestas rápidas; sin clave usa IA gratuita (con límite).

## ⚙️ Variables (ver env.example)
`BOT_PREFIX`, `OWNER_JID_NUMBER`, `PAIRING_PHONE`, `GROQ_API_KEY`, `COBALT_API`, `YTDLP_BIN`, `AUTH_DIR`

## 📂 Estructura
- `src/index.js` — conexión, prefijos, menú, detección de owner, subbots
- `src/lib/menu.js` — diseños del menú
- `src/lib/downloaders.js` — motor de descargas con respaldos
- `src/commands/` — comandos por categoría (`meta.js` = catálogo del menú)
