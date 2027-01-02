import { text, reply, getJSON } from '../lib/h.js';
import { findPublicWorks, videoFiles } from '../lib/archive.js';

const LANGUAGES = new Map([
  ['es', ['español', 'es']], ['espanol', ['español', 'es']], ['spanish', ['español', 'es']],
  ['en', ['inglés', 'us']], ['ingles', ['inglés', 'us']], ['english', ['inglés', 'us']],
  ['fr', ['francés', 'fr']], ['frances', ['francés', 'fr']], ['french', ['francés', 'fr']],
  ['de', ['alemán', 'de']], ['aleman', ['alemán', 'de']], ['german', ['alemán', 'de']],
  ['it', ['italiano', 'it']], ['italiano', ['italiano', 'it']],
  ['pt', ['portugués', 'br']], ['portugues', ['portugués', 'br']], ['portuguese', ['portugués', 'br']],
]);
// cada país de JustWatch nombra distinto su página de búsqueda; la que no toca da 404
const SEARCH_PATH = { es: 'buscar', us: 'search', fr: 'recherche', de: 'Suche', it: 'cerca', br: 'busca' };
const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MAX_EPISODES = 10;

// Envía la obra desde Internet Archive; false si no hay ninguna de libre difusión.
async function sendWork(ctx, title, language, series, from) {
  let work, files = [];
  try {
    for (const found of await findPublicWorks(getJSON, title, language)) {
      files = await videoFiles(getJSON, found.identifier);
      if (series ? files.length > 1 : files.length) { work = found; break; }
    }
  } catch (e) { console.error('archive fallo:', e.message); }
  if (!work) return false;

  // en una película va el archivo más grande (los demás suelen ser extras o tráileres)
  const chosen = series ? files.slice(from - 1, from - 1 + MAX_EPISODES) : [files.reduce((a, b) => (b.size > a.size ? b : a))];
  if (!chosen.length) { await text(ctx, `Solo hay ${files.length} episodios.`); return true; }
  await text(ctx, `⏳ Enviando *${work.title}* (${series ? `${chosen.length} de ${files.length} episodios` : 'película completa'}). Puede tardar unos minutos.`);
  for (const file of chosen) {
    try {
      await reply(ctx, { document: { url: file.url }, mimetype: 'video/mp4', fileName: file.name, caption: `🎬 ${work.title}\nDe libre difusión · archive.org` });
    } catch (e) {
      console.error('envio archive fallo:', e.message);
      await text(ctx, `❌ No pude enviar el archivo. Puedes verlo aquí: https://archive.org/details/${work.identifier}`);
      return true;
    }
  }
  const next = from + chosen.length;
  if (series && next <= files.length) await text(ctx, `Para los siguientes: *#serie ${title} ${next}*`);
  return true;
}

const command = (series) => async (ctx) => {
  const name = series ? 'serie' : 'movie';
  const kind = series ? 'serie' : 'película';
  const usage = `Uso: #${name} nombre de ${kind} | idioma (por ejemplo: #${name} ${series ? 'Alice Comedies' : 'Nosferatu | inglés'}).`;
  const words = ctx.args.join(' ').trim().split(/\s+/).filter(Boolean);
  // "#serie nombre idioma 11" sigue desde el episodio 11
  const from = series && words.length > 1 && /^\d{1,3}$/.test(words.at(-1)) ? Math.max(1, Number(words.pop())) : 1;
  const input = words.join(' ');
  if (!input) return text(ctx, usage);

  const parts = input.split('|').map((part) => part.trim());
  let title = parts[0];
  let language = parts[1] || '';
  if (!language) {
    const rest = title.split(/\s+/);
    if (rest.length > 1 && LANGUAGES.has(normalize(rest.at(-1)))) {
      language = rest.pop();
      title = rest.join(' ');
    }
  }
  if (!title) return text(ctx, usage);

  const selected = language ? LANGUAGES.get(normalize(language)) : null;
  if (language && !selected) return text(ctx, 'Idioma no reconocido. Prueba español, inglés, francés, alemán, italiano o portugués.');
  if (await sendWork(ctx, title, selected?.[0], series, from)) return;

  const [label, country] = selected || LANGUAGES.get('es');
  const url = `https://www.justwatch.com/${country}/${SEARCH_PATH[country]}?q=${encodeURIComponent(title)}`;
  return text(ctx, `🎬 *${title}*\nNo tengo una copia de libre difusión${selected ? ` en ${label}` : ''}.\nMira dónde verla legalmente en JustWatch:\n${url}`);
};

export const movieCommands = { movie: command(false), serie: command(true) };
