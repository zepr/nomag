import { PDFDocument, degrees } from 'pdf-lib';
import QRCode from 'qrcode';
import { createSeededRng } from '../rng/seededRng';
import {
  DIFFICULTY_LABELS,
  type Difficulty,
  type GameModule,
  type MagazinePdfExportOptions,
  type ModulePdfExportOptions,
  type PdfDrawContext,
  type PdfRect,
} from '../types/module';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  MM_TO_PT,
  PDF_COLORS,
  createPdfDrawContext,
  loadStandardFonts,
} from './pdfContext';

const FIXED_PDF_DATE = new Date('2026-01-01T00:00:00.000Z');

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function drawPuzzlePageChrome(
  ctx: PdfDrawContext,
  opts: {
    moduleName: string;
    difficulty: Difficulty;
    pageNumber: number;
    totalGamePages: number;
    seedLabel: string;
    brandLabel: string;
  }
): PdfRect {
  const marginX = 14;
  const headerTop = 12;

  // En-tête éditorial
  ctx.text(opts.moduleName.toUpperCase(), marginX, headerTop, {
    fontSize: 16,
    weight: 'bold',
    color: PDF_COLORS.black,
  });

  // Étoiles et libellé difficulté à droite (4 étoiles max)
  const diffText = DIFFICULTY_LABELS[opts.difficulty];
  const starsWidth = 4 * 4.2 + 3 * (4.2 * 0.3);
  const rightX = A4_WIDTH_MM - marginX;
  ctx.drawStars(rightX - starsWidth, headerTop + 0.5, opts.difficulty, 4, 4.2);
  ctx.text(diffText, rightX - starsWidth - 3, headerTop + 1.2, {
    fontSize: 9.5,
    weight: 'regular',
    color: PDF_COLORS.darkGray,
    align: 'right',
  });

  // Filet séparateur d'en-tête
  ctx.line(marginX, headerTop + 9, rightX, headerTop + 9, {
    strokeColor: PDF_COLORS.black,
    lineWidth: 0.45,
  });

  // Pied de page
  const footerY = A4_HEIGHT_MM - 13;
  ctx.line(marginX, footerY - 3, rightX, footerY - 3, {
    strokeColor: PDF_COLORS.lightGray,
    lineWidth: 0.25,
  });

  ctx.text(`${opts.brandLabel}  •  Seed : ${opts.seedLabel}`, marginX, footerY, {
    fontSize: 8,
    color: PDF_COLORS.gray,
  });

  ctx.text(`Page ${opts.pageNumber}`, rightX, footerY, {
    fontSize: 9,
    weight: 'bold',
    color: PDF_COLORS.darkGray,
    align: 'right',
  });

  // Zone utile pour le jeu (en mm)
  return {
    x: marginX,
    y: headerTop + 14,
    width: A4_WIDTH_MM - marginX * 2,
    height: footerY - 8 - (headerTop + 14),
  };
}

interface GeneratedPuzzleEntry {
  pageNumber: number;
  module: GameModule;
  difficulty: Difficulty;
  instance: unknown;
}

