// Atajos: lo que escribe el usuario -> comando real
export const SHORTCUTS = {
  c: 'claim', r: 'rw', p: 'play', m: 'menu', h: 'harem', b: 'bal', d: 'daily', w: 'work', i: 'charinfo', t: 'top', st: 'stickers',
  cl: 'claim', rl: 'rw', hr: 'harem', bl: 'bal', dl: 'daily', wk: 'work', sp: 'spotify', ly: 'lyrics', pl: 'play',
  mn: 'menu', ayuda: 'help', comandos: 'menu', tienda: 'shop', inv: 'inventory', reclamar: 'claim', personaje: 'rw',
  diario: 'daily', saldo: 'bal', trabajar: 'work', musica: 'play', letra: 'lyrics', sticker: 's', st: 's',
  wp: 'wallpaper', ia: 'ai', gp: 'gpt', tr: 'translate', cal: 'calc', wea: 'weather', clima: 'weather',
  dep: 'dep', ret: 'with', apostar: 'casino', ruleta: 'roulette',
};

// Palabras que funcionan sin prefijo (solo si el mensaje es exactamente esa palabra)
export const NOPREFIX = ['claim', 'rw', 'menu', 'menú', 'harem', 'daily', 'work', 'bal', 'reclamar'];

// [categoría, emoji, [[comando, descripción], ...]]
export const CATALOG = [
  ['MÚSICA', '🎧', [
    ['play', 'Busca una canción, muestra artista/álbum/género y envía el audio completo'],
    ['lyrics', 'Letra de una canción: .lyrics artista - canción'],
    ['cover', 'Portada del álbum de una canción'],
    ['spotify', 'Ficha de una canción (artista, álbum, género, año)'],
    ['yt', 'Descarga un video de YouTube (máx. 10 min)'],
  ]],
  ['ANIME Y RW (PERSONAJES)', '🌸', [
    ['rw', 'Aparece un personaje de anime aleatorio para reclamar'],
    ['claim', 'Reclama el personaje que apareció con .rw'],
    ['harem', 'Tu colección de personajes'],
    ['topharem', 'Ranking de los harems más valiosos'],
    ['charinfo', 'Info de un personaje: .charinfo nombre'],
    ['searchchar', 'Busca un personaje por nombre'],
    ['givechar', 'Regala un personaje (responde al mensaje de alguien)'],
    ['anime', 'Ficha de un anime: nota, episodios, géneros'],
    ['manga', 'Ficha de un manga'],
    ['waifu', 'Imagen de waifu'], ['neko', 'Imagen de neko'], ['husbando', 'Imagen de husbando'], ['kitsune', 'Imagen de kitsune'], ['wallpaper', 'Fondo anime'],
  ]],
  ['REACCIONES ANIME (GIFS ANIMADOS)', '🎭', [
    ['hug', 'Abrazar'], ['kiss', 'Besar'], ['slap', 'Abofetear'], ['pat', 'Acariciar'], ['cry', 'Llorar'], ['angry', 'Enojarte'],
    ['baka', 'Decir baka'], ['dance', 'Bailar'], ['poke', 'Molestar'], ['bonk', 'Golpear'], ['kill', 'Eliminar (de broma)'], ['cuddle', 'Acurrucarse'],
    ['smile', 'Sonreír'], ['wink', 'Guiñar'], ['bite', 'Morder'], ['blush', 'Sonrojarse'], ['laugh', 'Reírte'], ['wave', 'Saludar'],
    ['highfive', 'Chocar los cinco'], ['tickle', 'Cosquillas'], ['sleep', 'Dormir'], ['yeet', 'Lanzar'], ['stare', 'Mirar fijo'], ['facepalm', 'Facepalm'],
  ]],
  ['ECONOMÍA', '💰', [
    ['bal', 'Tu saldo (cartera, banco, deuda)'], ['daily', 'Recompensa diaria'], ['weekly', 'Recompensa semanal'], ['monthly', 'Recompensa mensual'],
    ['work', 'Trabaja y gana monedas (cada hora)'], ['crime', 'Crimen: gana mucho o pierde'], ['slut', 'Apuesta rápida de suerte'],
    ['dep', 'Depositar en el banco: .dep 100 o .dep all'], ['with', 'Retirar del banco'], ['transfer', 'Enviar monedas a alguien'],
    ['rob', 'Robar monedas a alguien'], ['robbank', 'Asaltar el banco (arriesgado)'],
    ['shop', 'Ver la tienda'], ['buy', 'Comprar un objeto'], ['sell', 'Vender un objeto'], ['inventory', 'Tu inventario'],
    ['stocks', 'Precios del mercado'], ['invest', 'Invertir en bitcoin, oro, etc.'], ['crypto', 'Precios cripto'],
    ['loan', 'Pedir un préstamo'], ['payloan', 'Pagar tu deuda'], ['lottery', 'Comprar boleto de lotería'], ['casino', 'Apostar a cara o cruz'],
    ['gacha', 'Tirada de personaje por 500 monedas'], ['marry', 'Proponer matrimonio'], ['divorce', 'Divorciarte'], ['top', 'Ranking de monedas'],
  ]],
  ['JUEGOS', '🎮', [
    ['ttt', 'Tres en raya contra el bot'], ['hangman', 'Ahorcado'], ['guess', 'Adivinar letra del ahorcado'], ['blackjack', 'Blackjack con apuesta'],
    ['roulette', 'Ruleta: .roulette rojo 100'], ['slots', 'Tragamonedas'], ['mines', 'Minas'], ['russian', 'Ruleta rusa'], ['duel', 'Duelo contra alguien'],
    ['trivia', 'Pregunta de trivia'], ['truth', 'Verdad'], ['dare', 'Reto'], ['rps', 'Piedra, papel o tijera'], ['dice', 'Dado'], ['coin', 'Moneda'], ['8ball', 'Bola mágica'],
  ]],
  ['IA', '🤖', [
    ['ai', 'Pregúntale lo que quieras a la IA (recuerda la conversación)'], ['summarize', 'Resumir un texto'], ['rewrite', 'Reescribir un texto'],
    ['grammar', 'Corregir ortografía'], ['codeai', 'Pedir código'], ['debug', 'Encontrar errores en código'], ['sqlai', 'Generar SQL'], ['regex', 'Generar regex'],
    ['promptgen', 'Crear un prompt'], ['explain', 'Explicar un tema'], ['research', 'Investigar un tema'], ['factcheck', 'Verificar una afirmación'],
    ['persona', 'Darle una personalidad a la IA'], ['memory', 'Ver cuánto recuerda'], ['clearmem', 'Borrar la memoria'], ['tts', 'Texto a nota de voz'],
  ]],
  ['STICKERS Y AUDIO', '🎨', [
    ['s', 'Convierte imagen/video/gif en sticker'], ['toimg', 'Sticker a imagen'],
    ['bass', 'Audio con graves'], ['nightcore', 'Audio nightcore'], ['slowed', 'Audio lento'], ['reverb', 'Audio con eco'], ['pitch', 'Audio más agudo'], ['denoise', 'Quitar ruido'],
  ]],
  ['UTILIDADES', '🛠️', [
    ['ping', 'Velocidad del bot'], ['runtime', 'Tiempo encendido'], ['system', 'Uso de RAM'], ['info', 'Info del bot'], ['owner', 'Contacto del dueño'], ['report', 'Enviar un reporte'],
    ['calc', 'Calculadora'], ['unit', 'Convertir unidades'], ['currency', 'Convertir monedas'], ['weather', 'Clima de una ciudad'], ['time', 'Hora en una zona'], ['worldclock', 'Hora en varias ciudades'],
    ['qr', 'Crear un QR'], ['barcode', 'Crear código de barras'], ['shorturl', 'Acortar enlace'], ['unshort', 'Ver destino de un enlace acortado'],
    ['whois', 'Datos de un dominio'], ['dns', 'Registros DNS'], ['ip', 'Ubicación de una IP'], ['pinghost', 'Ver si una web responde'], ['ssl', 'Vencimiento del certificado SSL'],
    ['json', 'Formatear JSON'], ['base64', 'Codificar base64'], ['base64d', 'Decodificar base64'], ['hash', 'Hash SHA256'], ['uuid', 'Generar UUID'], ['password', 'Generar contraseña'],
    ['translate', 'Traducir: .translate en hola'], ['figlet', 'Texto en letras grandes'], ['ascii', 'Texto ASCII'],
  ]],
  ['DIVERSIÓN', '🎉', [
    ['ship', 'Compatibilidad entre dos'], ['love', 'Porcentaje de amor'], ['gay', 'Porcentaje gay (broma)'], ['hot', 'Porcentaje hot'], ['iq', 'Tu IQ (broma)'], ['simprate', 'Nivel de simp'],
    ['roast', 'Insulto amistoso'], ['compliment', 'Un piropo'], ['horoscope', 'Horóscopo'], ['tarot', 'Carta del tarot'], ['cg', 'Compatibilidad del grupo'],
    ['confess', 'Confesión anónima'], ['anon', 'Mensaje anónimo'], ['say', 'El bot repite tu texto'], ['repeat', 'Repetir texto N veces'], ['spoiler', 'Texto oculto'],
    ['zalgo', 'Texto glitch'], ['emojify', 'Texto en letras emoji'], ['randomuser', 'Elige a alguien del grupo'],
  ]],
  ['ADMIN DE GRUPO', '🛡️', [
    ['kick', 'Expulsar (responde al mensaje)'], ['ban', 'Banear del grupo'], ['unban', 'Quitar baneo'], ['promote', 'Dar admin'], ['demote', 'Quitar admin'],
    ['abrir', 'Abrir el grupo'], ['cerrar', 'Cerrar el grupo'], ['link', 'Enlace del grupo'], ['revoke', 'Restablecer enlace'],
    ['hidetag', 'Mención oculta a todos'], ['tagall', 'Mencionar a todos'], ['warn', 'Advertir (3 = expulsión)'], ['unwarn', 'Quitar advertencia'], ['warns', 'Ver advertencias'],
    ['del', 'Borrar un mensaje (responde)'], ['welcome', 'Activar/desactivar bienvenida'], ['bye', 'Activar/desactivar despedida'], ['setdesc', 'Cambiar descripción'], ['setnamegc', 'Cambiar nombre'],
    ['setppgc', 'Cambiar foto (responde a una imagen)'], ['antilink', 'Borra enlaces de otros grupos'], ['antispam', 'Expulsa a quien haga spam'], ['antitoxic', 'Borra insultos'],
    ['antiraid', 'Expulsa a quien entre mientras está activo'], ['antiviewonce', 'Reenvía fotos de una sola vista'], ['modoadmin', 'Solo admins usan el bot'],
    ['listadmins', 'Lista de admins'], ['fantasmas', 'Miembros sin actividad'], ['kickfantasmas', 'Expulsa a los fantasmas'], ['rules', 'Ver reglas'], ['setrules', 'Definir reglas'],
    ['pin', 'Fijar mensaje'], ['unpin', 'Desfijar mensaje'], ['poll', 'Encuesta: .poll pregunta | op1 | op2'], ['sorteo', 'Sorteo entre los miembros'],
    ['lockcmds', 'Solo admins usan comandos'], ['unlockcmds', 'Desbloquear comandos'], ['logsgroup', 'Estadísticas del grupo'],
  ]],
  ['DUEÑO', '👑', [
    ['adminme', 'Hacerte admin del grupo'], ['maintenance', 'Modo mantenimiento'], ['banuser', 'Banear usuario del bot'], ['unbanuser', 'Quitar baneo'],
    ['vipadd', 'Agregar VIP'], ['vipdel', 'Quitar VIP'], ['viplist', 'Lista de VIPs'], ['owneradd', 'Agregar dueño'], ['ownerdel', 'Quitar dueño'], ['auditowner', 'Resumen de dueños'],
    ['block', 'Bloquear número'], ['unblock', 'Desbloquear número'], ['setname', 'Cambiar nombre del bot'], ['setbio', 'Cambiar bio'], ['setppbot', 'Cambiar foto del bot'],
    ['broadcast', 'Mensaje a todos los usuarios'], ['bcgroup', 'Mensaje a todos los grupos'], ['join', 'Unir el bot a un grupo por enlace'], ['leave', 'Sacar al bot del grupo'],
    ['dbbackup', 'Enviar copia de la base de datos'], ['logs', 'Estadísticas del bot'], ['restart', 'Reiniciar el bot'], ['syncidentity', 'Identidad del bot'], ['badge', 'Tu rango'],
    ['setprefix', 'Prefijo extra'], ['setbanner', 'Fijar banner del menú (URL)'], ['subbot', 'Vincular otro número como subbot'], ['code', 'Código de vinculación'],
    ['delsubbot', 'Borrar sesión de subbot'], ['bots', 'Bot principal'], ['mybot', 'Tu bot'],
  ]],
];

export const DESCRIPTIONS = Object.fromEntries(CATALOG.flatMap(([, , cmds]) => cmds));
