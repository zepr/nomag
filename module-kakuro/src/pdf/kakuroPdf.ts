import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import type { KakuroInstance } from '../engine/kakuroEngine';

function drawKakuroGrid(
  ctx: PdfDrawContext,
  instance: KakuroInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const cell = Math.min(box.width / instance.cols, box.height / instance.rows);
  const gridW = cell * instance.cols;
  const gridH = cell * instance.rows;
  const startX = box.x + (box.width - gridW) / 2;
  const startY = box.y + (box.height - gridH) / 2;

  const clueFontPt = Math.max(4.6, cell * 0.72);
  const digitFontPt = Math.max(6.2, cell * 1.55);

  for (let r = 0; r < instance.rows; r++) {
    for (let c = 0; c < instance.cols; c++) {
      const idx = r * instance.cols + c;
      const cellDef = instance.cells[idx];
      const x = startX + c * cell;
      const y = startY + r * cell;

      if (cellDef.type === 'wall') {
        const hasClue = cellDef.across !== undefined || cellDef.down !== undefined;
        ctx.rect(x, y, cell, cell, {
          fillColor: hasClue ? PDF_COLORS.darkGray : PDF_COLORS.black,
          strokeColor: PDF_COLORS.black,
          lineWidth: withSolution ? 0.18 : 0.3,
        });

        if (hasClue) {
          // Diagonale haut-gauche -> bas-droit
          ctx.line(x, y, x + cell, y + cell, {
            strokeColor: PDF_COLORS.lightGray,
            lineWidth: withSolution ? 0.14 : 0.25,
          });

          if (cellDef.across !== undefined) {
            ctx.centeredText(String(cellDef.across), x + cell * 0.72, y + cell * 0.28, {
              fontSize: clueFontPt,
              weight: 'bold',
              color: PDF_COLORS.white,
            });
          }
          if (cellDef.down !== undefined) {
            ctx.centeredText(String(cellDef.down), x + cell * 0.28, y + cell * 0.73, {
              fontSize: clueFontPt,
              weight: 'bold',
              color: PDF_COLORS.white,
            });
          }
        }
      } else {
        ctx.rect(x, y, cell, cell, {
          fillColor: PDF_COLORS.white,
          strokeColor: PDF_COLORS.black,
          lineWidth: withSolution ? 0.18 : 0.32,
        });

        if (withSolution) {
          ctx.centeredText(String(instance.solution[idx]), x + cell / 2, y + cell / 2, {
            fontSize: digitFontPt,
            weight: 'bold',
            color: PDF_COLORS.accent,
          });
        }
      }
    }
  }

  // Bordure extérieure renforcée
  ctx.rect(startX, startY, gridW, gridH, {
    strokeColor: PDF_COLORS.black,
    lineWidth: withSolution ? 0.4 : 0.7,
  });
}

export function renderKakuroPuzzlePdf(
  ctx: PdfDrawContext,
  instance: KakuroInstance,
  box: PdfRect
): void {
  drawKakuroGrid(ctx, instance, box, false);
}

export function renderKakuroSolutionPdf(
  ctx: PdfDrawContext,
  instance: KakuroInstance,
  box: PdfRect
): void {
  drawKakuroGrid(ctx, instance, box, true);
}
