import { LineCapStyle, PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  buildPdfThemeColors,
  subscribeNoMagTheme,
  type PdfThemeColors,
} from '../theme/theme';
import type {
  PdfColor,
  PdfDrawContext,
  PdfDrawOptions,
  PdfFontWeight,
  PdfTextOptions,
} from '../types/module';

export const MM_TO_PT = 72 / 25.4;
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/**
 * Couleurs PDF dérivées automatiquement du thème NoMag actif.
 * Synchronisées en direct lors d'un appel à `applyNoMagTheme(...)`.
 */
export const PDF_COLORS: PdfThemeColors = buildPdfThemeColors();

subscribeNoMagTheme((theme) => {
  Object.assign(PDF_COLORS, buildPdfThemeColors(theme));
});

function toRgb(color: PdfColor) {
  return rgb(color.r, color.g, color.b);
}

function toLineCap(cap?: 'butt' | 'round' | 'square'): LineCapStyle | undefined {
  if (cap === 'round') return LineCapStyle.Round;
  if (cap === 'square') return LineCapStyle.Projecting;
  if (cap === 'butt') return LineCapStyle.Butt;
  return undefined;
}

/**
 * Normalise les caractères rares hors WinAnsi pour garantir l'absence
 * d'erreur d'encodage avec les polices PDF standard tout en préservant
 * intégralement les accents français (é, è, ê, ç, à, œ, «, », –, etc.).
 */
export function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u00A0\u202F\u2009]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u2013\u2014\u2022\u20AC]/g, ' ');
}

export interface PdfFontBundle {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

export async function loadStandardFonts(doc: PDFDocument): Promise<PdfFontBundle> {
  const [regular, bold, italic] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.HelveticaOblique),
  ]);
  return { regular, bold, italic };
}

/**
 * Crée un PdfDrawContext en millimètres (origine en haut à gauche) pour une page PDFPage.
 */
