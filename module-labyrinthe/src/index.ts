import type { GameModule } from '@nomag/lib';
import {
  createInitialLabyrinthePlayState,
  generateLabyrinthe,
  isLabyrintheSolved,
  type LabyrintheInstance,
  type LabyrinthePlayState,
} from './engine/labyrintheEngine';
import { renderLabyrinthePuzzlePdf, renderLabyrintheSolutionPdf } from './pdf/labyrinthePdf';
import { LabyrintheView } from './ui/LabyrintheView';

const LABYRINTHE_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <circle cx="32" cy="32" r="21" fill="var(--nm-theme-surface, #FFFFFF)" stroke="var(--nm-theme-ink, #000000)" stroke-width="3"/>
  <circle cx="32" cy="32" r="14" fill="var(--nm-theme-neutral, #DDDDDD)"/>
  <circle cx="32" cy="32" r="7" fill="var(--nm-theme-surface, #FFFFFF)"/>
  <path d="M 32 11 A 21 21 0 1 1 13 41" stroke="var(--nm-theme-ink, #000000)" stroke-width="3" stroke-linecap="round"/>
  <path d="M 32 18 A 14 14 0 1 0 46 32" stroke="var(--nm-theme-ink, #000000)" stroke-width="3" stroke-linecap="round"/>
  <path d="M 25 32 A 7 7 0 1 1 32 39" stroke="var(--nm-theme-ink, #000000)" stroke-width="3" stroke-linecap="round"/>
  <line x1="32" y1="11" x2="32" y2="18" stroke="var(--nm-theme-ink, #000000)" stroke-width="3" stroke-linecap="round"/>
  <line x1="46" y1="32" x2="53" y2="32" stroke="var(--nm-theme-ink, #000000)" stroke-width="3" stroke-linecap="round"/>
  <circle cx="15" cy="48" r="5" fill="var(--nm-theme-ink, #000000)" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="1.8"/>
  <circle cx="32" cy="32" r="4.5" fill="var(--nm-theme-primary, #FF0066)" stroke="var(--nm-theme-surface, #FFFFFF)" stroke-width="1.8"/>
</svg>`;

export const labyrintheModule: GameModule<LabyrintheInstance, LabyrinthePlayState> = {
  id: 'labyrinthe',
  name: 'Labyrinthe',
  shortDescription:
    'Labyrinthes illustrés en couleur aux formes variées (concentriques, hexagonales, triangulaires, organiques).',
  logoSvg: LABYRINTHE_LOGO_SVG,
  info: {
    summary:
      'Reliez l’entrée (D) à la sortie (A) à travers 48 univers colorés prédécoupés en cellules non carrées : rosaces concentriques, ruches hexagonales, pyramides triangulaires, mosaïques pentagonales, vagues déformées et cellules organiques de Voronoï.',
    rules: [
      'Partez de la porte d’entrée (repère vert D) et progressez de case en case par les passages ouverts jusqu’à la sortie (repère A).',
      'Il est impossible de traverser un mur.',
      'Chaque labyrinthe possède un chemin solution unique sans boucle.',
    ],
    controls: [
      'À la souris ou au tactile : cliquez (ou faites glisser) vers une case voisine ouverte pour prolonger votre tracé ; cliquez sur la dernière case ou une case précédente pour revenir en arrière.',
      'Au clavier : chaque case voisine accessible affiche une flèche directionnelle (↑, →, ↓, ←) ; appuyez sur la touche fléchée correspondante pour y avancer, même sur des formes triangulaires, hexagonales ou circulaires.',
      'Appuyez sur Retour arrière ou Suppr (ou utilisez le bouton dédié) pour effacer la dernière case.',
    ],
    difficultyNotes: {
      1: '12 modèles illustrés accessibles (~37 à 52 cases) : système solaire, ruche, pyramide, feuille tropicale, tournesol…',
      2: '12 modèles intermédiaires (~64 à 114 cases) : rosace de cathédrale, île au trésor, étoile polaire, tortue marine, palais d’Alhambra…',
      3: '12 grands modèles denses (~127 à 180 cases) : galaxie spirale, pic des Alpes, volcan, arche gothique, kaléidoscope royal…',
      4: '12 méga-labyrinthes diaboliques (~245 à 340 cases) aux longs couloirs et embranchements piégeux : nébuleuse d’Orion, citadelle, Himalaya, fosse des Mariannes, palais de Minos…',
    },
  },
  generate: generateLabyrinthe,
  createInitialPlayState: createInitialLabyrinthePlayState,
  isSolved: isLabyrintheSolved,
  renderPuzzlePdf: renderLabyrinthePuzzlePdf,
  renderSolutionPdf: renderLabyrintheSolutionPdf,
  GameView: LabyrintheView,
};

export * from './types/template';
export * from './engine/labyrintheEngine';
export { renderLabyrinthePuzzlePdf, renderLabyrintheSolutionPdf } from './pdf/labyrinthePdf';
export { LabyrintheView } from './ui/LabyrintheView';
export default labyrintheModule;
