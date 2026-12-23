import type { GameModule } from '@nomag/lib';
import {
  createInitialLogigrammePlayState,
  generateLogigramme,
  getLogigrammeScenarioStats,
  isLogigrammeSolved,
  type LogigrammeInstance,
  type LogigrammePlayState,
} from './engine/logigrammeEngine';
import { renderLogigrammePuzzlePdf, renderLogigrammeSolutionPdf } from './pdf/logigrammePdf';
import { LogigrammeView } from './ui/LogigrammeView';

const scenarioStats = getLogigrammeScenarioStats();

const LOGIGRAMME_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="12" y="12" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="25.3" y="12" width="13.3" height="13.3" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="38.6" y="12" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="12" y="25.3" width="13.3" height="13.3" fill="var(--nm-theme-neutral, #DDDDDD)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="25.3" y="25.3" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <rect x="12" y="38.6" width="13.3" height="13.3" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="1.6"/>
  <path d="M15.5 19 L17.8 21.5 L22 15.8" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M29 15.5 L35 21.5 M35 15.5 L29 21.5" stroke="var(--nm-theme-ink, #000000)" stroke-width="2" stroke-linecap="round"/>
  <path d="M42.2 19 L44.5 21.5 L48.7 15.8" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M28.8 32.3 L31.1 34.8 L35.3 29.1" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.7 28.8 L21.7 34.8 M21.7 28.8 L15.7 34.8" stroke="var(--nm-theme-ink, #000000)" stroke-width="2" stroke-linecap="round"/>
  <path d="M15.5 45.6 L17.8 48.1 L22 42.4" stroke="var(--nm-theme-primary, #FF0066)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const logigrammeModule: GameModule<LogigrammeInstance, LogigrammePlayState> = {
  id: 'logigramme',
  name: 'Logigramme',
  shortDescription:
    'Énigmes déductives en logigrille (200 scénarios variés) à solution unique et indices minimaux.',
  logoSvg: LOGIGRAMME_LOGO_SVG,
  info: {
    summary:
      'Le Logigramme (ou logigrille) est un jeu de déduction logique : à l’aide d’indices textuels et d’une grille en escalier, associez chaque élément de chaque catégorie de manière unique.',
    rules: [
      'Chaque élément d’une catégorie ne correspond qu’à un seul élément de chacune des autres catégories.',
      'Dans chaque sous-grille, il ne peut donc y avoir qu’un seul « ✓ » (Vrai) par ligne et par colonne.',
      'Éliminez les combinaisons impossibles avec des « ✕ » (Faux) et validez les certitudes avec des « ✓ » (Vrai).',
      'Chaque grille générée possède une solution mathématiquement unique et uniquement les indices strictement nécessaires.',
    ],
    controls: [
      'Cliquez ou touchez une case pour la sélectionner, puis choisissez ✓ (Vrai), ✕ (Faux) ou Vide dans le tableau de contrôle à droite.',
      'Au clavier : flèches directionnelles pour vous déplacer dans la grille en escalier.',
      'Touches V ou O : marque la case sélectionnée comme Vrai (✓).',
      'Touches F ou N : marque la case sélectionnée comme Faux (✕).',
      'Touche Suppr (ou Backspace) : vide la case sélectionnée.',
      'Cochez les indices déjà traités dans la liste pour suivre votre avancement ; Ctrl+Z annule le dernier coup.',
    ],
    difficultyNotes: {
      1: 'Grille 3 catégories × 4 éléments, indices directs et relations d’ordre simples.',
      2: 'Grille 4 catégories × 4 éléments, déductions croisées, voisinages et alternatives.',
      3: 'Grande grille 4 catégories × 5 éléments, déductions indirectes avancées.',
      4: 'Grille diabolique 5 catégories × 6 éléments (24×24 en escalier), aucun indice positif direct et déductions croisées complexes.',
    },
    credits: [
      {
        title: `Base de ${scenarioStats.count} scénarios originaux (Licence ${scenarioStats.license})`,
        body: 'Scénarios français rédigés pour NoMag sur 20 univers thématiques afin d’éviter la répétitivité. Formulation CSP inspirée des standards ouverts ZebraLogicBench (Apache 2.0).',
      },
    ],
  },
  generate: generateLogigramme,
  createInitialPlayState: createInitialLogigrammePlayState,
  isSolved: isLogigrammeSolved,
  renderPuzzlePdf: renderLogigrammePuzzlePdf,
  renderSolutionPdf: renderLogigrammeSolutionPdf,
  GameView: LogigrammeView,
};

export * from './engine/logigrammeEngine';
export { renderLogigrammePuzzlePdf, renderLogigrammeSolutionPdf } from './pdf/logigrammePdf';
export { LogigrammeView } from './ui/LogigrammeView';
export default logigrammeModule;
