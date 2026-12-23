import type { GameModule } from '@nomag/lib';
import {
  createInitialMotsMelesPlayState,
  generateMotsMeles,
  isMotsMelesSolved,
  type MotsMelesInstance,
  type MotsMelesPlayState,
} from './engine/motsMelesEngine';
import { renderMotsMelesPuzzlePdf, renderMotsMelesSolutionPdf } from './pdf/motsMelesPdf';
import { MotsMelesView } from './ui/MotsMelesView';

const MOTS_MELES_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="11" y="11" width="42" height="42" rx="5" fill="var(--nm-theme-surface, #FFFFFF)"/>
  <line x1="19" y1="20" x2="45" y2="46" stroke="var(--nm-theme-neutral, #DDDDDD)" stroke-width="9.5" stroke-linecap="round"/>
  <line x1="19" y1="20" x2="45" y2="20" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="10" stroke-linecap="round"/>
  <text x="19" y="23.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-surface, #FFFFFF)">M</text>
  <text x="32" y="23.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-surface, #FFFFFF)">O</text>
  <text x="45" y="23.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-surface, #FFFFFF)">T</text>
  <text x="19" y="36.5" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="9.5" fill="var(--nm-theme-ink, #000000)">E</text>
  <text x="32" y="36.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-ink, #000000)">A</text>
  <text x="45" y="36.5" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="9.5" fill="var(--nm-theme-ink, #000000)">R</text>
  <text x="19" y="49.5" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="9.5" fill="var(--nm-theme-ink, #000000)">S</text>
  <text x="32" y="49.5" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="9.5" fill="var(--nm-theme-ink, #000000)">L</text>
  <text x="45" y="49.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-ink, #000000)">G</text>
</svg>`;

export const motsMelesModule: GameModule<MotsMelesInstance, MotsMelesPlayState> = {
  id: 'mots-meles',
  name: 'Mots mêlés',
  shortDescription:
    'Retrouvez tous les mots cachés horizontalement, verticalement ou en diagonale dans la grille de lettres.',
  logoSvg: MOTS_MELES_LOGO_SVG,
  info: {
    summary:
      'Les Mots mêlés (ou mots cachés) consistent à repérer dans une grille de lettres tous les mots d’une liste donnée. Les mots peuvent se croiser et être écrits dans plusieurs directions selon le niveau de difficulté.',
    rules: [
      'Chaque mot de la liste est caché en ligne droite dans la grille (horizontale, verticale ou diagonale, parfois à l’envers).',
      'Deux mots peuvent partager une ou plusieurs lettres à leur croisement.',
      'Les accents ne figurent pas dans la grille (ex. ÉTOILE s’écrit ETOILE), mais apparaissent dans la liste.',
      'Une fois identifié, chaque mot est entouré dans la grille et barré dans la liste.',
    ],
    controls: [
      'Au clavier : déplacez-vous dans la grille avec les flèches, puis appuyez sur Espace pour fixer la première lettre (la ligne horizontale est mise en valeur par défaut).',
      'Choisissez ensuite la direction avec les flèches (ex. flèche bas + flèche droite pour la diagonale descendante à droite), validez avec Espace ou annulez avec Échap.',
      'À la souris ou au tactile : cliquez sur la première lettre, maintenez le bouton enfoncé en glissant vers la direction voulue, puis relâchez pour valider.',
    ],
    difficultyNotes: {
      1: 'Grille 10×10 thématique avec 8 mots placés dans le sens de lecture (droite, bas et diagonales vers la droite).',
      2: 'Grille 12×12 avec 12 mots répartis sur 6 directions (incluant retours horizontaux et verticaux).',
      3: 'Grande grille 15×15 avec 16 mots dans les 8 directions et lettres leurres.',
      4: 'Grille diabolique 18×18 dense avec 24 mots dans les 8 directions et nombreuses amorces trompeuses.',
    },
  },
  generate: generateMotsMeles,
  createInitialPlayState: createInitialMotsMelesPlayState,
  isSolved: isMotsMelesSolved,
  renderPuzzlePdf: renderMotsMelesPuzzlePdf,
  renderSolutionPdf: renderMotsMelesSolutionPdf,
  GameView: MotsMelesView,
};

export * from './engine/motsMelesEngine';
export { renderMotsMelesPuzzlePdf, renderMotsMelesSolutionPdf } from './pdf/motsMelesPdf';
export { MotsMelesView } from './ui/MotsMelesView';
export default motsMelesModule;
