import type { GameModule } from '@nomag/lib';
import {
  createInitialSudokuPlayState,
  generateSudoku,
  isSudokuSolved,
  type SudokuInstance,
  type SudokuPlayState,
} from './engine/sudokuEngine';
import { renderSudokuPuzzlePdf, renderSudokuSolutionPdf } from './pdf/sudokuPdf';
import { SudokuView } from './ui/SudokuView';

const SUDOKU_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="var(--nm-theme-primary, #FF0066)"/>
  <rect x="12" y="12" width="40" height="40" rx="3" fill="var(--nm-theme-surface, #FFFFFF)"/>
  <rect x="25.33" y="25.33" width="13.33" height="13.33" fill="var(--nm-theme-neutral, #DDDDDD)"/>
  <line x1="25.33" y1="12" x2="25.33" y2="52" stroke="var(--nm-theme-ink, #000000)" stroke-width="2.4"/>
  <line x1="38.66" y1="12" x2="38.66" y2="52" stroke="var(--nm-theme-ink, #000000)" stroke-width="2.4"/>
  <line x1="12" y1="25.33" x2="52" y2="25.33" stroke="var(--nm-theme-ink, #000000)" stroke-width="2.4"/>
  <line x1="12" y1="38.66" x2="52" y2="38.66" stroke="var(--nm-theme-ink, #000000)" stroke-width="2.4"/>
  <text x="18.6" y="22.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="var(--nm-theme-ink, #000000)">9</text>
  <text x="32" y="35.8" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="var(--nm-theme-primary, #FF0066)">5</text>
  <text x="45.3" y="49" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="var(--nm-theme-ink, #000000)">1</text>
</svg>`;

export const sudokuModule: GameModule<SudokuInstance, SudokuPlayState> = {
  id: 'sudoku',
  name: 'Sudoku',
  shortDescription: 'Grille de logique 9×9 à solution unique avec mode candidats et détection des conflits.',
  logoSvg: SUDOKU_LOGO_SVG,
  info: {
    summary:
      'Le Sudoku est un jeu de logique consistant à remplir une grille 9×9 avec les chiffres de 1 à 9, sans jamais répéter le même chiffre dans une ligne, une colonne ou un bloc 3×3.',
    rules: [
      'Chaque ligne doit contenir tous les chiffres de 1 à 9 une seule fois.',
      'Chaque colonne doit contenir tous les chiffres de 1 à 9 une seule fois.',
      'Chaque sous-grille (bloc) 3×3 doit contenir tous les chiffres de 1 à 9 une seule fois.',
      'Les chiffres gris sont des indices initiaux fixes et ne peuvent pas être modifiés.',
      'Chaque grille générée possède une solution mathématiquement unique.',
    ],
    controls: [
      'Cliquez sur une case ou utilisez les flèches directionnelles du clavier pour vous déplacer.',
      'Saisissez un chiffre (1 à 9) au clavier ou via le pavé 3×3 à droite.',
      'Appuyez sur Espace pour basculer entre le mode Normal et le mode Candidat.',
      'Maintenez Shift enfoncé pour basculer temporairement vers l’autre mode.',
      'Backspace / Suppr efface la case sélectionnée ; Ctrl+Z annule le dernier coup.',
    ],
    difficultyNotes: {
      1: 'Grille accessible (38–45 indices), résoluble par déduction directe (singles).',
      2: 'Grille équilibrée (30–36 indices), faisant appel aux paires et alignements.',
      3: 'Grille exigeante (23–29 indices), nécessitant paires cachées, triplets ou X-Wing.',
      4: 'Grille diabolique minimale (17–22 indices), résistant à X-Wing et exigeant chaînes forcées ou bifurcation.',
    },
  },
  generate: generateSudoku,
  createInitialPlayState: createInitialSudokuPlayState,
  isSolved: isSudokuSolved,
  renderPuzzlePdf: renderSudokuPuzzlePdf,
  renderSolutionPdf: renderSudokuSolutionPdf,
  GameView: SudokuView,
};

export * from './engine/sudokuEngine';
export { renderSudokuPuzzlePdf, renderSudokuSolutionPdf } from './pdf/sudokuPdf';
export { SudokuView } from './ui/SudokuView';
export default sudokuModule;
