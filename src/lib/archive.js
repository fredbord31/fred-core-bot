// Películas y series de libre difusión en Internet Archive.
const LANGS = { español: 'spa OR Spanish', inglés: 'eng OR English', francés: 'fre OR fra OR French', alemán: 'ger OR deu OR German', italiano: 'ita OR Italian', portugués: 'por OR Portuguese' };
// Cualquiera puede subir archivos y ponerles la licencia que quiera: solo vale la licencia libre
// en colecciones de cine clásico, o una obra tan antigua que ya es de dominio público.
const CURATED = ['feature_films', 'silent_films', 'classic_cartoons', 'prelinger'];
const PUBLIC_UNTIL = new Date().getFullYear() - 96;
const MAX_FILE_BYTES = 1500 * 1024 * 1024;

const words = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];

export function isPublic(doc) {
  const year = Number(doc.year);
  if (year > 1800 && year <= PUBLIC_UNTIL) return true;
  return /publicdomain|creativecommons/.test(doc.licenseurl || '') && [doc.collection].flat().some((c) => CURATED.includes(c));
}

export async function findPublicWorks(getJSON, title, language) {
  const wanted = words(title);
  if (!wanted.length) return [];
  const q = [`title:(${wanted.map((w) => `"${w}"`).join(' AND ')})`, 'mediatype:movies',
    `(licenseurl:(*publicdomain* OR *creativecommons*) OR year:[1880 TO ${PUBLIC_UNTIL}])`,
    language ? `language:(${LANGS[language]})` : null].filter(Boolean).join(' AND ');
  const fields = ['identifier', 'title', 'year', 'licenseurl', 'collection'].map((f) => `&fl[]=${f}`).join('');
  const data = await getJSON(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}${fields}&sort[]=downloads+desc&rows=20&output=json`);
  return (data.response?.docs || []).filter(isPublic).slice(0, 5);
}

/** Los videos MP4 de una ficha, uno por obra o episodio, en orden. */
export async function videoFiles(getJSON, id) {
  const data = await getJSON(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  const best = new Map();
  for (const f of data.files || []) {
    if (!/\.mp4$/i.test(f.name) || f.private || !(Number(f.size) > 0) || Number(f.size) > MAX_FILE_BYTES) continue;
    // "ep1.mp4", "ep1_512kb.mp4" y "ep1.ia.mp4" son el mismo video
    const key = f.name.replace(/(_512kb|\.ia)?\.mp4$/i, '');
    if (!best.has(key) || Number(f.size) > best.get(key).size) {
      best.set(key, { name: f.name.split('/').pop(), size: Number(f.size), url: `https://archive.org/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}` });
    }
  }
  return [...best.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, f]) => f);
}
