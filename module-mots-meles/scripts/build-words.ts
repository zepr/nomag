/**
 * Script reproductible d'enrichissement de la banque lexicale thématique
 * pour @nomag/mots-meles à partir de Kaikki.org (`frwiktionary` :
 * https://kaikki.org/frwiktionary/raw-wiktextract-data.jsonl.gz) et Lexique 3/4.
 * (Ne pas utiliser https://kaikki.org/dictionary/French/ : issu du Wiktionnaire anglophone.)
 *
 * Licence des données générées : CC BY-SA 4.0 (voir ../data/SOURCES.md et ../../NOTICE).
 *
 * Usage :
 *   npm run dict:build -w @nomag/mots-meles -- \
 *     --kaikki /chemin/vers/raw-wiktextract-data.jsonl \
 *     [--lexique /chemin/vers/Lexique4.15.txt] \
 *     [--max-per-theme 120] \
 *     [--min-freq 1.5] \
 *     [--no-keep-existing]
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

interface WordBankEntry {
  w: string; // Mot normalisé A-Z (4 à 10 lettres)
  display: string; // Forme affichée en majuscules avec accents français
  theme: string; // Thème affiché au joueur
}

interface KaikkiCategory {
  name?: string;
}

interface KaikkiSense {
  glosses?: string[];
  topics?: string[];
  categories?: Array<string | KaikkiCategory>;
}

interface KaikkiEntry {
  word?: string;
  lang_code?: string;
  pos?: string;
  categories?: Array<string | KaikkiCategory>;
  senses?: KaikkiSense[];
}

// Association mots-clés Kaikki/Wiktionnaire (normalisés sans accents, minuscules) -> thème NoMag
const THEME_KEYWORDS: Record<string, readonly string[]> = {
  Animaux: [
    'animaux', 'animals', 'zoologie', 'zoology', 'ornithologie', 'ornithology',
    'entomologie', 'entomology', 'mammifere', 'mammals', 'mammalogy', 'oiseau', 'birds',
    'poisson', 'fish', 'ichtyologie', 'ichthyology', 'reptile', 'amphibien', 'herpetology',
    'insecte', 'insects', 'crustace', 'arachnide', 'felin', 'canide', 'cetace', 'mollusque',
  ],
  Architecture: [
    'architecture', 'batiment', 'buildings', 'construction', 'urbanisme', 'maconnerie',
    'charpente', 'fortification', 'monument',
  ],
  Arts: [
    'arts', 'art', 'peinture', 'painting', 'sculpture', 'gravure', 'dessin', 'drawing',
    'photographie', 'photography', 'beaux-arts', 'fine-arts', 'ceramique', 'poterie', 'calligraphie',
  ],
  Cinéma: [
    'cinema', 'film', 'audiovisuel', 'television', 'realisation', 'tournage', 'acteur',
  ],
  Cuisine: [
    'cuisine', 'cooking', 'gastronomie', 'gastronomy', 'alimentation', 'food', 'boisson',
    'patisserie', 'pastry', 'fromage', 'boissons', 'beverages', 'culinaire', 'charcuterie',
    'confiserie', 'boulangerie', 'oenologie', 'vin',
  ],
  Espace: [
    'astronomie', 'astronomy', 'espace', 'space', 'astrophysique', 'astrophysics',
    'cosmologie', 'cosmology', 'astronautique', 'planetologie', 'planete', 'constellation',
    'galaxie', 'etoile', 'aerospatial',
  ],
  Histoire: [
    'histoire', 'history', 'antiquite', 'antiquity', 'moyen age', 'medieval', 'archeologie',
    'archaeology', 'heraldique', 'heraldry', 'dynastie', 'monarchie', 'empire', 'chevalerie',
    'mythologie', 'mythology', 'prehistoire',
  ],
  Jardin: [
    'jardinage', 'gardening', 'horticulture', 'botanique', 'botany', 'fleur', 'flowers',
    'plante', 'plantes', 'plants', 'flore', 'potager', 'agriculture', 'arboriculture',
    'floriculture', 'sylvi', 'plantes a fleurs',
  ],
  Littérature: [
    'litterature', 'literature', 'poesie', 'poetry', 'edition', 'publishing', 'imprimerie',
    'printing', 'rhetorique', 'rhetoric', 'narratologie', 'roman', 'ecriture', 'livre', 'books',
    'bibliotheque', 'journalisme',
  ],
  Maison: [
    'ameublement', 'furniture', 'mobilier', 'maison', 'home', 'housing', 'vaisselle',
    'menage', 'domestique', 'habitation', 'electromenager', 'literie', 'decoration',
  ],
  Mer: [
    'marine', 'maritime', 'nautisme', 'nautical', 'navigation', 'sailing', 'voile',
    'oceanographie', 'oceanography', 'mer', 'sea', 'peche', 'fishing', 'bateau', 'ships',
  ],
  Montagne: [
    'montagne', 'mountains', 'alpinisme', 'mountaineering', 'ski', 'escalade', 'climbing',
    'glaciologie', 'glacier', 'speleologie', 'relief',
  ],
  Musique: [
    'musique', 'music', 'instrument de musique', 'instruments de musique', 'musical instruments',
    'solfege', 'opera', 'chant', 'singing', 'lutherie', 'jazz', 'classique',
  ],
  Métiers: [
    'metiers', 'metier', 'professions', 'occupations', 'artisanat', 'crafts', 'commerce',
    'droit', 'law', 'medecine', 'medicine', 'chirurgie', 'industrie', 'bricolage', 'menuiserie',
  ],
  Nature: [
    'nature', 'ecologie', 'ecology', 'meteorologie', 'meteorology', 'climatologie', 'climat',
    'foret', 'forestry', 'environnement', 'geographie', 'geography', 'hydrologie', 'arbre',
    'trees', 'paysage', 'riviere', 'volcan', 'mineralogie', 'mineralogy',
  ],
  Sciences: [
    'sciences', 'science', 'physique', 'physics', 'chimie', 'chemistry', 'biologie', 'biology',
    'mathematiques', 'mathematics', 'geologie', 'geology', 'informatique', 'computing',
    'electronique', 'electronics', 'optique', 'optics', 'genetique',
    'electricite', 'mecanique', 'mechanics', 'thermodynamique',
  ],
  Sports: [
    'sport', 'sports', 'athletisme', 'athletics', 'football', 'tennis', 'rugby', 'natation',
    'swimming', 'cyclisme', 'cycling', 'escrime', 'fencing', 'judo', 'boxe', 'boxing',
    'gymnastique', 'jeux olympiques', 'basket', 'volley', 'golf', 'aviron', 'canoe',
  ],
  Voyages: [
    'voyage', 'voyages', 'travel', 'tourisme', 'tourism', 'transport', 'aviation',
    'ferroviaire', 'chemin de fer', 'rail', 'automobile', 'geographie', 'aeronautique',
    'cartographie', 'hotel',
  ],
};

function stripAccentsLower(str: string): string {
  return str
    .trim()
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizeGridWord(raw: string): string | null {
  const expanded = raw
    .trim()
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (!/^[A-Z]{4,10}$/.test(expanded)) return null;
  return expanded;
}

function formatDisplayWord(raw: string): string {
  return raw.trim().toUpperCase();
}

function extractCategories(entry: KaikkiEntry): string[] {
  const out: string[] = [];
  const pushCat = (item: string | KaikkiCategory) => {
    const raw = typeof item === 'string' ? item : item?.name;
    if (raw) out.push(stripAccentsLower(raw.replace(/^fr:/i, '')));
  };
  for (const c of entry.categories ?? []) pushCat(c);
  for (const sense of entry.senses ?? []) {
    for (const t of sense.topics ?? []) out.push(stripAccentsLower(t));
    for (const c of sense.categories ?? []) pushCat(c);
  }
  return out;
}

function matchTheme(entry: KaikkiEntry): string | null {
  const labels = extractCategories(entry);
  if (labels.length === 0) return null;

  for (const [theme, keywords] of Object.entries(THEME_KEYWORDS)) {
    for (const label of labels) {
      for (const kw of keywords) {
        if (label === kw || label.includes(kw)) {
          return theme;
        }
      }
    }
  }
  return null;
}

interface LexiqueLoadResult {
  map: Map<string, number>;
  sourceLabel: string;
}

async function loadLexiqueFrequencies(lexiquePath: string): Promise<LexiqueLoadResult> {
  const map = new Map<string, number>();
  const rl = readline.createInterface({
    input: fs.createReadStream(lexiquePath, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });

  let headerParsed = false;
  let orthoIdx = -1;
  let freqIdx = -1;
  let sourceLabel = 'Lexique (http://www.lexique.org/)';

  const findColumn = (cols: string[], candidates: readonly string[]): number => {
    for (const name of candidates) {
      const idx = cols.indexOf(name);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  for await (const line of rl) {
    if (!line.trim()) continue;
    const cols = line.split('\t');
    if (!headerParsed) {
      headerParsed = true;
      const cleanHeaders = cols.map((h) => h.replace(/^\uFEFF/, '').trim());
      orthoIdx = findColumn(cleanHeaders, ['1_Mot', 'ortho']);
      freqIdx = findColumn(cleanHeaders, ['11_FreqOrtho', 'freqlivres', 'freqfilms2', '10_FreqMot']);
      if (orthoIdx < 0 || freqIdx < 0) {
        throw new Error(
          `En-tête Lexique non reconnu dans "${lexiquePath}". Colonnes attendues : mot (1_Mot ou ortho) et fréquence (11_FreqOrtho ou freqlivres).`
        );
      }
      const isLexique4 = cleanHeaders[orthoIdx] === '1_Mot' || cleanHeaders[freqIdx] === '11_FreqOrtho';
      sourceLabel = isLexique4
        ? 'Lexique 4 (http://www.lexique.org/)'
        : 'Lexique 3 (http://www.lexique.org/)';
      console.log(
        `Lexique détecté : ${isLexique4 ? 'v4' : 'v3'} (mot="${cleanHeaders[orthoIdx]}", freq="${cleanHeaders[freqIdx]}")`
      );
      continue;
    }

    const norm = normalizeGridWord(cols[orthoIdx] ?? '');
    const freq = Number.parseFloat(cols[freqIdx] ?? '0');
    if (norm && Number.isFinite(freq)) {
      const prev = map.get(norm) ?? 0;
      if (freq > prev) map.set(norm, freq);
    }
  }

  return { map, sourceLabel };
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : undefined;
  };

  const kaikkiPath = getArg('--kaikki');
  const lexiquePath = getArg('--lexique');
  const maxPerTheme = Math.max(10, Number(getArg('--max-per-theme') ?? '120'));
  const minFreq = Number(getArg('--min-freq') ?? '1.5');
  const keepExisting = !args.includes('--no-keep-existing');

  if (!kaikkiPath || !fs.existsSync(kaikkiPath)) {
    console.error('Erreur : veuillez fournir --kaikki <chemin-vers-raw-wiktextract-data.jsonl>');
    process.exit(1);
  }
  if (lexiquePath && !fs.existsSync(lexiquePath)) {
    console.error(`Erreur : fichier Lexique introuvable : "${lexiquePath}"`);
    process.exit(1);
  }

  const lexiqueResult = lexiquePath
    ? await loadLexiqueFrequencies(lexiquePath)
    : { map: new Map<string, number>(), sourceLabel: 'Lexique (http://www.lexique.org/)' };
  const freqs = lexiqueResult.map;
  if (freqs.size > 0) {
    console.log(`Fréquences chargées : ${freqs.size} mots uniques`);
  } else {
    console.warn(
      'Avertissement : aucun fichier --lexique fourni ; le tri par fréquence est désactivé (ordre alphabétique).'
    );
  }

  const outPath = path.resolve(import.meta.dirname, '../data/words.json');
  const usedWords = new Set<string>();
  const finalByTheme = new Map<string, WordBankEntry[]>();
  for (const theme of Object.keys(THEME_KEYWORDS)) {
    finalByTheme.set(theme, []);
  }

  if (keepExisting && fs.existsSync(outPath)) {
    const existing = JSON.parse(fs.readFileSync(outPath, 'utf-8')) as { entries?: WordBankEntry[] };
    for (const e of existing.entries ?? []) {
      const norm = normalizeGridWord(e.w);
      if (!norm || usedWords.has(norm)) continue;
      if (!finalByTheme.has(e.theme)) finalByTheme.set(e.theme, []);
      finalByTheme.get(e.theme)!.push({
        w: norm,
        display: formatDisplayWord(e.display || e.w),
        theme: e.theme,
      });
      usedWords.add(norm);
    }
    console.log(`Entrées existantes conservées : ${usedWords.size}`);
  }

  const candidatesByTheme = new Map<string, Map<string, { entry: WordBankEntry; freq: number }>>();
  for (const theme of Object.keys(THEME_KEYWORDS)) {
    candidatesByTheme.set(theme, new Map());
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(kaikkiPath, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;
    let obj: KaikkiEntry;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.lang_code && obj.lang_code !== 'fr') continue;
    // Privilégier les noms communs pour des grilles thématiques propres et naturelles
    if (obj.pos !== 'noun') continue;
    if (!obj.word || obj.word.includes(' ') || obj.word.includes('-') || obj.word.includes("'")) {
      continue;
    }
    // Exclure les noms propres / sigles (tout en majuscules ou initiale majuscule forcée)
    if (obj.word !== obj.word.toLowerCase()) continue;

    const norm = normalizeGridWord(obj.word);
    if (!norm || usedWords.has(norm)) continue;

    const freq = freqs.get(norm) ?? 0;
    if (freqs.size > 0 && freq < minFreq) continue;

    const theme = matchTheme(obj);
    if (!theme) continue;

    const bucket = candidatesByTheme.get(theme)!;
    const prev = bucket.get(norm);
    if (!prev || freq > prev.freq) {
      bucket.set(norm, {
        entry: {
          w: norm,
          display: formatDisplayWord(obj.word),
          theme,
        },
        freq,
      });
    }
  }

  // Compléter chaque thème avec les candidats les plus fréquents (sans doublon inter-thèmes)
  for (const [theme, list] of finalByTheme.entries()) {
    const remaining = Math.max(0, maxPerTheme - list.length);
    if (remaining === 0) continue;

    const ranked = [...(candidatesByTheme.get(theme)?.values() ?? [])].sort(
      (a, b) => b.freq - a.freq || a.entry.w.localeCompare(b.entry.w)
    );

    for (const item of ranked) {
      if (list.length >= maxPerTheme) break;
      if (usedWords.has(item.entry.w)) continue;
      list.push(item.entry);
      usedWords.add(item.entry.w);
    }
  }

  const entries: WordBankEntry[] = [];
  console.log('Répartition finale par thème :');
  for (const [theme, list] of finalByTheme.entries()) {
    console.log(`  - ${theme} : ${list.length}`);
    entries.push(...list);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        license: 'CC-BY-SA-4.0',
        sources: [
          'Wiktionnaire francophone (https://fr.wiktionary.org/) via Kaikki.org',
          ...(freqs.size > 0 ? [lexiqueResult.sourceLabel] : []),
        ],
        count: entries.length,
        entries,
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );

  console.log(`Banque écrite : ${entries.length} entrées dans ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
