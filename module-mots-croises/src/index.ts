import type { GameModule } from '@nomag/lib';
import {
  createInitialCrosswordPlayState,
  generateCrossword,
  getCrosswordDictionaryStats,
  isCrosswordSolved,
  type CrosswordInstance,
  type CrosswordPlayState,
} from './engine/crosswordEngine';
import { renderCrosswordPuzzlePdf, renderCrosswordSolutionPdf } from './pdf/crosswordPdf';
import { CrosswordView } from './ui/CrosswordView';

/**
 * Référentiels lexicaux (Option A - séparation code Apache 2.0 / données CC BY-SA 4.0) :
 * - Wiktionnaire francophone (https://fr.wiktionary.org/) extrait via Kaikki.org / Wiktextract (Tatu Ylönen)
 * - Fréquences d'usage inspirées de Lexique 3 (Boris New & Christophe Pallier, http://www.lexique.org/)
 * Voir `module-mots-croises/data/SOURCES.md` et `NOTICE`.
 */
const dictStats = getCrosswordDictionaryStats();

const CROSSWORD_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="12" y="12" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="25.3" y="12" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="38.6" y="12" width="13.3" height="13.3" fill="var(--nm-theme-ink, #000000)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="12" y="25.3" width="13.3" height="13.3" fill="var(--nm-theme-ink, #000000)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="25.3" y="25.3" width="13.3" height="13.3" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="38.6" y="25.3" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="12" y="38.6" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="25.3" y="38.6" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="38.6" y="38.6" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <text x="18.6" y="22.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-ink, #000000)">M</text>
  <text x="32" y="22.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-ink, #000000)">O</text>
  <text x="32" y="35.8" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-primary, #FF0066)">T</text>
  <text x="32" y="49" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-ink, #000000)">S</text>
</svg>`;

export const crosswordModule: GameModule<CrosswordInstance, CrosswordPlayState> = {
  id: 'mots-croises',
  name: 'Mots-croisés',
  shortDescription:
    'Grilles de mots-croisés en français à numérotation traditionnelle (I..XV / 1..15) avec clavier virtuel.',
  logoSvg: CROSSWORD_LOGO_SVG,
  info: {
    summary:
      'Remplissez chaque case blanche avec une lettre majuscule sans accent afin de retrouver tous les mots français correspondant aux définitions horizontales et verticales.',
    rules: [
      'Les lignes horizontales sont repérées en chiffres romains (I, II, III...) et les colonnes verticales en chiffres arabes (1, 2, 3...).',
      'Les définitions horizontales et verticales sont listées séparément sous la grille, séparées par un tiret « – » lorsqu’une même ligne ou colonne comporte plusieurs mots.',
      'Les carrés noirs séparent les mots et ne sont pas interactifs.',
      'Les lettres accentuées (é, è, ç, à...) sont automatiquement normalisées en majuscules simples (E, C, A...).',
    ],
    controls: [
      'Cliquez sur une case ou déplacez-vous avec les flèches du clavier (les cases noires sont sautées automatiquement).',
      'Cliquez directement sur une définition pour sélectionner toutes les cases du mot et le saisir d’un seul trait.',
      'Appuyez sur Espace ou Tab (ou re-cliquez la case active) pour basculer entre Horizontal et Vertical.',
      'Activez le clavier virtuel AZERTY pour jouer confortablement à la souris ou sur écran tactile.',
    ],
    difficultyNotes: {
      1: 'Grille dense 7×7 composée exclusivement de vocabulaire français courant.',
      2: 'Grille dense 9×9 mêlant vocabulaire courant et intermédiaire.',
      3: 'Grande grille dense 11×11 faisant appel à l’ensemble du lexique, y compris des termes soutenus.',
      4: 'Grille géante 15×15 (I..XV / 1..15) à forte densité de croisements et priorité au vocabulaire soutenu.',
    },
    credits: [
      {
        title: `Base lexicale (${dictStats.total} entrées — Licence ${dictStats.license})`,
        body: `Sources : ${dictStats.sources.join(' ; ')}. Les données lexicales sont séparées du code Apache 2.0 et soumises à la licence CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).`,
      },
    ],
  },
  generate: generateCrossword,
  createInitialPlayState: createInitialCrosswordPlayState,
  isSolved: isCrosswordSolved,
  renderPuzzlePdf: renderCrosswordPuzzlePdf,
  renderSolutionPdf: renderCrosswordSolutionPdf,
  GameView: CrosswordView,
};

export * from './engine/crosswordEngine';
export { renderCrosswordPuzzlePdf, renderCrosswordSolutionPdf } from './pdf/crosswordPdf';
export { CrosswordView } from './ui/CrosswordView';
export default crosswordModule;
