# FRED CORE BOT 🤖

Bot de WhatsApp (Baileys) con música, descargas, anime/RW, economía, juegos, IA, stickers y administración de grupos.

## 👑 Super owner acreditado
Fred conserva el acceso de superpropietario aunque el bot principal use el número de otra persona. Vincular o promover un número no le concede permisos de propietario.

Comprobación: escribe `.yoowner` (o `#yoowner`) y verás `👑 SUPER OWNER ACREDITADO`.

## 👑 Cambiar de bot principal
- `#bots` muestra los números conectados y cuál es el principal.
- Solo Fred puede enviar `#principal número` por privado a cualquier bot en línea. El número de destino debe estar vinculado y conectado; usa el código de país.
- `#principal` sin número muestra el actual. El cambio se guarda y la sesión anterior sigue como subbot. La página privada pasa a mostrar el nuevo principal.
- Para añadir otro número cuando ya hay un bot conectado, usa `#subbot número` por privado. La persona dueña del número debe aceptar la vinculación en su propio WhatsApp.

## 🤖 Sub-bot
Cualquiera puede escribir `#code` para recibir el código de vinculación de su propio número, en el mismo chat donde lo pide (máximo 20 subbots).

Si hay varios bots en un grupo, un admin puede escribir `#primary @bot` para que solo ese responda; `#primary off` lo quita.

## 👤 Perfil
- `#profile` muestra nivel, XP, actividad, monedas, personajes y si estás casado/a en el bot. Puedes ganar XP por usar comandos, como máximo una vez cada 30 segundos.
- `#sethbirt DD/MM/AA` guarda el día y mes; `#sethbirt quitar` los borra.
- `#setprofilebanner aleatorio` activa el banner animado. Envía o responde a una foto con `#setprofilebanner foto` para usarla. `#setprofilebanner quitar` lo borra.

## 📱 Menú 🎄 (¡FELIZ NAVIDAD!)
- Escribe `.menu`, `#menu` (también `menu` / `menú` sin prefijo).
- Sale un **banner animado de anime al azar** y el menú completo con todos los comandos y sus descripciones en el mismo mensaje.
- **Decoración y frases de Navidad** 🎅🏻🎄☃️: árbol navideño, Santa, nieve, renos, luces y mensajes bonitos de Navidad que rotan en cada menú.
- **Cada petición de `#menu` cambia de diseño** en ese chat: Navidad, Santa, nieve, renos, luces y muérdago, con encabezados y adornos distintos.
- Cada comando lleva su explicación/ejemplo.
- `.menu <categoría>` → solo esa categoría. Ej: `.menu música`, `.menu economía`
- `.help <comando>` → explicación con ejemplo de uso.

## 🔑 Código de vinculación
El código lo genera WhatsApp y dura unos minutos. El bot **solo pide uno cuando tú lo solicitas**: cada código nuevo anula el anterior y, si se piden muchos, WhatsApp bloquea el número un rato.
1. Abre la página del bot, entra como propietario e indica el número con código de país.
2. Toca **Pedir código y hacer principal**. Solo la sesión autenticada del propietario puede ver el estado o solicitar códigos.
3. En ese teléfono: **Dispositivos vinculados → Vincular un dispositivo → Vincular con el número de teléfono** y escribe el código.
4. Al conectarse, ese número pasa a ser el bot principal y el principal anterior queda como subbot.

⚠️ Ten **una sola copia** del bot encendida por número.

## 🔆 Siempre encendido (24/7)
- Si se cae la conexión, el bot se reconecta solo.
- La sesión, los subbots y la base de datos se guardan en `data/`. Esa carpeta debe conservarse entre reinicios (en Fly o Railway hace falta un volumen) y **nunca debe subirse a GitHub**: contiene el acceso a tu WhatsApp.
- Si cierras la sesión desde el teléfono, pide otro código en la página.

## 🎧 Descargas (con fuentes de respaldo automáticas)
| Comando | Qué hace |
|---|---|
| `.play <canción o enlace>` | Envía primero la ficha (portada, artista, álbum) y luego el audio |
| `.ytmp3` | Solo audio de YouTube |
| `.yt` / `.ytmp4` | Video de YouTube (máx. 3 h, sujeto al límite de tamaño de WhatsApp) |
| `.tiktok <enlace>` | TikTok sin marca de agua |
| `.instagram <enlace>` | Reel/foto de Instagram |
| `.facebook <enlace>` | Video de Facebook |
| `.twitter <enlace>` | Video de X/Twitter |
| `.mediafire <enlace>` | Archivo directo de MediaFire |
| `.spotifydl <enlace>` | Canción de Spotify |
| `.lyrics artista - canción` | Letra |
| `.cover <canción>` | Portada del álbum |

Las descargas usan **yt-dlp**, que el bot instala y actualiza solo. Los audios y videos admiten hasta 3 horas; el audio debe caber en 90 MB; los videos que pasan de 90 MB se envían como documento (hasta 1,5 GB). Los audios AAC se envían sin recodificarlos cuando es posible y las canciones pequeñas se guardan en una caché acotada. YouTube bloquea a muchos servidores: en ese caso la música se busca en **SoundCloud**. Para los videos de YouTube hace falta `YTDLP_COOKIES` (ruta a un archivo de cookies).

## 🎮 Menú y juegos en WhatsApp
- `.menu2` muestra el catálogo completo aquí mismo; `.menu2 música` filtra una categoría.
- `.juegos` lista los juegos que se pueden iniciar y jugar por comandos en WhatsApp, incluido ajedrez contra la IA con cuatro dificultades.
- Desde nivel 7 se desbloquean `.boss` y `.mazmorra`; la experiencia necesaria para subir aumenta por nivel.
- Hay 100 utilidades nuevas de texto, matemáticas, conversiones, fechas y azar; aparecen en `.menu2`.
- `#sav` convierte un video (enviado o respondido) en sticker con su audio, hasta 10 segundos.
- Para stickers con sonido, responde a un audio con `.guardarudio nombre`, mira `.audios` y envía/responde a una foto con `.sa número`. El audio del sticker se limita a 30 segundos y 1 MB, como exige WhatsApp.

## ▶️ Ejecutar
```bash
npm install
npm start
```
- Página de vinculación en el puerto `PORT` (3000 por defecto).
- Pruebas: `npm test`.
- IA: pon `GROQ_API_KEY` para respuestas rápidas; sin clave usa IA gratuita (con límite).

## ⚙️ Variables (ver env.example)
`BOT_PREFIX`, `OWNER_JID_NUMBER`, `PAIRING_PHONE`, `GROQ_API_KEY`, `YTDLP_BIN`, `YTDLP_COOKIES`, `DATA_DIR`, `AUTH_DIR`, `BOT_WEB_URL`, `PORT`

## 📂 Estructura
- `src/index.js` — conexión, prefijos, menú, detección de owner, subbots
- `src/web.js` — página de vinculación
- `src/lib/pairing.js` — petición del código
- `src/lib/menu.js` — diseños del menú
- `src/lib/downloaders.js` — motor de descargas con respaldos
- `src/commands/` — comandos por categoría (`meta.js` = catálogo del menú)

## 🎬 Cine
`#movie nombre [idioma]` y `#serie nombre [idioma] [desde qué episodio]` envían obras de libre difusión desde Internet Archive (10 episodios por tanda). Para el resto, indican dónde verlas legalmente.
