import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import { getStaircaseAxes, isSubgridValid, type LogigrammeInstance } from '../engine/logigrammeEngine';

/**
 * Dessine une page A4 complète de Logigramme :
 * - Titre & histoire du scénario
 * - Grille vectorielle en escalier avec en-têtes verticaux à 90°
 * - Liste numérotée des indices sous la grille (ajustement automatique de taille)
 */
export function renderLogigrammePuzzlePdf(
  ctx: PdfDrawContext,
  instance: LogigrammeInstance,
  box: PdfRect
): void {
  const numCats = instance.categories.length;
  const blocks = numCats - 1;
  const { rowCats, colCats } = getStaircaseAxes(numCats);

  // 1. Titre et mise en situation
  ctx.text(`${instance.title} (${instance.theme})`, box.x, box.y, {
    fontSize: 11,
    weight: 'bold',
    color: PDF_COLORS.accent,
  });
  const storyLines = ctx.wrappedText(instance.story, box.x, box.y + 5.2, box.width, 3.8, {
    fontSize: 8.6,
    color: PDF_COLORS.darkGray,
  });

  const gridTopY = box.y + 7 + storyLines * 3.8;
  const totalCells = blocks * instance.size;
  const isDense = totalCells >= 20;
  const gridMaxH = box.height * (isDense ? 0.58 : 0.56);

  // Dimensions des en-têtes et cellules
  const catBandMm = isDense ? 5.0 : 6.2;
  const leftLabelW = isDense ? 20 : 24;
  const topLabelH = isDense ? 20 : 24;

  const cellByW = (box.width - catBandMm - leftLabelW) / totalCells;
  const cellByH = (gridMaxH - catBandMm - topLabelH) / totalCells;
  const cell = Math.min(8.2, Math.min(cellByW, cellByH));
  const catHeadPt = isDense ? 5.8 : 6.8;

  const gridDataW = totalCells * cell;
  const gridDataH = totalCells * cell;
  const totalW = catBandMm + leftLabelW + gridDataW;
  const startX = box.x + (box.width - totalW) / 2;

  const dataX = startX + catBandMm + leftLabelW;
  const dataY = gridTopY + catBandMm + topLabelH;

  // 2. En-têtes colonnes (catégories + libellés pivotés à 90°)
  for (let cb = 0; cb < blocks; cb++) {
    const cCat = instance.categories[colCats[cb]];
    const bx = dataX + cb * instance.size * cell;
    const bw = instance.size * cell;

    ctx.rect(bx, gridTopY, bw, catBandMm, {
      fillColor: PDF_COLORS.black,
      strokeColor: PDF_COLORS.black,
      lineWidth: 0.35,
    });
    ctx.centeredText(cCat.name.toUpperCase(), bx + bw / 2, gridTopY + catBandMm / 2, {
      fontSize: catHeadPt,
      weight: 'bold',
      color: PDF_COLORS.white,
    });

    for (let c = 0; c < instance.size; c++) {
      const cx = bx + c * cell;
      ctx.rect(cx, gridTopY + catBandMm, cell, topLabelH, {
        fillColor: PDF_COLORS.veryLightGray,
        strokeColor: PDF_COLORS.gray,
        lineWidth: 0.18,
      });
      // Texte vertical orienté vers le haut (+90°)
      ctx.text(cCat.items[c], cx + cell * 0.66, dataY - 1.5, {
        fontSize: Math.min(7.4, cell * 0.95),
        color: PDF_COLORS.black,
        rotateDeg: 90,
      });
    }
    // Bordure forte de bloc colonne
    ctx.rect(bx, gridTopY + catBandMm, bw, topLabelH, {
      strokeColor: PDF_COLORS.black,
      lineWidth: 0.45,
    });
  }

  // 3. En-têtes lignes + sous-grilles en escalier
  for (let rb = 0; rb < blocks; rb++) {
    const rCat = instance.categories[rowCats[rb]];
    const by = dataY + rb * instance.size * cell;
    const bh = instance.size * cell;

    // Bandeau vertical catégorie ligne
    ctx.rect(startX, by, catBandMm, bh, {
      fillColor: PDF_COLORS.black,
      strokeColor: PDF_COLORS.black,
      lineWidth: 0.35,
    });
    const catLabelW = ctx.measureTextWidth(rCat.name.toUpperCase(), catHeadPt, 'bold');
    ctx.text(rCat.name.toUpperCase(), startX + catBandMm * 0.68, by + (bh + catLabelW) / 2, {
      fontSize: catHeadPt,
      weight: 'bold',
      color: PDF_COLORS.white,
      rotateDeg: 90,
    });

    // Libellés des items lignes
    for (let r = 0; r < instance.size; r++) {
      const ry = by + r * cell;
      ctx.rect(startX + catBandMm, ry, leftLabelW, cell, {
        fillColor: PDF_COLORS.veryLightGray,
        strokeColor: PDF_COLORS.gray,
        lineWidth: 0.18,
      });
      ctx.text(rCat.items[r], dataX - 1.5, ry + cell * 0.22, {
        fontSize: Math.min(7.5, cell * 0.95),
        color: PDF_COLORS.black,
        align: 'right',
      });
    }
    ctx.rect(startX + catBandMm, by, leftLabelW, bh, {
      strokeColor: PDF_COLORS.black,
      lineWidth: 0.45,
    });

    // Sous-grilles valides de cette rangée
    for (let cb = 0; cb < blocks; cb++) {
      if (!isSubgridValid(numCats, rb, cb)) continue;
      const bx = dataX + cb * instance.size * cell;
      const bw = instance.size * cell;

      ctx.rect(bx, by, bw, bh, { fillColor: PDF_COLORS.white });
      for (let i = 1; i < instance.size; i++) {
        ctx.line(bx + i * cell, by, bx + i * cell, by + bh, {
          strokeColor: PDF_COLORS.gray,
          lineWidth: 0.18,
        });
        ctx.line(bx, by + i * cell, bx + bw, by + i * cell, {
          strokeColor: PDF_COLORS.gray,
          lineWidth: 0.18,
        });
      }
      ctx.rect(bx, by, bw, bh, {
        strokeColor: PDF_COLORS.black,
        lineWidth: 0.55,
      });
    }
  }

  // 4. Section Indices sous la grille
  const cluesTop = dataY + gridDataH + 7;
  const cluesAvailH = box.y + box.height - cluesTop;

  ctx.text('INDICES', box.x, cluesTop, {
    fontSize: 9.5,
    weight: 'bold',
    color: PDF_COLORS.accent,
  });
  ctx.line(box.x, cluesTop + 4.5, box.x + box.width, cluesTop + 4.5, {
    strokeColor: PDF_COLORS.accent,
    lineWidth: 0.35,
  });

  const clueLinesRaw = instance.clues.map((cl) => `${cl.id}. ${cl.text}`);
  const useTwoCols = clueLinesRaw.length >= 8;
  const colGap = 6;
  const colW = useTwoCols ? (box.width - colGap) / 2 : box.width;
  const mid = useTwoCols ? Math.ceil(clueLinesRaw.length / 2) : clueLinesRaw.length;
  const leftClues = clueLinesRaw.slice(0, mid);
  const rightClues = useTwoCols ? clueLinesRaw.slice(mid) : [];

  let fontSize = 8.4;
  let lineH = 3.6;
  let gap = 1.0;

  for (const cand of [8.6, 8.0, 7.5, 7.0, 6.5, 6.0, 5.5, 5.1, 4.7]) {
    const lh = cand * 0.43;
    const g = cand >= 7 ? 1.0 : cand >= 5.5 ? 0.55 : 0.35;
    const leftCount = leftClues.reduce((s, t) => s + ctx.wrapLines(t, colW, cand, 'regular').length, 0);
    const rightCount = rightClues.reduce((s, t) => s + ctx.wrapLines(t, colW, cand, 'regular').length, 0);
    const maxLines = Math.max(leftCount, rightCount);
    const maxItems = Math.max(leftClues.length, rightClues.length);
    const needed = 7 + maxLines * lh + maxItems * g;
    fontSize = cand;
    lineH = lh;
    gap = g;
    if (needed <= cluesAvailH) break;
  }

  let yL = cluesTop + 6.5;
  for (const line of leftClues) {
    if (yL + lineH > box.y + box.height) break;
    const drawn = ctx.wrappedText(line, box.x, yL, colW, lineH, {
      fontSize,
      color: PDF_COLORS.black,
    });
    yL += drawn * lineH + gap;
  }

  if (useTwoCols) {
    let yR = cluesTop + 6.5;
    const rx = box.x + colW + colGap;
    for (const line of rightClues) {
      if (yR + lineH > box.y + box.height) break;
      const drawn = ctx.wrappedText(line, rx, yR, colW, lineH, {
        fontSize,
        color: PDF_COLORS.black,
      });
      yR += drawn * lineH + gap;
    }
  }
}

