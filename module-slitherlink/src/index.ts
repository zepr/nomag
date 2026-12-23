import type { GameModule } from '@nomag/lib';
import {
  createInitialSlitherlinkPlayState,
  generateSlitherlink,
  isSlitherlinkSolved,
  type SlitherlinkInstance,
  type SlitherlinkPlayState,
} from './engine/slitherlinkEngine';
import { renderSlitherlinkPuzzlePdf, renderSlitherlinkSolutionPdf } from './pdf/slitherlinkPdf';
import { SlitherlinkView } from './ui/SlitherlinkView';

const SLITHERLINK_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="12" y="12" width="40" height="40" rx="4" fill="var(--nm-theme-surface, #FFFFFF)"/>
  <path d="M18 18 H46 V46 H18 Z M32 18 V46 M18 32 H46" stroke="var(--nm-theme-neutral, #DDDDDD)" stroke-width="1.5"/>
  <path d="M18 18 H32 V32 H46 V46 H18 Z" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="18" cy="18" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="32" cy="18" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="46" cy="18" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="18" cy="32" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="32" cy="32" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="46" cy="32" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="18" cy="46" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="32" cy="46" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <circle cx="46" cy="46" r="2.4" fill="var(--nm-theme-ink, #000000)"/>
  <text x="25" y="28.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-ink, #000000)">3</text>
  <text x="39" y="42.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10.5" fill="var(--nm-theme-ink, #000000)">2</text>
</svg>`;

export const slitherlinkModule: GameModule<SlitherlinkInstance, SlitherlinkPlayState> = {
  id: 'slitherlink',
  name: 'Slitherlink',
  shortDescription:
    'Tracez une boucle fermée unique autour des chiffres (0 à 3) sans jamais la croiser ni la ramifier.',
  logoSvg: SLITHERLINK_LOGO_SVG,
  info: {
    summary:
      'Le Slitherlink (ou « Fences ») est un jeu de logique japonais consistant à relier des points voisins par des barrières horizontales ou verticales afin de former une unique boucle continue.',
    rules: [
      'Chaque chiffre (0, 1, 2 ou 3) indique le nombre exact de barrières entourant cette case.',
      'Les cases vides peuvent être entourées de n’importe quel nombre de barrières (0 à 3).',
      'Toutes les barrières tracées doivent former une seule boucle fermée continue, sans croisement ni embranchement.',
      'Chaque grille générée possède une solution mathématiquement unique.',
    ],
    controls: [
      'Au clavier : déplacez la sélection sur la grille avec les flèches directionnelles.',
      'Maintenez la barre d’Espace enfoncée et appuyez sur une flèche (haut, bas, gauche, droite) pour ajouter ou retirer la barrière correspondante de la cellule sélectionnée.',
      'À la souris ou au tactile : cliquez directement sur une barrière pour l’ajouter ou la retirer (clic droit pour marquer une croix ×).',
      'Ctrl+Z annule le dernier coup.',
    ],
    difficultyNotes: {
      1: 'Grille 5×5 accessible avec indices généreux (notamment 0 et 3).',
      2: 'Grille 7×7 équilibrée combinant motifs classiques et déductions en chaîne.',
      3: 'Grande grille 10×10 dense à indices clairsemés et contrôle de boucle globale.',
      4: 'Grille diabolique 12×12 minimale exigeant raisonnement global et anti-sous-boucles poussé.',
    },
  },
  generate: generateSlitherlink,
  createInitialPlayState: createInitialSlitherlinkPlayState,
  isSolved: isSlitherlinkSolved,
  renderPuzzlePdf: renderSlitherlinkPuzzlePdf,
  renderSolutionPdf: renderSlitherlinkSolutionPdf,
  GameView: SlitherlinkView,
};

export * from './engine/slitherlinkEngine';
export { renderSlitherlinkPuzzlePdf, renderSlitherlinkSolutionPdf } from './pdf/slitherlinkPdf';
export { SlitherlinkView } from './ui/SlitherlinkView';
export default slitherlinkModule;