function drawSolutionsPages(
  doc: PDFDocument,
  fonts: Awaited<ReturnType<typeof loadStandardFonts>>,
  entries: GeneratedPuzzleEntry[],
  startPageNumber: number,
  brandLabel: string
): void {
  const marginX = 12;
  const headerTop = 12;
  const footerY = A4_HEIGHT_MM - 13;
  const contentTop = headerTop + 11;
  const contentHeight = footerY - 6 - contentTop;
  const contentWidth = A4_WIDTH_MM - marginX * 2;
  const gapX = 8;
  const gapY = 8;
  const quadW = (contentWidth - gapX) / 2;
  const quadH = (contentHeight - gapY) / 2;

  for (let offset = 0; offset < entries.length; offset += 4) {
    const page = doc.addPage([A4_WIDTH_MM * MM_TO_PT, A4_HEIGHT_MM * MM_TO_PT]);
    const ctx = createPdfDrawContext(page, fonts);
    const pdfPageNumber = startPageNumber + Math.floor(offset / 4);

    // En-tête Solutions
    ctx.text('SOLUTIONS', marginX, headerTop, {
      fontSize: 14,
      weight: 'bold',
      color: PDF_COLORS.black,
    });
    const batch = entries.slice(offset, offset + 4);
    const firstGamePage = batch[0].pageNumber;
    const lastGamePage = batch[batch.length - 1].pageNumber;
    const rangeLabel =
      firstGamePage === lastGamePage
        ? `Jeu page ${firstGamePage}`
        : `Jeux pages ${firstGamePage} à ${lastGamePage}`;

    ctx.text(rangeLabel, A4_WIDTH_MM - marginX, headerTop + 1.5, {
      fontSize: 9,
      color: PDF_COLORS.darkGray,
      align: 'right',
    });
    ctx.line(marginX, headerTop + 8, A4_WIDTH_MM - marginX, headerTop + 8, {
      strokeColor: PDF_COLORS.black,
      lineWidth: 0.4,
    });

    // Repères de séparation 2x2 (format A6)
    const midX = marginX + quadW + gapX / 2;
    const midY = contentTop + quadH + gapY / 2;
    ctx.line(midX, contentTop, midX, contentTop + contentHeight, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.2,
      dashArray: [1.5, 1.5],
    });
    ctx.line(marginX, midY, A4_WIDTH_MM - marginX, midY, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.2,
      dashArray: [1.5, 1.5],
    });

    batch.forEach((entry, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const qx = marginX + col * (quadW + gapX);
      const qy = contentTop + row * (quadH + gapY);

      // Cadre léger + bandeau titre de la solution
      ctx.rect(qx, qy, quadW, quadH, {
        strokeColor: PDF_COLORS.lightGray,
        lineWidth: 0.2,
      });

      ctx.text(`Page ${entry.pageNumber} — ${entry.module.name}`, qx + 3, qy + 2.5, {
        fontSize: 8.5,
        weight: 'bold',
        color: PDF_COLORS.black,
      });
      ctx.drawStars(qx + quadW - 18.8, qy + 2.6, entry.difficulty, 4, 3.0);

      ctx.line(qx + 2, qy + 8, qx + quadW - 2, qy + 8, {
        strokeColor: PDF_COLORS.lightGray,
        lineWidth: 0.2,
      });

      const innerBox: PdfRect = {
        x: qx + 3,
        y: qy + 10,
        width: quadW - 6,
        height: quadH - 13,
      };
      entry.module.renderSolutionPdf(ctx, entry.instance, innerBox);
    });

    // Pied de page
    ctx.line(marginX, footerY - 3, A4_WIDTH_MM - marginX, footerY - 3, {
      strokeColor: PDF_COLORS.lightGray,
      lineWidth: 0.25,
    });
    ctx.text(`${brandLabel}  •  Solutions`, marginX, footerY, {
      fontSize: 8,
      color: PDF_COLORS.gray,
    });
    ctx.text(`Page ${pdfPageNumber}`, A4_WIDTH_MM - marginX, footerY, {
      fontSize: 9,
      weight: 'bold',
      color: PDF_COLORS.darkGray,
      align: 'right',
    });
  }
}

/**
 * Exporte N grilles déterministes d'un module unitaire au format A4
 * (suivies de leurs solutions en A6 par 4 sur A4 si includeSolutions = true).
 */
