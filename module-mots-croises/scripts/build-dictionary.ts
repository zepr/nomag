/**
 * Script reproductible d'ingestion de dictionnaire français pour @nomag/mots-croises.
 *
 * Sources supportées (Option A - CC BY-SA 4.0) :
 * - Wiktionnaire francophone extrait par Kaikki.org (`frwiktionary`, JSONL) :
 *   https://kaikki.org/frwiktionary/raw-wiktextract-data.jsonl.gz (à décompresser avec gunzip)
 *   (Ne pas utiliser https://kaikki.org/dictionary/French/ : définitions en anglais.)
 * - Lexique 3 (TSV : colonnes ortho / freqlivres) ou Lexique 4.x (TSV : colonnes 1_Mot / 11_FreqOrtho) : http://www.lexique.org/
 *
 * Usage :
 *   npm run dict:build -w @nomag/mots-croises -- --kaikki ./raw-wiktextract-data.jsonl [--lexique ./Lexique4.15.txt] [--max 18000]
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export interface LexiconEntry {
  w: string; // Mot normalisé A-Z
  d: string; // Définition concise
  t: 1 | 2 | 3; // Palier de difficulté (1 = courant, 2 = intermédiaire, 3 = soutenu/rare)
}

function normalizeWord(raw: string): string | null {
  const expanded = raw
    .trim()
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (!/^[A-Z]{2,11}$/.test(expanded)) return null;
  return expanded;
}

function cleanDefinition(gloss: string, normalizedWord: string): string | null {
  let clean = gloss
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ;:]+$/, '');
  if (clean.length < 6 || clean.length > 85) return null;

  // Exclure les définitions qui contiennent le mot solution lui-même
  const normGloss = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (normalizedWord.length >= 4 && normGloss.includes(normalizedWord)) return null;

  // Exclure les renvois purement flexionnels ("Pluriel de...", "Féminin de...")
  if (/^(Pluriel|Féminin|Masculin|Participe|Forme|Variante|Première|Deuxième|Troisième)\b/i.test(clean)) {
    return null;
  }

  clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  return clean;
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
    const word = normalizeWord(cols[orthoIdx] ?? '');
    const freq = Number.parseFloat(cols[freqIdx] ?? '0');
    if (word && Number.isFinite(freq)) {
      const prev = map.get(word) ?? 0;
      if (freq > prev) map.set(word, freq);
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
  const maxEntries = Number(getArg('--max') ?? '18000');

  if (!kaikkiPath || !fs.existsSync(kaikkiPath)) {
    console.error('Erreur : veuillez fournir --kaikki <chemin-vers-raw-wiktextract-data.jsonl>');
    process.exit(1);
  }

  const lexiqueResult =
    lexiquePath && fs.existsSync(lexiquePath)
      ? await loadLexiqueFrequencies(lexiquePath)
      : { map: new Map<string, number>(), sourceLabel: 'Lexique (http://www.lexique.org/)' };
  const freqs = lexiqueResult.map;
  if (lexiquePath && !fs.existsSync(lexiquePath)) {
    console.error(`Erreur : fichier Lexique introuvable : "${lexiquePath}"`);
    process.exit(1);
  }
  if (freqs.size > 0) {
    console.log(`Fréquences chargées : ${freqs.size} mots uniques`);
  }

  const bestByWord = new Map<string, { entry: LexiconEntry; freq: number }>();

  const rl = readline.createInterface({
    input: fs.createReadStream(kaikkiPath, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;
    let obj: { word?: string; lang_code?: string; pos?: string; senses?: { glosses?: string[] }[] };
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.lang_code && obj.lang_code !== 'fr') continue;
    if (!obj.word || !obj.senses) continue;
    // Exclure noms propres bruts si désiré ou garder les catégories classiques
    if (obj.pos === 'character' || obj.pos === 'symbol' || obj.pos === 'punct') continue;

    const norm = normalizeWord(obj.word);
    if (!norm) continue;

    for (const sense of obj.senses) {
      const gloss = sense.glosses?.[0];
      if (!gloss) continue;
      const cleaned = cleanDefinition(gloss, norm);
      if (!cleaned) continue;

      const freq = freqs.get(norm) ?? 0;
      const tier: 1 | 2 | 3 = freq >= 15 ? 1 : freq >= 1.5 ? 2 : 3;
      const existing = bestByWord.get(norm);
      if (!existing || cleaned.length < existing.entry.d.length) {
        bestByWord.set(norm, { entry: { w: norm, d: cleaned, t: tier }, freq });
      }
      break;
    }
  }

  const sorted = [...bestByWord.values()]
    .sort((a, b) => b.freq - a.freq || a.entry.w.localeCompare(b.entry.w))
    .slice(0, maxEntries)
    .map((x) => x.entry);

  const tierCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const entry of sorted) {
    tierCounts[entry.t]++;
  }

  const outPath = path.resolve(import.meta.dirname, '../data/dictionary.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        license: 'CC-BY-SA-4.0',
        sources: [
          'Wiktionnaire francophone (https://fr.wiktionary.org/) via Kaikki.org',
          ...(freqs.size > 0 ? [lexiqueResult.sourceLabel] : []),
        ],
        entries: sorted,
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(
    `Dictionnaire écrit : ${sorted.length} entrées (palier 1=${tierCounts[1]}, 2=${tierCounts[2]}, 3=${tierCounts[3]}) dans ${outPath}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
