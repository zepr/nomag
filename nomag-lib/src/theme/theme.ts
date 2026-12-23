import type { PdfColor } from '../types/module';

/**
 * Les 4 couleurs de base du thème NoMag.
 * Modifier ces 4 valeurs (ou appeler `applyNoMagTheme(...)`) personnalise
 * l'ensemble de l'interface web, des modules de jeu, des logos SVG inline,
 * des QR codes et des exports PDF.
 */
export interface NoMagThemeColors {
  /** Encre principale, contours forts, boutons sombres (défaut : #000000) */
  ink: string;
  /** Surface principale, fond des grilles et cartes (défaut : #ffffff) */
  surface: string;
  /** Couleur de marque / accent principal (défaut : #ff0066) */
  primary: string;
  /** Neutre / fond secondaire et bordures légères (défaut : #dddddd) */
  neutral: string;
}

export const DEFAULT_NOMAG_THEME: Readonly<NoMagThemeColors> = Object.freeze({
  ink: '#000000',
  surface: '#ffffff',
  primary: '#ff0066',
  neutral: '#dddddd',
});

export interface NoMagThemePreset {
  readonly id: 'rose' | 'violet' | 'bleu' | 'vert';
  readonly label: string;
  readonly primary: string;
}

/**
 * Couleurs de thème prédéfinies disponibles dans la configuration.
 * Seule la couleur principale (`primary`) change ; #000000, #ffffff et #dddddd restent fixes.
 */
export const NOMAG_THEME_PRESETS: readonly NoMagThemePreset[] = Object.freeze([
  { id: 'rose', label: 'Rose', primary: '#ff0066' },
  { id: 'violet', label: 'Violet', primary: '#8618b5' },
  { id: 'bleu', label: 'Bleu', primary: '#0e13b0' },
  { id: 'vert', label: 'Vert', primary: '#0f6912' },
]);

const THEME_PRIMARY_STORAGE_KEY = 'nomag:v1:theme-primary';

export interface ThemeHighlightSwatch {
  stroke: string;
  fill: string;
  dot: string;
  pdf: PdfColor;
}

export interface PdfThemeColors {
  black: PdfColor;
  darkGray: PdfColor;
  gray: PdfColor;
  lightGray: PdfColor;
  veryLightGray: PdfColor;
  white: PdfColor;
  accent: PdfColor;
  gold: PdfColor;
  pink: PdfColor;
  primary: PdfColor;
}

export interface Rgb255 {
  r: number;
  g: number;
  b: number;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Parse une couleur hexadécimale (#rgb ou #rrggbb) en composantes RGB 0..255.
 */
export function parseHexColor(hex: string, fallback: Rgb255 = { r: 0, g: 0, b: 0 }): Rgb255 {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.length === 6
        ? clean
        : '';
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { ...fallback };
  }
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: Rgb255): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Mélange linéairement deux couleurs hexadécimales : weightB = 0 → hexA, weightB = 1 → hexB.
 */
export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const a = parseHexColor(hexA);
  const b = parseHexColor(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * w,
    g: a.g + (b.g - a.g) * w,
    b: a.b + (b.b - a.b) * w,
  });
}

/**
 * Convertit une couleur hexadécimale en chaîne CSS `rgba(r, g, b, alpha)`.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHexColor(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Convertit une couleur hexadécimale (#rgb ou #rrggbb) en PdfColor (composantes 0..1).
 */
export function hexToPdfColor(hex: string, fallback: PdfColor = { r: 0, g: 0, b: 0 }): PdfColor {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.length === 6
        ? clean
        : '';
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { ...fallback };
  }
  const num = Number.parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

/**
 * Dérive la palette PDF complète à partir des 4 couleurs de base du thème.
 */
export function buildPdfThemeColors(theme: NoMagThemeColors = activeTheme): PdfThemeColors {
  const ink = hexToPdfColor(theme.ink);
  const surface = hexToPdfColor(theme.surface, { r: 1, g: 1, b: 1 });
  const primary = hexToPdfColor(theme.primary);
  const neutral = hexToPdfColor(theme.neutral);
  const darkGray = hexToPdfColor(mixHexColors(theme.ink, theme.surface, 0.28));
  const gray = hexToPdfColor(mixHexColors(theme.ink, theme.surface, 0.55));
  const veryLightGray = hexToPdfColor(mixHexColors(theme.neutral, theme.surface, 0.65));

  return {
    black: ink,
    darkGray,
    gray,
    lightGray: neutral,
    veryLightGray,
    white: surface,
    accent: primary,
    gold: primary,
    pink: primary,
    primary,
  };
}

/**
 * Construit une palette harmonieuse de 8 nuances dérivées du thème courant
 * (utilisée par exemple pour surligner plusieurs mots dans Mots mêlés, web & PDF).
 */