export async function exportModulePdf(
  module: GameModule,
  options: ModulePdfExportOptions
): Promise<Uint8Array> {
  const difficultyList =
    options.difficulties && options.difficulties.length > 0 ? options.difficulties : null;
  const count = difficultyList
    ? difficultyList.length
    : Math.max(1, Math.min(100, Math.floor(options.count)));
  const doc = await PDFDocument.create();
  doc.setTitle(`NoMag — ${module.name}`);
  doc.setAuthor('NoMag');
  doc.setCreator('NoMag PDF Engine');
  doc.setCreationDate(FIXED_PDF_DATE);
  doc.setModificationDate(FIXED_PDF_DATE);

  const fonts = await loadStandardFonts(doc);
  const generated: GeneratedPuzzleEntry[] = [];

  for (let i = 0; i < count; i++) {
    const level: Difficulty = difficultyList ? difficultyList[i] : options.difficulty;
    options.onProgress?.({
      current: i + 1,
      total: count,
      phase: 'generating',
      label: difficultyList
        ? `Génération de la grille ${DIFFICULTY_LABELS[level]} (${i + 1} / ${count})...`
        : `Génération de la grille ${i + 1} / ${count}...`,
    });
    if (i > 0 && (level === 4 || i % 2 === 0)) {
      await yieldToMain();
    }
    const pageRng = createSeededRng(options.seed)
      .fork(module.id)
      .fork(`d${level}`)
      .fork(`idx:${difficultyList ? 0 : i}`);
    const instance = module.generate(pageRng, level);
    const pageNumber = i + 1;
    generated.push({ pageNumber, module, difficulty: level, instance });

    const page = doc.addPage([A4_WIDTH_MM * MM_TO_PT, A4_HEIGHT_MM * MM_TO_PT]);
    const ctx = createPdfDrawContext(page, fonts);
    const box = drawPuzzlePageChrome(ctx, {
      moduleName: module.name,
      difficulty: level,
      pageNumber,
      totalGamePages: count,
      seedLabel: options.seed,
      brandLabel: `NoMag — ${module.name}`,
    });
    module.renderPuzzlePdf(ctx, instance, box);
  }

  if (options.includeSolutions) {
    options.onProgress?.({
      current: count,
      total: count,
      phase: 'rendering',
      label: 'Mise en page des solutions (A6)...',
    });
    drawSolutionsPages(doc, fonts, generated, count + 1, `NoMag — ${module.name}`);
  }

  options.onProgress?.({
    current: count,
    total: count,
    phase: 'saving',
    label: 'Finalisation du fichier PDF...',
  });
  return doc.save();
}

/**
 * Exporte un magazine complet NoMag :
 * - Page de garde A4 avec QR Code vectoriel & chaîne de configuration compacte
 * - N pages de jeux A4 numérotées avec niveau de difficulté (1 à 4 étoiles)
 * - Pages de solutions regroupées par 4 par page A4 dans l'ordre exact des jeux
 */
