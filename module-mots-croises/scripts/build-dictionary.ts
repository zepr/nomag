/**
 * Script reproductible d'ingestion de dictionnaire français pour @nomag/mots-croises.
 *
 * Sources supportées (Option A - CC BY-SA 4.0) :
 * - Wiktionnaire francophone extrait par Kaikki.org (JSONL) : https://kaikki.org/dictionary/French/
 * - Lexique 3 (TSV de fréquences) : http://www.lexique.org/
 *
 * Usage :
 *   npm run dict:build -w @nomag/mots-croises -- --kaikki ./kaikki-fr.jsonl [--lexique ./Lexique383.tsv] [--max 18000]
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

async function loadLexiqueFrequencies(lexiquePath: string): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const rl = readline.createInterface({
    input: fs.createReadStream(lexiquePath, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });
  let headerParsed = false;
  let orthoIdx = 0;
  let freqIdx = 6;

  for await (const line of rl) {
    const cols = line.split('\t');
    if (!headerParsed) {
      headerParsed = true;
      const o = cols.indexOf('ortho');
      const f = cols.indexOf('freqlivres');
      if (o >= 0) orthoIdx = o;
      if (f >= 0) freqIdx = f;
      continue;
    }
    const word = normalizeWord(cols[orthoIdx] ?? '');
    const freq = Number.parseFloat(cols[freqIdx] ?? '0');
    if (word && Number.isFinite(freq)) {
      const prev = map.get(word) ?? 0;
      if (freq > prev) map.set(word, freq);
    }
  }
  return map;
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
    console.error('Erreur : veuillez fournir --kaikki <chemin-vers-kaikki-fr.jsonl>');
    process.exit(1);
  }

  const freqs = lexiquePath && fs.existsSync(lexiquePath)
    ? await loadLexiqueFrequencies(lexiquePath)
    : new Map<string, number>();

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

  const outPath = path.resolve(import.meta.dirname, '../data/dictionary.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        license: 'CC-BY-SA-4.0',
        sources: [
          'Wiktionnaire francophone (https://fr.wiktionary.org/) via Kaikki.org',
          'Lexique 3 (http://www.lexique.org/)',
        ],
        entries: sorted,
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(`Dictionnaire écrit : ${sorted.length} entrées dans ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
