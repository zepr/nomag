import {
  PDF_COLORS,
  getThemeHighlightPalette,
  type PdfDrawContext,
  type PdfRect,
} from '@nomag/lib';
import type { MotsMelesInstance } from '../engine/motsMelesEngine';

export function renderMotsMelesPuzzlePdf(
  ctx: PdfDrawContext,
  instance: MotsMelesInstance,
  box: PdfRect
): void {
  const { rows, cols, grid, words, themeLabel } = instance;

  // Sous-titre discret en haut de la zone de jeu
  const headerH = 7;
  ctx.text(
    `Thème : ${themeLabel}  ·  ${words.length} mots à retrouver`,
    box.x,
    box.y + 4.2,
    {
      fontSize: 9.5,
      weight: 'bold',
      color: PDF_COLORS.accent,
    }
  );

  // Calcul de la hauteur réservée à la liste des mots en bas de page
  const listCols = words.length <= 12 ? 3 : 4;
  const listRows = Math.ceil(words.length / listCols);
  const wordRowH = words.length >= 20 ? 5.6 : 6.4;
  const listTitleH = 6.5;
  const listGap = 7;
  const listH = listTitleH + listRows * wordRowH + 3;

  // Grille centrée dans la partie haute
  const gridAvailH = Math.max(40, box.height - headerH - listGap - listH);
  const gridAvailW = box.width - 4;
  const cell = Math.min(gridAvailW / cols, gridAvailH / rows);
  const gridW = cell * cols;
  const gridH = cell * rows;
  const gridX = box.x + (box.width - gridW) / 2;
  const gridY = box.y + headerH + (gridAvailH - gridH) / 2;

  // Fond blanc + quadrillage très discret + cadre extérieur net
  ctx.rect(gridX, gridY, gridW, gridH, {
    fillColor: PDF_COLORS.white,
    strokeColor: PDF_COLORS.black,
    lineWidth: 0.7,
  });

  for (let r = 1; r < rows; r++) {
    const y = gridY + r * cell;
    ctx.line(gridX, y, gridX + gridW, y, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.16,
    });
  }
  for (let c = 1; c < cols; c++) {
    const x = gridX + c * cell;
    ctx.line(x, gridY, x, gridY + gridH, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.16,
    });
  }

  // Lettres majuscules centrées
  const letterFontPt = Math.max(8.0, Math.min(18, cell * 1.62));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = grid[r * cols + c];
      ctx.centeredText(ch, gridX + (c + 0.5) * cell, gridY + (r + 0.5) * cell, {
        fontSize: letterFontPt,
        weight: 'bold',
        color: PDF_COLORS.black,
      });
    }
  }

  // Liste alphabétique des mots à trouver en bas de page
  const listTopY = box.y + box.height - listH;
  ctx.line(box.x, listTopY - 2, box.x + box.width, listTopY - 2, {
    strokeColor: PDF_COLORS.lightGray,
    lineWidth: 0.35,
  });
  ctx.text('MOTS À TROUVER', box.x, listTopY + 3.2, {
    fontSize: 8.5,
    weight: 'bold',
    color: PDF_COLORS.darkGray,
  });

  const colW = box.width / listCols;
  const wordFontPt = words.length >= 20 ? 8.6 : 9.6;
  const checkBoxSize = 2.4;

  words.forEach((w, idx) => {
    const colIdx = Math.floor(idx / listRows);
    const rowIdx = idx % listRows;
    const x = box.x + colIdx * colW;
    const rowTopY = listTopY + listTitleH + rowIdx * wordRowH + 1.2;

    // Petite case à cocher alignée verticalement sur les majuscules pour le jeu papier
    ctx.rect(x + 0.5, rowTopY + 0.15, checkBoxSize, checkBoxSize, {
      strokeColor: PDF_COLORS.gray,
      lineWidth: 0.28,
    });
    ctx.text(w.display, x + checkBoxSize + 2.4, rowTopY, {
      fontSize: wordFontPt,
      weight: 'regular',
      color: PDF_COLORS.black,
    });
  });
}

export function renderMotsMelesSolutionPdf(
  ctx: PdfDrawContext,
  instance: MotsMelesInstance,
  box: PdfRect
): void {
  const { rows, cols, grid, words } = instance;
  const pad = 2.5;
  const availW = box.width - pad * 2;
  const availH = box.height - pad * 2;
  const cell = Math.min(availW / cols, availH / rows);
  const gridW = cell * cols;
  const gridH = cell * rows;
  const startX = box.x + (box.width - gridW) / 2;
  const startY = box.y + (box.height - gridH) / 2;

  // Cadre extérieur léger
  ctx.rect(startX, startY, gridW, gridH, {
    fillColor: PDF_COLORS.white,
    strokeColor: PDF_COLORS.darkGray,
    lineWidth: 0.4,
  });

  // Capsules arrondies translucides pour chaque mot caché
  const solutionPalette = getThemeHighlightPalette();
  for (const w of words) {
    const color = solutionPalette[w.colorIndex % solutionPalette.length].pdf;
    const x1 = startX + (w.col + 0.5) * cell;
    const y1 = startY + (w.row + 0.5) * cell;
    const x2 = startX + (w.col + w.dc * (w.length - 1) + 0.5) * cell;
    const y2 = startY + (w.row + w.dr * (w.length - 1) + 0.5) * cell;

    ctx.line(x1, y1, x2, y2, {
      strokeColor: color,
      lineWidth: cell * 0.72,
      lineCap: 'round',
      opacity: 0.34,
    });
  }

  // Lettres majuscules rendues par-dessus pour une lisibilité parfaite
  const letterPt = Math.max(4.4, Math.min(10.5, cell * 1.52));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.centeredText(
        grid[r * cols + c],
        startX + (c + 0.5) * cell,
        startY + (r + 0.5) * cell,
        {
          fontSize: letterPt,
          weight: 'bold',
          color: PDF_COLORS.black,
        }
      );
    }
  }
}