export function createPdfDrawContext(
  page: PDFPage,
  fonts: PdfFontBundle,
  pageWidthMm = A4_WIDTH_MM,
  pageHeightMm = A4_HEIGHT_MM
): PdfDrawContext {
  const toPtX = (xMm: number) => xMm * MM_TO_PT;
  const toPtY = (yMm: number) => (pageHeightMm - yMm) * MM_TO_PT;
  const pickFont = (weight: PdfFontWeight = 'regular'): PDFFont => fonts[weight];

  const measureTextWidth = (content: string, fontSizePt: number, weight: PdfFontWeight = 'regular'): number => {
    const safe = sanitizePdfText(content);
    return pickFont(weight).widthOfTextAtSize(safe, fontSizePt) / MM_TO_PT;
  };

  const wrapLines = (
    content: string,
    maxWidthMm: number,
    fontSizePt: number,
    weight: PdfFontWeight = 'regular'
  ): string[] => {
    const safe = sanitizePdfText(content).trim();
    if (!safe) return [];
    const paragraphs = safe.split(/\r?\n/);
    const lines: string[] = [];

    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push('');
        continue;
      }
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const candidate = `${current} ${words[i]}`;
        if (measureTextWidth(candidate, fontSizePt, weight) <= maxWidthMm) {
          current = candidate;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    return lines;
  };

  const ctx: PdfDrawContext = {
    pageWidthMm,
    pageHeightMm,

    rect(x: number, y: number, width: number, height: number, options: PdfDrawOptions = {}) {
      page.drawRectangle({
        x: toPtX(x),
        y: toPtY(y + height),
        width: width * MM_TO_PT,
        height: height * MM_TO_PT,
        color: options.fillColor ? toRgb(options.fillColor) : undefined,
        borderColor: options.strokeColor ? toRgb(options.strokeColor) : undefined,
        borderWidth: options.lineWidth !== undefined ? options.lineWidth * MM_TO_PT : options.strokeColor ? 0.25 * MM_TO_PT : 0,
        borderDashArray: options.dashArray ? options.dashArray.map((d) => d * MM_TO_PT) : undefined,
        opacity: options.opacity,
        borderOpacity: options.opacity,
      });
    },

    circle(cx: number, cy: number, radius: number, options: PdfDrawOptions = {}) {
      page.drawCircle({
        x: toPtX(cx),
        y: toPtY(cy),
        size: radius * MM_TO_PT,
        color: options.fillColor ? toRgb(options.fillColor) : undefined,
        borderColor: options.strokeColor ? toRgb(options.strokeColor) : undefined,
        borderWidth: options.lineWidth !== undefined ? options.lineWidth * MM_TO_PT : options.strokeColor ? 0.3 * MM_TO_PT : 0,
        opacity: options.opacity,
        borderOpacity: options.opacity,
      });
    },

    line(x1: number, y1: number, x2: number, y2: number, options: PdfDrawOptions = {}) {
      page.drawLine({
        start: { x: toPtX(x1), y: toPtY(y1) },
        end: { x: toPtX(x2), y: toPtY(y2) },
        color: toRgb(options.strokeColor ?? PDF_COLORS.black),
        thickness: (options.lineWidth ?? 0.3) * MM_TO_PT,
        dashArray: options.dashArray ? options.dashArray.map((d) => d * MM_TO_PT) : undefined,
        opacity: options.opacity,
        lineCap: toLineCap(options.lineCap),
      });
    },

    polygon(points: readonly { x: number; y: number }[], options: PdfDrawOptions = {}) {
      if (points.length < 3) return;
      const cmds = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * MM_TO_PT).toFixed(2)} ${(p.y * MM_TO_PT).toFixed(2)}`);
      cmds.push('Z');
      page.drawSvgPath(cmds.join(' '), {
        x: 0,
        y: pageHeightMm * MM_TO_PT,
        color: options.fillColor ? toRgb(options.fillColor) : undefined,
        borderColor: options.strokeColor ? toRgb(options.strokeColor) : undefined,
        borderWidth: options.lineWidth !== undefined ? options.lineWidth * MM_TO_PT : options.strokeColor ? 0.25 * MM_TO_PT : 0,
        borderDashArray: options.dashArray ? options.dashArray.map((d) => d * MM_TO_PT) : undefined,
        opacity: options.opacity,
        borderOpacity: options.opacity,
        borderLineCap: toLineCap(options.lineCap),
      });
    },

    polyline(points: readonly { x: number; y: number }[], options: PdfDrawOptions = {}) {
      if (points.length < 2) return;
      const cmds = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * MM_TO_PT).toFixed(2)} ${(p.y * MM_TO_PT).toFixed(2)}`);
      page.drawSvgPath(cmds.join(' '), {
        x: 0,
        y: pageHeightMm * MM_TO_PT,
        borderColor: toRgb(options.strokeColor ?? PDF_COLORS.black),
        borderWidth: (options.lineWidth ?? 0.35) * MM_TO_PT,
        borderDashArray: options.dashArray ? options.dashArray.map((d) => d * MM_TO_PT) : undefined,
        borderOpacity: options.opacity,
        borderLineCap: toLineCap(options.lineCap ?? 'round'),
      });
    },

    text(content: string, x: number, y: number, options: PdfTextOptions = {}) {
      const safe = sanitizePdfText(content);
      const fontSize = options.fontSize ?? 10;
      const font = pickFont(options.weight);
      const textWidthMm = font.widthOfTextAtSize(safe, fontSize) / MM_TO_PT;
      let drawX = x;
      if (options.align === 'center') {
        drawX = x - textWidthMm / 2;
      } else if (options.align === 'right') {
        drawX = x - textWidthMm;
      }
      // y correspond au haut approximatif de la ligne (baseline décalée de ~0.78 * fontSize)
      const baselineY = options.rotateDeg ? y : y + (fontSize / MM_TO_PT) * 0.78;
      page.drawText(safe, {
        x: toPtX(drawX),
        y: toPtY(baselineY),
        size: fontSize,
        font,
        color: toRgb(options.color ?? PDF_COLORS.black),
        rotate: options.rotateDeg ? degrees(options.rotateDeg) : undefined,
      });
    },

    centeredText(content: string, cx: number, cy: number, options: PdfTextOptions = {}) {
      const safe = sanitizePdfText(content);
      const fontSize = options.fontSize ?? 10;
      const font = pickFont(options.weight);
      const textWidthMm = font.widthOfTextAtSize(safe, fontSize) / MM_TO_PT;
      const capHeightMm = (fontSize / MM_TO_PT) * 0.72;
      const baselineY = cy + capHeightMm / 2;
      page.drawText(safe, {
        x: toPtX(cx - textWidthMm / 2),
        y: toPtY(baselineY),
        size: fontSize,
        font,
        color: toRgb(options.color ?? PDF_COLORS.black),
      });
    },

    wrappedText(
      content: string,
      x: number,
      y: number,
      maxWidth: number,
      lineHeightMm: number,
      options: PdfTextOptions = {}
    ): number {
      const fontSize = options.fontSize ?? 9;
      const lines = wrapLines(content, maxWidth, fontSize, options.weight);
      for (let i = 0; i < lines.length; i++) {
        ctx.text(lines[i], x, y + i * lineHeightMm, { ...options, fontSize });
      }
      return lines.length;
    },

    measureTextWidth,
    wrapLines,

    drawStars(x: number, y: number, filled: number, total: number, sizeMm = 4.2) {
      const gap = sizeMm * 0.3;
      const rOuter = (sizeMm / 2) * MM_TO_PT;
      const rInner = rOuter * 0.42;

      for (let i = 0; i < total; i++) {
        const cxMm = x + sizeMm / 2 + i * (sizeMm + gap);
        const cyMm = y + sizeMm / 2;
        const pts: string[] = [];
        for (let k = 0; k < 10; k++) {
          const angle = -Math.PI / 2 + (k * Math.PI) / 5;
          const r = k % 2 === 0 ? rOuter : rInner;
          const px = Math.cos(angle) * r;
          const py = Math.sin(angle) * r;
          pts.push(`${k === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
        }
        pts.push('Z');
        const svgPath = pts.join(' ');
        const isFilled = i < filled;
        page.drawSvgPath(svgPath, {
          x: toPtX(cxMm),
          y: toPtY(cyMm),
          color: isFilled ? toRgb(PDF_COLORS.black) : toRgb(PDF_COLORS.white),
          borderColor: toRgb(PDF_COLORS.black),
          borderWidth: 0.7,
        });
      }
    },

    drawQrMatrix(modules: readonly boolean[], size: number, x: number, y: number, widthMm: number) {
      const quietZone = 2;
      const totalCells = size + quietZone * 2;
      const cellMm = widthMm / totalCells;
      // Fond blanc avec bordure fine
      ctx.rect(x, y, widthMm, widthMm, {
        fillColor: PDF_COLORS.white,
        strokeColor: PDF_COLORS.lightGray,
        lineWidth: 0.25,
      });
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          if (modules[row * size + col]) {
            ctx.rect(
              x + (col + quietZone) * cellMm,
              y + (row + quietZone) * cellMm,
              cellMm + 0.02,
              cellMm + 0.02,
              { fillColor: PDF_COLORS.black }
            );
          }
        }
      }
    },
  };

  return ctx;
}
