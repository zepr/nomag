import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import {
  toRoman,
  type CrosswordClueGroup,
  type CrosswordInstance,
} from '../engine/crosswordEngine';

function drawCrosswordGrid(
  ctx: PdfDrawContext,
  instance: CrosswordInstance,
  box: PdfRect,
  withSolution: boolean
): number {
  const axisMargin = withSolution ? 6.5 : 9.0;
  const maxGridW = box.width - axisMargin;
  const maxGridH = box.height - axisMargin;
  const cell = Math.min(maxGridW / instance.cols, maxGridH / instance.rows);

  const gridW = cell * instance.cols;
  const gridH = cell * instance.rows;
  const totalW = axisMargin + gridW;
  const originX = box.x + (box.width - totalW) / 2 + axisMargin;
  const originY = box.y + axisMargin;

  const axisFontPt = withSolution
    ? Math.max(4.4, Math.min(6.4, cell * 0.9))
    : Math.max(6.4, Math.min(10, cell * 0.95));

  // Numérotation traditionnelle : colonnes 1, 2, 3... en haut
  for (let c = 0; c < instance.cols; c++) {
    ctx.centeredText(String(c + 1), originX + (c + 0.5) * cell, originY - axisMargin * 0.45, {
      fontSize: axisFontPt,
      weight: 'bold',
      color: PDF_COLORS.darkGray,
    });
  }

  // Numérotation traditionnelle : lignes I, II, III... à gauche
  for (let r = 0; r < instance.rows; r++) {
    ctx.centeredText(toRoman(r + 1), originX - axisMargin * 0.5, originY + (r + 0.5) * cell, {
      fontSize: axisFontPt,
      weight: 'bold',
      color: PDF_COLORS.darkGray,
    });
  }

  // Cases
  const letterFontPt = Math.max(4.6, cell * 1.55);
  for (let r = 0; r < instance.rows; r++) {
    for (let c = 0; c < instance.cols; c++) {
      const ch = instance.solution[r * instance.cols + c];
      const x = originX + c * cell;
      const y = originY + r * cell;
      if (ch === '#') {
        ctx.rect(x, y, cell, cell, {
          fillColor: PDF_COLORS.black,
          strokeColor: PDF_COLORS.black,
          lineWidth: 0.2,
        });
      } else {
        ctx.rect(x, y, cell, cell, {
          fillColor: PDF_COLORS.white,
          strokeColor: PDF_COLORS.black,
          lineWidth: withSolution ? 0.18 : 0.3,
        });
        if (withSolution) {
          ctx.centeredText(ch, x + cell / 2, y + cell / 2, {
            fontSize: letterFontPt,
            weight: 'bold',
            color: PDF_COLORS.black,
          });
        }
      }
    }
  }

  // Bordure extérieure renforcée
  ctx.rect(originX, originY, gridW, gridH, {
    strokeColor: PDF_COLORS.black,
    lineWidth: withSolution ? 0.35 : 0.6,
  });

  return originY + gridH;
}

function formatGroupLine(group: CrosswordClueGroup): string {
  const joined = group.words.map((w) => w.clue).join(' – ');
  return `${group.label}. ${joined}`;
}

export function renderCrosswordPuzzlePdf(
  ctx: PdfDrawContext,
  instance: CrosswordInstance,
  box: PdfRect
): void {
  // Adapter légèrement la part hauteur grille / définitions pour les grandes grilles 11×11 et 15×15
  const gridHeightRatio = instance.rows >= 15 ? 0.39 : instance.rows >= 11 ? 0.41 : 0.46;
  const gridBox: PdfRect = {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height * gridHeightRatio,
  };
  const gridBottomY = drawCrosswordGrid(ctx, instance, gridBox, false);

  const cluesTop = gridBottomY + 6;
  const cluesAvailH = box.y + box.height - cluesTop;
  const colGap = 7;
  const colW = (box.width - colGap) / 2;

  const hLinesRaw = instance.horizontalGroups.map(formatGroupLine);
  const vLinesRaw = instance.verticalGroups.map(formatGroupLine);

  // Ajustement dynamique de la taille de police pour garantir zéro débordement
  let fontSize = 8.4;
  let lineH = 3.7;
  let itemGap = 0.75;
  for (const candidateSize of [8.8, 8.2, 7.6, 7.0, 6.5, 6.0, 5.5, 5.0, 4.6, 4.3, 4.0]) {
    const candLineH = candidateSize * 0.42;
    const candGap = candidateSize >= 7 ? 0.75 : candidateSize >= 5 ? 0.42 : 0.28;
    const hTotalLines = hLinesRaw.reduce(
      (acc, str) => acc + ctx.wrapLines(str, colW, candidateSize, 'regular').length,
      0
    );
    const vTotalLines = vLinesRaw.reduce(
      (acc, str) => acc + ctx.wrapLines(str, colW, candidateSize, 'regular').length,
      0
    );
    const neededH =
      7 +
      Math.max(hTotalLines, vTotalLines) * candLineH +
      Math.max(hLinesRaw.length, vLinesRaw.length) * candGap;
    fontSize = candidateSize;
    lineH = candLineH;
    itemGap = candGap;
    if (neededH <= cluesAvailH) break;
  }

  // Colonne gauche : HORIZONTALEMENT
  const leftX = box.x;
  ctx.text('HORIZONTALEMENT', leftX, cluesTop, {
    fontSize: 9.5,
    weight: 'bold',
    color: PDF_COLORS.accent,
  });
  ctx.line(leftX, cluesTop + 4.5, leftX + colW, cluesTop + 4.5, {
    strokeColor: PDF_COLORS.accent,
    lineWidth: 0.35,
  });

  let yH = cluesTop + 6.5;
  for (const line of hLinesRaw) {
    if (yH + lineH > box.y + box.height) break;
    const drawn = ctx.wrappedText(line, leftX, yH, colW, lineH, {
      fontSize,
      color: PDF_COLORS.black,
    });
    yH += drawn * lineH + itemGap;
  }

  // Colonne droite : VERTICALEMENT
  const rightX = box.x + colW + colGap;
  ctx.text('VERTICALEMENT', rightX, cluesTop, {
    fontSize: 9.5,
    weight: 'bold',
    color: PDF_COLORS.accent,
  });
  ctx.line(rightX, cluesTop + 4.5, rightX + colW, cluesTop + 4.5, {
    strokeColor: PDF_COLORS.accent,
    lineWidth: 0.35,
  });

  let yV = cluesTop + 6.5;
  for (const line of vLinesRaw) {
    if (yV + lineH > box.y + box.height) break;
    const drawn = ctx.wrappedText(line, rightX, yV, colW, lineH, {
      fontSize,
      color: PDF_COLORS.black,
    });
    yV += drawn * lineH + itemGap;
  }
}

export function renderCrosswordSolutionPdf(
  ctx: PdfDrawContext,
  instance: CrosswordInstance,
  box: PdfRect
): void {
  drawCrosswordGrid(ctx, instance, box, true);
}
