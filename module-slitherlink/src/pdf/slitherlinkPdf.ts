import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import {
  hEdgeIndex,
  vEdgeIndex,
  type SlitherlinkInstance,
} from '../engine/slitherlinkEngine';

function drawSlitherlinkGrid(
  ctx: PdfDrawContext,
  instance: SlitherlinkInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const pad = withSolution ? 2.5 : 5;
  const availW = box.width - pad * 2;
  const availH = box.height - pad * 2;
  const cell = Math.min(availW / instance.cols, availH / instance.rows);

  const gridW = cell * instance.cols;
  const gridH = cell * instance.rows;
  const startX = box.x + (box.width - gridW) / 2;
  const startY = box.y + (box.height - gridH) / 2;

  const dotX = (c: number) => startX + c * cell;
  const dotY = (r: number) => startY + r * cell;

  // 1. Guides très discrets en pointillés pour faciliter le tracé au crayon (A4)
  if (!withSolution) {
    const guideW = 0.14;
    for (let r = 0; r <= instance.rows; r++) {
      ctx.line(dotX(0), dotY(r), dotX(instance.cols), dotY(r), {
        strokeColor: PDF_COLORS.lightGray,
        lineWidth: guideW,
        dashArray: [0.8, 1.4],
      });
    }
    for (let c = 0; c <= instance.cols; c++) {
      ctx.line(dotX(c), dotY(0), dotX(c), dotY(instance.rows), {
        strokeColor: PDF_COLORS.lightGray,
        lineWidth: guideW,
        dashArray: [0.8, 1.4],
      });
    }
  }

  // 2. Boucle solution (uniquement en mode solution A6)
  if (withSolution) {
    const fenceW = Math.max(0.42, cell * 0.11);
    for (let r = 0; r <= instance.rows; r++) {
      for (let c = 0; c < instance.cols; c++) {
        if (instance.solutionEdges[hEdgeIndex(r, c, instance.cols)] === 1) {
          ctx.line(dotX(c), dotY(r), dotX(c + 1), dotY(r), {
            strokeColor: PDF_COLORS.accent,
            lineWidth: fenceW,
            lineCap: 'round',
          });
        }
      }
    }
    for (let r = 0; r < instance.rows; r++) {
      for (let c = 0; c <= instance.cols; c++) {
        if (instance.solutionEdges[vEdgeIndex(r, c, instance.rows, instance.cols)] === 1) {
          ctx.line(dotX(c), dotY(r), dotX(c), dotY(r + 1), {
            strokeColor: PDF_COLORS.accent,
            lineWidth: fenceW,
            lineCap: 'round',
          });
        }
      }
    }
  }

  // 3. Points (sommets)
  const dotR = withSolution
    ? Math.max(0.32, Math.min(0.65, cell * 0.08))
    : Math.max(0.65, Math.min(1.15, cell * 0.085));
  for (let r = 0; r <= instance.rows; r++) {
    for (let c = 0; c <= instance.cols; c++) {
      ctx.circle(dotX(c), dotY(r), dotR, { fillColor: PDF_COLORS.black });
    }
  }

  // 4. Chiffres indices centrés dans leurs cases
  const fontPt = withSolution
    ? Math.max(5.0, cell * 1.45)
    : Math.max(8.5, Math.min(20, cell * 1.55));
  for (let r = 0; r < instance.rows; r++) {
    for (let c = 0; c < instance.cols; c++) {
      const clue = instance.clues[r * instance.cols + c];
      if (clue < 0) continue;
      ctx.centeredText(String(clue), dotX(c) + cell / 2, dotY(r) + cell / 2, {
        fontSize: fontPt,
        weight: 'bold',
        color: PDF_COLORS.black,
      });
    }
  }
}

export function renderSlitherlinkPuzzlePdf(
  ctx: PdfDrawContext,
  instance: SlitherlinkInstance,
  box: PdfRect
): void {
  drawSlitherlinkGrid(ctx, instance, box, false);
}

export function renderSlitherlinkSolutionPdf(
  ctx: PdfDrawContext,
  instance: SlitherlinkInstance,
  box: PdfRect
): void {
  drawSlitherlinkGrid(ctx, instance, box, true);
}
