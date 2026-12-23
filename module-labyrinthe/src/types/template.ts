import type { Difficulty } from '@nomag/lib';

export type Point2D = [number, number];

export type MazeGeometryFamily =
  | 'polar'
  | 'ellipse'
  | 'swirl-polar'
  | 'hex'
  | 'tri'
  | 'warped'
  | 'voronoi'
  | 'cairo';

export interface MazePalette {
  /** Fond du cadre illustré (derrière le labyrinthe) */
  bg: string;
  /** Couleur secondaire d'accent du décor */
  bgAccent: string;
  /** Teinte principale des cellules */
  cellFill: string;
  /** Teinte secondaire alternée des cellules */
  cellAltFill: string;
  /** Troisième teinte douce pour relief */
  cellThirdFill: string;
  /** Couleur des murs du labyrinthe */
  wallColor: string;
  /** Couleur du tracé joueur / solution */
  pathColor: string;
  /** Couleur de la porte d'entrée */
  entryColor: string;
  /** Couleur de la porte de sortie */
  exitColor: string;
  /** Couleur décorative 1 */
  decorPrimary: string;
  /** Couleur décorative 2 */
  decorSecondary: string;
}

export type MazeDecorShape =
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      kind: 'polygon';
      pts: Point2D[];
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      kind: 'polyline';
      pts: Point2D[];
      stroke: string;
      strokeWidth?: number;
      opacity?: number;
    };

export interface MazeCell {
  id: number;
  cx: number;
  cy: number;
  /** Polygone fermé dans le repère 0..1000 */
  pts: Point2D[];
  /** Indice de teinte douce (0, 1 ou 2) */
  tint: 0 | 1 | 2;
}

export interface MazeInternalEdge {
  /** Index de la première cellule */
  u: number;
  /** Index de la seconde cellule */
  v: number;
  /** Segment ou polyligne courbe partagé par u et v */
  pts: Point2D[];
}

export interface MazeOuterWall {
  cellId: number;
  pts: Point2D[];
  /** Si défini, cette portion de bordure est ouverte (entrée ou sortie) */
  gate?: 'entry' | 'exit';
}

export interface MazeTemplate {
  id: string;
  title: string;
  theme: string;
  family: MazeGeometryFamily;
  familyLabel: string;
  difficulty: Difficulty;
  viewBox: number;
  palette: MazePalette;
  /** Éléments d'illustration colorés rendus derrière les cellules */
  decorBack: MazeDecorShape[];
  /** Éléments d'illustration colorés rendus autour/devant la bordure */
  decorFront: MazeDecorShape[];
  cells: MazeCell[];
  edges: MazeInternalEdge[];
  outerWalls: MazeOuterWall[];
  entryCell: number;
  exitCell: number;
  /** Position du repère visuel d'entrée (extérieur à la porte) */
  entryMarker: Point2D;
  /** Position du repère visuel de sortie (extérieur ou cœur de la sortie) */
  exitMarker: Point2D;
  /** Vrai si la sortie est située au centre (labyrinthe concentrique/radial) */
  exitAtCenter: boolean;
}