/**
 * Dessine la solution au format A6 sous forme de tableau récapitulatif clair et lisible.
 */
export function renderLogigrammeSolutionPdf(
  ctx: PdfDrawContext,
  instance: LogigrammeInstance,
  box: PdfRect
): void {
  const numCats = instance.categories.length;
  const rows = instance.size;

  ctx.text(instance.title, box.x, box.y + 1, {
    fontSize: 7.5,
    weight: 'bold',
    color: PDF_COLORS.accent,
  });

  const tableTop = box.y + 7;
  const colW = box.width / numCats;
  const headerH = 6.5;
  const rowH = Math.min(8.5, (box.height - 10 - headerH) / rows);

  const solHeadPt = numCats >= 5 ? 5.2 : 6.4;
  const solCellPt = numCats >= 5 ? 5.1 : 6.5;

  // En-tête du tableau
  ctx.rect(box.x, tableTop, box.width, headerH, {
    fillColor: PDF_COLORS.black,
    strokeColor: PDF_COLORS.black,
    lineWidth: 0.25,
  });
  for (let c = 0; c < numCats; c++) {
    ctx.centeredText(instance.categories[c].name, box.x + (c + 0.5) * colW, tableTop + headerH / 2, {
      fontSize: solHeadPt,
      weight: 'bold',
      color: PDF_COLORS.white,
    });
  }

  // Lignes de la solution
  for (let r = 0; r < rows; r++) {
    const ry = tableTop + headerH + r * rowH;
    const fill = r % 2 === 0 ? PDF_COLORS.white : PDF_COLORS.veryLightGray;
    ctx.rect(box.x, ry, box.width, rowH, {
      fillColor: fill,
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.2,
    });
    for (let c = 0; c < numCats; c++) {
      const valIdx = instance.solutionRows[r][c];
      const label = instance.categories[c].items[valIdx];
      ctx.centeredText(label, box.x + (c + 0.5) * colW, ry + rowH / 2, {
        fontSize: solCellPt,
        weight: c === 0 ? 'bold' : 'regular',
        color: PDF_COLORS.black,
      });
    }
  }

  // Bordure extérieure et filets verticaux
  const totalTableH = headerH + rows * rowH;
  for (let c = 1; c < numCats; c++) {
    ctx.line(box.x + c * colW, tableTop, box.x + c * colW, tableTop + totalTableH, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.2,
    });
  }
  ctx.rect(box.x, tableTop, box.width, totalTableH, {
    strokeColor: PDF_COLORS.black,
    lineWidth: 0.35,
  });
}