export async function exportMagazinePdf(options: MagazinePdfExportOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(options.title || 'NoMag Magazine');
  doc.setAuthor('NoMag');
  doc.setCreator('NoMag PDF Engine');
  doc.setCreationDate(FIXED_PDF_DATE);
  doc.setModificationDate(FIXED_PDF_DATE);

  const fonts = await loadStandardFonts(doc);
  const includeSolutions = options.includeSolutions !== false;
  const coverBlackAndWhite = Boolean(options.coverBlackAndWhite);
  const coverFgColor = coverBlackAndWhite ? PDF_COLORS.black : PDF_COLORS.white;

  // 1. Page de garde
  const coverPage = doc.addPage([A4_WIDTH_MM * MM_TO_PT, A4_HEIGHT_MM * MM_TO_PT]);
  const coverCtx = createPdfDrawContext(coverPage, fonts);

  // Fond coloré du thème sur toute la première page (omis en mode noir et blanc)
  if (!coverBlackAndWhite) {
    coverCtx.rect(0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, {
      fillColor: PDF_COLORS.pink,
    });
  }

  // Chargement des ressources graphiques de couverture (logo 1024px + motifs)
  const { getCoverLogoPngBytes, getCoverIconPngBytes } = await import('./coverAssets');
  const [logoBytes, iconBytesList] = await Promise.all([
    getCoverLogoPngBytes(),
    getCoverIconPngBytes(),
  ]);
  const [logoImg, embeddedIcons] = await Promise.all([
    doc.embedPng(logoBytes),
    Promise.all(iconBytesList.map((bytes) => doc.embedPng(bytes))),
  ]);

  // Motifs de fond en transparence (opacité 0.3), positions et rotations aléatoires (déterministes via seed)
  const coverRng = createSeededRng(options.seed).fork('cover-motifs');
  const motifCols = 6;
  const motifRows = 9;
  const motifCount = motifCols * motifRows;
  const cellW = A4_WIDTH_MM / motifCols;
  const cellH = A4_HEIGHT_MM / motifRows;

  const iconPool: number[] = [];
  while (iconPool.length < motifCount) {
    const batch = Array.from({ length: embeddedIcons.length }, (_, idx) => idx);
    iconPool.push(...coverRng.shuffle(batch));
  }

  for (let i = 0; i < motifCount; i++) {
    const col = i % motifCols;
    const row = Math.floor(i / motifCols);
    const sizeMm = 10 + coverRng.next() * 7; // 10..17 mm
    const cxMm = (col + 0.5) * cellW + (coverRng.next() * 2 - 1) * cellW * 0.28;
    const cyMm = (row + 0.5) * cellH + (coverRng.next() * 2 - 1) * cellH * 0.28;
    const angleDeg = coverRng.next() * 360;

    const cxPt = cxMm * MM_TO_PT;
    const cyPt = (A4_HEIGHT_MM - cyMm) * MM_TO_PT;
    const sizePt = sizeMm * MM_TO_PT;
    const half = sizePt / 2;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    coverPage.drawImage(embeddedIcons[iconPool[i]], {
      x: cxPt - half * cos + half * sin,
      y: cyPt - half * sin - half * cos,
      width: sizePt,
      height: sizePt,
      rotate: degrees(angleDeg),
      opacity: 0.3,
    });
  }

  // Logo NoMag (1024x512 -> > 300 dpi à 1/3 de la largeur A4 = 70 mm)
  // Centré horizontalement, positionné à 1/3 de la page en hauteur
  const logoWidthMm = A4_WIDTH_MM / 3;
  const logoHeightMm = logoWidthMm * (logoImg.height / logoImg.width);
  const logoXMm = (A4_WIDTH_MM - logoWidthMm) / 2;
  const logoCenterYMm = A4_HEIGHT_MM / 3;
  const logoTopYMm = logoCenterYMm - logoHeightMm / 2;
  const logoBottomYMm = logoTopYMm + logoHeightMm;

  coverPage.drawImage(logoImg, {
    x: logoXMm * MM_TO_PT,
    y: (A4_HEIGHT_MM - logoBottomYMm) * MM_TO_PT,
    width: logoWidthMm * MM_TO_PT,
    height: logoHeightMm * MM_TO_PT,
  });

  // Informations textuelles (blanches sur fond coloré, noires en mode noir et blanc)
  const titleY = logoBottomYMm + 10;
  coverCtx.centeredText(
    options.title || 'MAGAZINE DE JEUX DE LOGIQUE & DE LETTRES',
    A4_WIDTH_MM / 2,
    titleY,
    {
      fontSize: 14,
      weight: 'bold',
      color: coverFgColor,
    }
  );

  // Bloc métadonnées
  const metaY = titleY + 9;
  const gridCountLabel = `${options.pages.length} ${options.pages.length > 1 ? 'GRILLES' : 'GRILLE'}`;
  coverCtx.centeredText(
    includeSolutions ? `${gridCountLabel}  •  SOLUTIONS INCLUSES` : gridCountLabel,
    A4_WIDTH_MM / 2,
    metaY,
    {
      fontSize: 11,
      weight: 'bold',
      color: coverFgColor,
    }
  );
  coverCtx.centeredText(`Graine (Seed) : ${options.seed}`, A4_WIDTH_MM / 2, metaY + 7, {
    fontSize: 10,
    color: coverFgColor,
  });

  // Sommaire des modules inclus
  const summaryTop = metaY + 15;
  coverCtx.text('AU SOMMAIRE DE CE NUMÉRO', 26, summaryTop, {
    fontSize: 11.5,
    weight: 'bold',
    color: coverFgColor,
  });
  coverCtx.line(26, summaryTop + 6, A4_WIDTH_MM - 26, summaryTop + 6, {
    strokeColor: coverFgColor,
    lineWidth: 0.4,
  });

  const qrSizeMm = 44;
  const qrBoxPadMm = 4;
  const qrBoxSizeMm = qrSizeMm + qrBoxPadMm * 2;
  const qrBoxTopMin = 224;
  const summaryListTop = summaryTop + 10;
  const maxSummaryHeight = Math.max(24, qrBoxTopMin - 5 - summaryListTop);
  const modCount = Math.max(1, options.moduleSummaries.length);
  const rowStep = Math.min(10.5, maxSummaryHeight / modCount);
  const itemFontSize = Math.min(14, Math.max(9.5, rowStep * 1.95));

  let rowY = summaryListTop;
  for (const mod of options.moduleSummaries) {
    coverCtx.text(mod.name, 28, rowY, {
      fontSize: itemFontSize,
      weight: 'bold',
      color: coverFgColor,
    });
    coverCtx.text(String(mod.count), A4_WIDTH_MM - 28, rowY, {
      fontSize: itemFontSize,
      weight: 'bold',
      color: coverFgColor,
      align: 'right',
    });
    rowY += rowStep;
  }

  // Bloc QR Code dans un encart blanc en bas de couverture
  const qrBoxY = Math.max(rowY + 6, qrBoxTopMin);
  const qrBoxX = (A4_WIDTH_MM - qrBoxSizeMm) / 2;

  coverCtx.rect(qrBoxX, qrBoxY, qrBoxSizeMm, qrBoxSizeMm, {
    fillColor: PDF_COLORS.white,
    strokeColor: coverBlackAndWhite ? PDF_COLORS.black : undefined,
    lineWidth: coverBlackAndWhite ? 0.3 : undefined,
  });

  const qrData = QRCode.create(options.qrPayload, { errorCorrectionLevel: 'M' });
  const modulesBool: boolean[] = [];
  for (let r = 0; r < qrData.modules.size; r++) {
    for (let c = 0; c < qrData.modules.size; c++) {
      modulesBool.push(Boolean(qrData.modules.get(r, c)));
    }
  }

  const qrX = qrBoxX + qrBoxPadMm;
  const qrY = qrBoxY + qrBoxPadMm;
  const qrQuietZone = 1;
  const qrTotalCells = qrData.modules.size + qrQuietZone * 2;
  const qrCellMm = qrSizeMm / qrTotalCells;
  for (let r = 0; r < qrData.modules.size; r++) {
    for (let c = 0; c < qrData.modules.size; c++) {
      if (modulesBool[r * qrData.modules.size + c]) {
        coverCtx.rect(
          qrX + (c + qrQuietZone) * qrCellMm,
          qrY + (r + qrQuietZone) * qrCellMm,
          qrCellMm + 0.02,
          qrCellMm + 0.02,
          { fillColor: PDF_COLORS.black }
        );
      }
    }
  }

  coverCtx.centeredText(
    'Scannez pour retrouver la configuration exacte de ce numéro',
    A4_WIDTH_MM / 2,
    qrBoxY + qrBoxSizeMm + 5.5,
    {
      fontSize: 8.5,
      color: coverFgColor,
    }
  );
  coverCtx.centeredText(`Code : ${options.compactCode}`, A4_WIDTH_MM / 2, qrBoxY + qrBoxSizeMm + 11.5, {
    fontSize: 9,
    weight: 'bold',
    color: coverFgColor,
  });

  // 2. Pages de jeux A4
  const masterRng = createSeededRng(options.seed).fork('magazine');
  const generated: GeneratedPuzzleEntry[] = [];
  const total = options.pages.length;

  for (let i = 0; i < total; i++) {
    const plan = options.pages[i];
    options.onProgress?.({
      current: i + 1,
      total,
      phase: 'generating',
      label: `Page ${plan.pageNumber}/${total} : ${plan.module.name}...`,
    });
    if (i > 0 && (plan.difficulty === 4 || i % 2 === 0)) {
      await yieldToMain();
    }

    const pageRng = options.dailyChallenge
      ? createSeededRng(options.seed).fork(plan.module.id).fork(`d${plan.difficulty}`).fork('idx:0')
      : masterRng.fork(plan.seedSalt);
    const instance = plan.module.generate(pageRng, plan.difficulty);
    generated.push({
      pageNumber: plan.pageNumber,
      module: plan.module,
      difficulty: plan.difficulty,
      instance,
    });

    const page = doc.addPage([A4_WIDTH_MM * MM_TO_PT, A4_HEIGHT_MM * MM_TO_PT]);
    const ctx = createPdfDrawContext(page, fonts);
    const box = drawPuzzlePageChrome(ctx, {
      moduleName: plan.module.name,
      difficulty: plan.difficulty,
      pageNumber: plan.pageNumber,
      totalGamePages: total,
      seedLabel: options.seed,
      brandLabel: options.title || 'NoMag Magazine',
    });
    plan.module.renderPuzzlePdf(ctx, instance, box);
  }

  // 3. Pages de solutions (4 par page A4)
  if (includeSolutions) {
    options.onProgress?.({
      current: total,
      total,
      phase: 'rendering',
      label: 'Mise en page des solutions (4 par page A4)...',
    });
    drawSolutionsPages(doc, fonts, generated, total + 1, options.title || 'NoMag Magazine');
  }

  options.onProgress?.({
    current: total,
    total,
    phase: 'saving',
    label: 'Finalisation du magazine PDF...',
  });
  return doc.save();
}

/**
 * Déclenche le téléchargement d'un PDF généré dans le navigateur.
 */
export function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
