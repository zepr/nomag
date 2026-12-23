import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import type { HashiInstance } from '../engine/hashiEngine';

function drawHashiBoard(
  ctx: PdfDrawContext,
  instance: HashiInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const pad = withSolution ? 3 : 6;
  const availW = box.width - pad * 2;
  const availH = box.height - pad * 2;
  const step = Math.min(availW / Math.max(1, instance.cols - 1), availH / Math.max(1, instance.rows - 1));

  const gridW = step * (instance.cols - 1);
  const gridH = step * (instance.rows - 1);
  const originX = box.x + (box.width - gridW) / 2;
  const originY = box.y + (box.height - gridH) / 2;

  const coordX = (col: number) => originX + col * step;
  const coordY = (row: number) => originY + row * step;

  // Points discrets de repérage sur la version papier (A4)
  if (!withSolution) {
    for (let r = 0; r < instance.rows; r++) {
      for (let c = 0; c < instance.cols; c++) {
        ctx.circle(coordX(c), coordY(r), 0.35, { fillColor: PDF_COLORS.lightGray });
      }
    }
  }

  const radius = Math.max(1.45, Math.min(step * 0.36, withSolution ? 3.2 : 6.2));

  // Ponts (uniquement en mode solution)
  if (withSolution) {
    const doubleOffset = Math.max(0.55, radius * 0.28);
    const bridgeWidth = Math.max(0.28, step * 0.045);

    for (const e of instance.potentialEdges) {
      const count: number = instance.solution[e.id] ?? 0;
      if (count === 0) continue;
      const ia = instance.islands[e.a];
      const ib = instance.islands[e.b];
      const x1 = coordX(ia.col);
      const y1 = coordY(ia.row);
      const x2 = coordX(ib.col);
      const y2 = coordY(ib.row);

      if (count === 1) {
        ctx.line(x1, y1, x2, y2, { strokeColor: PDF_COLORS.accent, lineWidth: bridgeWidth });
      } else if (e.orientation === 'h') {
        ctx.line(x1, y1 - doubleOffset, x2, y2 - doubleOffset, {
          strokeColor: PDF_COLORS.accent,
          lineWidth: bridgeWidth,
        });
        ctx.line(x1, y1 + doubleOffset, x2, y2 + doubleOffset, {
          strokeColor: PDF_COLORS.accent,
          lineWidth: bridgeWidth,
        });
      } else {
        ctx.line(x1 - doubleOffset, y1, x2 - doubleOffset, y2, {
          strokeColor: PDF_COLORS.accent,
          lineWidth: bridgeWidth,
        });
        ctx.line(x1 + doubleOffset, y1, x2 + doubleOffset, y2, {
          strokeColor: PDF_COLORS.accent,
          lineWidth: bridgeWidth,
        });
      }
    }
  }

  // Cercles des îles
  const fontSizePt = Math.max(4.8, radius * 2.45);
  for (const isl of instance.islands) {
    const cx = coordX(isl.col);
    const cy = coordY(isl.row);
    ctx.circle(cx, cy, radius, {
      fillColor: PDF_COLORS.white,
      strokeColor: PDF_COLORS.black,
      lineWidth: withSolution ? 0.3 : 0.55,
    });
    ctx.centeredText(String(isl.target), cx, cy, {
      fontSize: fontSizePt,
      weight: 'bold',
      color: PDF_COLORS.black,
    });
  }
}

export function renderHashiPuzzlePdf(
  ctx: PdfDrawContext,
  instance: HashiInstance,
  box: PdfRect
): void {
  drawHashiBoard(ctx, instance, box, false);
}

export function renderHashiSolutionPdf(
  ctx: PdfDrawContext,
  instance: HashiInstance,
  box: PdfRect
): void {
  drawHashiBoard(ctx, instance, box, true);
}
