import { text } from '../lib/h.js';

const LANGUAGES = new Map([
  ['es', ['español', 'es']], ['espanol', ['español', 'es']], ['spanish', ['español', 'es']],
  ['en', ['inglés', 'us']], ['ingles', ['inglés', 'us']], ['english', ['inglés', 'us']],
  ['fr', ['francés', 'fr']], ['frances', ['francés', 'fr']], ['french', ['francés', 'fr']],
  ['de', ['alemán', 'de']], ['aleman', ['alemán', 'de']], ['german', ['alemán', 'de']],
  ['it', ['italiano', 'it']], ['italiano', ['italiano', 'it']],
  ['pt', ['portugués', 'br']], ['portugues', ['portugués', 'br']], ['portuguese', ['portugués', 'br']],
]);
const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const movieCommands = {
  movie(ctx) {
    const input = ctx.args.join(' ').trim();
    if (!input) return text(ctx, 'Uso: #movie nombre de película | idioma (por ejemplo: #movie Dune | español).');

    const parts = input.split('|').map((part) => part.trim());
    let title = parts[0];
    let language = parts[1] || '';
    if (!language) {
      const words = title.split(/\s+/);
      const lastWord = normalize(words.at(-1) || '');
      if (LANGUAGES.has(lastWord)) {
        language = words.pop();
        title = words.join(' ');
      }
    }
    if (!title) return text(ctx, 'Escribe el nombre de la película. Ejemplo: #movie Dune | español');

    const selected = language ? LANGUAGES.get(normalize(language)) : LANGUAGES.get('es');
    if (!selected) return text(ctx, 'Idioma no reconocido. Prueba español, inglés, francés, alemán, italiano o portugués.');
    const url = `https://www.justwatch.com/${selected[1]}/search?q=${encodeURIComponent(title)}`;
    return text(ctx, `🎬 *${title}*\nIdioma solicitado: ${selected[0]}\nConsulta dónde verla legalmente en JustWatch:\n${url}\n\nLa disponibilidad y el audio/subtítulo dependen del país y del servicio.`);
  },
};