export function buildThemeHighlightPalette(
  theme: NoMagThemeColors = activeTheme
): readonly ThemeHighlightSwatch[] {
  const specs: Array<{ hex: string; alpha: number }> = [
    { hex: theme.primary, alpha: 0.16 },
    { hex: mixHexColors(theme.primary, theme.ink, 0.2), alpha: 0.16 },
    { hex: mixHexColors(theme.primary, theme.surface, 0.3), alpha: 0.18 },
    { hex: mixHexColors(theme.primary, theme.ink, 0.4), alpha: 0.16 },
    { hex: theme.ink, alpha: 0.1 },
    { hex: mixHexColors(theme.primary, theme.ink, 0.1), alpha: 0.16 },
    { hex: mixHexColors(theme.primary, theme.surface, 0.5), alpha: 0.22 },
    { hex: mixHexColors(theme.primary, theme.ink, 0.3), alpha: 0.16 },
  ];

  return specs.map(({ hex, alpha }) => ({
    stroke: hex,
    fill: hexToRgba(hex, alpha),
    dot: hex,
    pdf: hexToPdfColor(hex),
  }));
}

/**
 * Retourne les variables CSS racine correspondant aux 4 couleurs de base du thème.
 */
export function getThemeCssVariables(theme: NoMagThemeColors = activeTheme): Record<string, string> {
  return {
    '--nm-theme-ink': theme.ink,
    '--nm-theme-surface': theme.surface,
    '--nm-theme-primary': theme.primary,
    '--nm-theme-neutral': theme.neutral,
  };
}

/**
 * Couleurs QR Code (sombre / clair) dérivées du thème actif.
 */
export function getQrThemeColors(theme: NoMagThemeColors = activeTheme): {
  dark: string;
  light: string;
} {
  return {
    dark: theme.ink,
    light: theme.surface,
  };
}

type ThemeListener = (theme: NoMagThemeColors) => void;
const listeners = new Set<ThemeListener>();

let activeTheme: NoMagThemeColors = { ...DEFAULT_NOMAG_THEME };

/**
 * Enregistre un écouteur appelé à chaque changement de thème (ex. synchronisation PDF_COLORS).
 */
export function subscribeNoMagTheme(listener: ThemeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Retourne le thème couleur actif (copie).
 */
export function getNoMagTheme(): NoMagThemeColors {
  return { ...activeTheme };
}

/**
 * Retourne la palette multi-nuances dérivée du thème actif.
 */
export function getThemeHighlightPalette(): readonly ThemeHighlightSwatch[] {
  return buildThemeHighlightPalette(activeTheme);
}

/**
 * Applique un thème personnalisé (partiel ou complet) :
 * - met à jour les variables CSS `--nm-theme-*` sur la cible DOM (`document.documentElement` par défaut)
 * - met à jour les couleurs PDF (`PDF_COLORS`) et les palettes TS dérivées.
 */
export function applyNoMagTheme(
  overrides: Partial<NoMagThemeColors>,
  target?: HTMLElement | null
): NoMagThemeColors {
  activeTheme = {
    ink: overrides.ink ?? activeTheme.ink,
    surface: overrides.surface ?? activeTheme.surface,
    primary: overrides.primary ?? activeTheme.primary,
    neutral: overrides.neutral ?? activeTheme.neutral,
  };

  const el = target ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (el?.style) {
    const vars = getThemeCssVariables(activeTheme);
    for (const [prop, val] of Object.entries(vars)) {
      el.style.setProperty(prop, val);
    }
  }

  for (const listener of listeners) {
    listener(activeTheme);
  }

  return getNoMagTheme();
}

/**
 * Restaure le thème NoMag par défaut (#000000, #ffffff, #ff0066, #dddddd).
 */
export function resetNoMagTheme(target?: HTMLElement | null): NoMagThemeColors {
  return applyNoMagTheme(DEFAULT_NOMAG_THEME, target);
}

function getThemeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

/**
 * Lit la couleur de thème sauvegardée en localStorage (si valide).
 */
export function loadSavedThemePrimary(): string | null {
  const storage = getThemeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(THEME_PRIMARY_STORAGE_KEY);
    if (raw && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
      return raw.trim().toLowerCase();
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Initialise le thème au démarrage depuis localStorage (ou restaure le thème par défaut).
 */
export function initNoMagTheme(target?: HTMLElement | null): NoMagThemeColors {
  const savedPrimary = loadSavedThemePrimary();
  return applyNoMagTheme(
    {
      ...DEFAULT_NOMAG_THEME,
      primary: savedPrimary ?? DEFAULT_NOMAG_THEME.primary,
    },
    target
  );
}

/**
 * Change la couleur principale du thème (en conservant #000000, #ffffff et #dddddd)
 * et persiste le choix dans localStorage.
 */
export function selectNoMagThemePrimary(
  primary: string,
  target?: HTMLElement | null
): NoMagThemeColors {
  const normalized = primary.trim().toLowerCase();
  const storage = getThemeStorage();
  if (storage && /^#[0-9a-fA-F]{6}$/.test(normalized)) {
    try {
      storage.setItem(THEME_PRIMARY_STORAGE_KEY, normalized);
    } catch {
      // Ignore quota/storage errors
    }
  }
  return applyNoMagTheme(
    {
      ink: DEFAULT_NOMAG_THEME.ink,
      surface: DEFAULT_NOMAG_THEME.surface,
      neutral: DEFAULT_NOMAG_THEME.neutral,
      primary: normalized,
    },
    target
  );
}
