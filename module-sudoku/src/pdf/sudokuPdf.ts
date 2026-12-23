import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import type { SudokuInstance } from '../engine/sudokuEngine';

function drawSudokuGrid(
  ctx: PdfDrawContext,
  instance: SudokuInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const size = Math.min(box.width, box.height);
  const startX = box.x + (box.width - size) / 2;
  const startY = box.y + (box.height - size) / 2;
  const cell = size / 9;

  // Fond blanc propre
  ctx.rect(startX, startY, size, size, { fillColor: PDF_COLORS.white });

  // Légère teinte sur les cases d'indices donnés uniquement dans le rendu solution
  if (withSolution) {
    for (let i = 0; i < 81; i++) {
      if (instance.clues[i] !== 0) {
        const r = Math.floor(i / 9);
        const c = i % 9;
        ctx.rect(startX + c * cell, startY + r * cell, cell, cell, {
          fillColor: PDF_COLORS.veryLightGray,
        });
      }
    }
  }

  // Lignes fines (cases) et épaisses (blocs 3x3)
  const thin = withSolution ? 0.14 : 0.22;
  const thick = withSolution ? 0.45 : 0.72;

  for (let k = 0; k <= 9; k++) {
    const isMajor = k % 3 === 0;
    const lw = isMajor ? thick : thin;
    const color = isMajor ? PDF_COLORS.black : PDF_COLORS.gray;
    // Horizontale
    ctx.line(startX, startY + k * cell, startX + size, startY + k * cell, {
      strokeColor: color,
      lineWidth: lw,
    });
    // Verticale
    ctx.line(startX + k * cell, startY, startX + k * cell, startY + size, {
      strokeColor: color,
      lineWidth: lw,
    });
  }

  // Chiffres
  const fontSizePt = Math.max(6.5, cell * 1.65);
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const clue = instance.clues[i];
    const value = withSolution ? instance.solution[i] : clue;
    if (value === 0) continue;

    const cx = startX + (c + 0.5) * cell;
    const cy = startY + (r + 0.5) * cell;
    const isClue = clue !== 0;

    ctx.centeredText(String(value), cx, cy, {
      fontSize: fontSizePt,
      weight: isClue ? 'bold' : 'regular',
      color: isClue ? PDF_COLORS.black : PDF_COLORS.accent,
    });
  }
}

export function renderSudokuPuzzlePdf(
  ctx: PdfDrawContext,
  instance: SudokuInstance,
  box: PdfRect
): void {
  drawSudokuGrid(ctx, instance, box, false);
}

export function renderSudokuSolutionPdf(
  ctx: PdfDrawContext,
  instance: SudokuInstance,
  box: PdfRect
): void {
  drawSudokuGrid(ctx, instance, box, true);
}
