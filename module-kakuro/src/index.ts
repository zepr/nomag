import type { GameModule } from '@nomag/lib';
import {
  createInitialKakuroPlayState,
  generateKakuro,
  isKakuroSolved,
  type KakuroInstance,
  type KakuroPlayState,
} from './engine/kakuroEngine';
import { renderKakuroPuzzlePdf, renderKakuroSolutionPdf } from './pdf/kakuroPdf';
import { KakuroView } from './ui/KakuroView';

const KAKURO_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="12" y="12" width="20" height="20" fill="var(--nm-theme-ink, #000000)" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="1.4"/>
  <line x1="12" y1="12" x2="32" y2="32" stroke="var(--nm-theme-neutral, #DDDDDD)" stroke-width="1.2"/>
  <text x="26" y="20.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="8" fill="var(--nm-theme-surface, #FFFFFF)">9</text>
  <text x="18" y="29" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="8" fill="var(--nm-theme-surface, #FFFFFF)">7</text>
  <rect x="32" y="12" width="20" height="20" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="12" y="32" width="20" height="20" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="32" y="32" width="20" height="20" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <text x="42" y="26.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="13" fill="var(--nm-theme-primary, #FF0066)">6</text>
  <text x="22" y="46.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="13" fill="var(--nm-theme-ink, #000000)">4</text>
  <text x="42" y="46.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="13" fill="var(--nm-theme-primary, #FF0066)">3</text>
</svg>`;

export const kakuroModule: GameModule<KakuroInstance, KakuroPlayState> = {
  id: 'kakuro',
  name: 'Kakuro',
  shortDescription: 'Mots croisés chiffrés : remplissez les blocs de 1 à 9 pour atteindre chaque somme sans doublon.',
  logoSvg: KAKURO_LOGO_SVG,
  info: {
    summary:
      'Le Kakuro (ou Kakkuro) combine la logique du Sudoku et la structure des mots croisés : chaque bloc de cases blanches doit totaliser la somme indiquée dans sa case d’indice, sans jamais répéter le même chiffre.',
    rules: [
      'Remplissez chaque case blanche avec un chiffre de 1 à 9.',
      'Le chiffre dans le triangle haut-droit d’une case noire indique la somme du bloc horizontal situé immédiatement à sa droite.',
      'Le chiffre dans le triangle bas-gauche indique la somme du bloc vertical situé immédiatement en dessous.',
      'Un même chiffre ne peut jamais apparaître deux fois dans un même bloc horizontal ou vertical.',
      'Chaque grille générée possède une solution mathématiquement unique.',
    ],
    controls: [
      'Cliquez sur une case blanche ou déplacez-vous au clavier avec les flèches (les cases noires sont sautées).',
      'Saisissez un chiffre (1 à 9) au clavier ou via la grille numérique 3×3 à droite (souris / tactile).',
      'Appuyez sur Espace pour basculer entre le mode Normal et le mode Candidat (Shift pour une bascule temporaire).',
      'Backspace / Suppr efface la case sélectionnée ; Ctrl+Z annule le dernier coup.',
    ],
    difficultyNotes: {
      1: 'Grille 6×6 accessible avec blocs courts (2 à 4 cases).',
      2: 'Grille 8×8 intermédiaire combinant plusieurs décompositions croisées.',
      3: 'Grande grille 10×10 dense à déductions arithmétiques poussées.',
      4: 'Grille géante 13×13 (~96 cases blanches), blocs longs jusqu’à 8 cases et sommes médianes combinatoires.',
    },
  },
  generate: generateKakuro,
  createInitialPlayState: createInitialKakuroPlayState,
  isSolved: isKakuroSolved,
  renderPuzzlePdf: renderKakuroPuzzlePdf,
  renderSolutionPdf: renderKakuroSolutionPdf,
  GameView: KakuroView,
};

export * from './engine/kakuroEngine';
export { renderKakuroPuzzlePdf, renderKakuroSolutionPdf } from './pdf/kakuroPdf';
export { KakuroView } from './ui/KakuroView';
export default kakuroModule;
