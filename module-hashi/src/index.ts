import type { GameModule } from '@nomag/lib';
import {
  createInitialHashiPlayState,
  generateHashi,
  isHashiSolved,
  type HashiInstance,
  type HashiPlayState,
} from './engine/hashiEngine';
import { renderHashiPuzzlePdf, renderHashiSolutionPdf } from './pdf/hashiPdf';
import { HashiView } from './ui/HashiView';

const HASHI_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <line x1="20" y1="20" x2="44" y2="20" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="2.6"/>
  <line x1="20" y1="24" x2="44" y2="24" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="2.6"/>
  <line x1="20" y1="22" x2="20" y2="44" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="2.6"/>
  <line x1="44" y1="22" x2="44" y2="44" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="2.6"/>
  <circle cx="20" cy="22" r="9" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="2"/>
  <circle cx="44" cy="22" r="9" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="2"/>
  <circle cx="20" cy="44" r="9" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="2"/>
  <circle cx="44" cy="44" r="9" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="2"/>
  <text x="20" y="25.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-primary, #FF0066)">3</text>
  <text x="44" y="25.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-primary, #FF0066)">3</text>
  <text x="20" y="47.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-ink, #000000)">1</text>
  <text x="44" y="47.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="var(--nm-theme-ink, #000000)">1</text>
</svg>`;

export const hashiModule: GameModule<HashiInstance, HashiPlayState> = {
  id: 'hashi',
  name: 'Hashi',
  shortDescription: 'Reliez toutes les îles par des ponts simples ou doubles sans jamais vous croiser.',
  logoSvg: HASHI_LOGO_SVG,
  info: {
    summary:
      'Hashiwokakero (ou « Hashi », littéralement « construire des ponts ») est un jeu de logique japonais consistant à relier un archipel d’îles en un seul réseau continu.',
    rules: [
      'Chaque île indique le nombre exact de ponts qui doivent y être reliés (de 1 à 8).',
      'Les ponts sont uniquement horizontaux ou verticaux (jamais en diagonale).',
      'Au maximum 2 ponts peuvent relier une même paire d’îles.',
      'Deux ponts ne peuvent jamais se croiser, ni traverser une autre île.',
      'À la fin, toutes les îles doivent former un seul groupe connexe (on doit pouvoir voyager de n’importe quelle île à n’importe quelle autre).',
    ],
    controls: [
      'Cliquez ou touchez une flèche cardinale autour d’une île pour cycler 0 → 1 → 2 → 0 ponts.',
      'Vous pouvez aussi cliquer directement sur le couloir entre deux îles voisines (ergonomie tactile).',
      'Le clic droit décrémente directement le nombre de ponts (2 → 1 → 0).',
      'Chaque île affiche en direct le nombre de ponts créés par rapport à sa cible (vert = complet, rouge = dépassé).',
    ],
    difficultyNotes: {
      1: 'Archipel compact 7×7 (~11 îles), déduction directe.',
      2: 'Archipel intermédiaire 9×9 (~18 îles), boucles et contraintes croisées.',
      3: 'Grand archipel 11×11 (~26 îles), forte densité et contrôle de connexité globale.',
      4: 'Archipel géant 15×15 (~46 îles), boucles imbriquées exigeant une déduction globale multi-étapes.',
    },
  },
  generate: generateHashi,
  createInitialPlayState: createInitialHashiPlayState,
  isSolved: isHashiSolved,
  renderPuzzlePdf: renderHashiPuzzlePdf,
  renderSolutionPdf: renderHashiSolutionPdf,
  GameView: HashiView,
};

export * from './engine/hashiEngine';
export { renderHashiPuzzlePdf, renderHashiSolutionPdf } from './pdf/hashiPdf';
export { HashiView } from './ui/HashiView';
export default hashiModule;
