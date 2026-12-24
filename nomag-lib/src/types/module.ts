import type { ComponentType } from 'react';

/** Niveau de difficulté : 1 = Facile, 2 = Intermédiaire, 3 = Difficile, 4 = Diabolique */
export type Difficulty = 1 | 2 | 3 | 4;

export const DIFFICULTY_LEVELS: readonly Difficulty[] = [1, 2, 3, 4];

/**
 * Masque binaire des niveaux de difficulté sélectionnés pour un magazine :
 * 1 = Facile, 2 = Intermédiaire, 4 = Difficile, 8 = Diabolique.
 * Combinaisons possibles : 1..15 (encodées sur 1 caractère hexadécimal 1..f).
 */
export type DifficultyMask = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  1: 'Facile',
  2: 'Intermédiaire',
  3: 'Difficile',
  4: 'Diabolique',
};

export const DIFFICULTY_BITS: Record<Difficulty, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
};

export function maskToDifficulties(mask: number): Difficulty[] {
  const result: Difficulty[] = [];
  if (mask & 1) result.push(1);
  if (mask & 2) result.push(2);
  if (mask & 4) result.push(3);
  if (mask & 8) result.push(4);
  return result;
}

export function difficultiesToMask(difficulties: Difficulty[]): DifficultyMask {
  let mask = 0;
  for (const d of difficulties) {
    mask |= DIFFICULTY_BITS[d];
  }
  return (mask >= 1 && mask <= 15 ? mask : 1) as DifficultyMask;
}

/** Formate un masque de difficulté (1..15) sur 1 caractère hexadécimal ('1'..'f'). */
export function formatDifficultyMaskHex(mask: DifficultyMask): string {
  return mask.toString(16);
}

/** Parse un caractère hexadécimal ('1'..'f') vers un DifficultyMask (1..15) ou null. */
export function parseDifficultyMaskHex(char: string): DifficultyMask | null {
  if (!/^[1-9a-fA-F]$/.test(char)) return null;
  const val = Number.parseInt(char, 16);
  return val >= 1 && val <= 15 ? (val as DifficultyMask) : null;
}

/** Générateur pseudo-aléatoire déterministe basé sur une graine textuelle */
export interface SeededRng {
  /** Nombre flottant dans [0, 1) */
  next(): number;
  /** Entier inclusif dans [min, max] */
  int(min: number, max: number): number;
  /** Booléen vrai avec probabilité p (défaut 0.5) */
  bool(probability?: number): boolean;
  /** Choisit un élément au hasard dans un tableau non vide */
  pick<T>(items: readonly T[]): T;
  /** Retourne une nouvelle copie mélangée (Fisher-Yates) */
  shuffle<T>(items: readonly T[]): T[];
  /** Tirage pondéré déterministe */
  weightedPick<T>(entries: readonly { item: T; weight: number }[]): T;
  /** Dérive un sous-générateur indépendant et déterministe */
  fork(salt: string | number): SeededRng;
}

/** Rectangle en millimètres (origine en haut à gauche) */
export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfColor {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

export type PdfFontWeight = 'regular' | 'bold' | 'italic';
export type PdfTextAlign = 'left' | 'center' | 'right';

export interface PdfDrawOptions {
  fillColor?: PdfColor;
  strokeColor?: PdfColor;
  lineWidth?: number; // mm
  dashArray?: number[]; // mm
  opacity?: number; // 0..1
  lineCap?: 'butt' | 'round' | 'square';
}

export interface PdfTextOptions {
  fontSize?: number; // pt
  weight?: PdfFontWeight;
  color?: PdfColor;
  align?: PdfTextAlign;
  maxWidth?: number; // mm
  rotateDeg?: number; // angle en degrés (ex: 90 pour texte vertical)
}

/**
 * Contexte de dessin vectoriel en millimètres mis à disposition des modules
 * par nomag-lib (les modules n'ont jamais à importer la lib PDF directement).
 */
export interface PdfDrawContext {
  readonly pageWidthMm: number;
  readonly pageHeightMm: number;

  rect(x: number, y: number, width: number, height: number, options?: PdfDrawOptions): void;
  circle(cx: number, cy: number, radius: number, options?: PdfDrawOptions): void;
  line(x1: number, y1: number, x2: number, y2: number, options?: PdfDrawOptions): void;
  polygon(points: readonly { x: number; y: number }[], options?: PdfDrawOptions): void;
  polyline(points: readonly { x: number; y: number }[], options?: PdfDrawOptions): void;
  text(content: string, x: number, y: number, options?: PdfTextOptions): void;
  centeredText(content: string, cx: number, cy: number, options?: PdfTextOptions): void;
  wrappedText(
    content: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeightMm: number,
    options?: PdfTextOptions
  ): number; // retourne le nombre de lignes dessinées
  measureTextWidth(content: string, fontSizePt: number, weight?: PdfFontWeight): number;
  wrapLines(content: string, maxWidthMm: number, fontSizePt: number, weight?: PdfFontWeight): string[];
  drawStars(x: number, y: number, filled: number, total: number, sizeMm?: number): void;
  drawQrMatrix(modules: readonly boolean[], size: number, x: number, y: number, widthMm: number): void;
}

export interface GameInfoSection {
  title: string;
  body: string;
}

export interface GameInfoContent {
  summary: string;
  rules: string[];
  controls: string[];
  difficultyNotes: Record<Difficulty, string>;
  credits?: GameInfoSection[];
}

export interface GameViewProps<TInstance, TPlayState> {
  instance: TInstance;
  playState: TPlayState;
  onChangePlayState: (next: TPlayState) => void;
  showSolution: boolean;
  readOnly: boolean;
}

/**
 * Interface principale que chaque module de jeu NoMag doit implémenter.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface GameModule<TInstance = any, TPlayState = any> {
  /** Slug unique stable (ex: "sudoku", "hashi", "mots-croises") */
  readonly id: string;
  /** Nom affiché du jeu (utilisé pour le tri alphabétique dans NoMag) */
  readonly name: string;
  /** Courte description destinée aux cartes, couvertures et présentations */
  readonly shortDescription: string;
  /** Logo vectoriel SVG (inline) */
  readonly logoSvg: string;
  /** Documentation / règles du jeu */
  readonly info: GameInfoContent;

  /** Génère une partie de façon 100 % déterministe à partir du RNG et de la difficulté */
  generate(rng: SeededRng, difficulty: Difficulty): TInstance;

  /** Construit l'état initial vide du joueur pour l'instance générée */
  createInitialPlayState(instance: TInstance): TPlayState;

  /** Indique si la partie est entièrement résolue sans aucune erreur */
  isSolved(instance: TInstance, playState: TPlayState): boolean;

  /** Dessine la grille de jeu dans le cadre alloué (en mm) d'une page A4 */
  renderPuzzlePdf(ctx: PdfDrawContext, instance: TInstance, box: PdfRect): void;

  /** Dessine la solution dans le cadre alloué (en mm) d'un quadrant A6 */
  renderSolutionPdf(ctx: PdfDrawContext, instance: TInstance, box: PdfRect): void;

  /** Composant React interactif permettant de jouer dans le navigateur */
  readonly GameView: ComponentType<GameViewProps<TInstance, TPlayState>>;
}

export interface PersistedGameSession<TPlayState = unknown> {
  version: 1;
  moduleId: string;
  seed: string;
  difficulty: Difficulty;
  playState: TPlayState;
  timerEnabled: boolean;
  elapsedMs: number;
  completed: boolean;
  updatedAt: number;
}

export interface PdfProgressInfo {
  current: number;
  total: number;
  phase: 'generating' | 'rendering' | 'saving';
  label: string;
}

export interface ModulePdfExportOptions {
  seed: string;
  difficulty: Difficulty;
  count: number;
  /** Optionnel : exporte 1 grille par niveau de difficulté listé (ex. mode Challenge du jour) */
  difficulties?: readonly Difficulty[];
  includeSolutions: boolean;
  onProgress?: (info: PdfProgressInfo) => void;
}

export interface MagazinePagePlan {
  pageNumber: number;
  module: GameModule;
  difficulty: Difficulty;
  seedSalt: string;
}

export interface MagazinePdfExportOptions {
  title: string;
  seed: string;
  compactCode: string;
  qrPayload: string;
  pages: MagazinePagePlan[];
  /** Optionnel : génère chaque grille avec la graine unitaire du Challenge du jour */
  dailyChallenge?: boolean;
  includeSolutions?: boolean;
  /** Optionnel : imprime la page de garde en noir et blanc (sans fond coloré, texte noir) */
  coverBlackAndWhite?: boolean;
  moduleSummaries: { name: string; count: number; difficultyMask: DifficultyMask }[];
  onProgress?: (info: PdfProgressInfo) => void;
}
