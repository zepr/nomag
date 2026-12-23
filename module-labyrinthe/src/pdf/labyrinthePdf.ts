import {
  PDF_COLORS,
  hexToPdfColor,
  type PdfDrawContext,
  type PdfRect,
} from '@nomag/lib';
import { getTemplateById, type LabyrintheInstance } from '../engine/labyrintheEngine';
import type { MazeDecorShape, Point2D } from '../types/template';

function renderDecorPdf(
  ctx: PdfDrawContext,
  shapes: readonly MazeDecorShape[],
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number
): void {
  for (const s of shapes) {
    if (s.kind === 'rect') {
      ctx.rect(tx(s.x), ty(s.y), s.w * scale, s.h * scale, {
        fillColor: s.fill ? hexToPdfColor(s.fill) : undefined,
        strokeColor: s.stroke ? hexToPdfColor(s.stroke) : undefined,
        lineWidth: s.strokeWidth ? s.strokeWidth * scale : undefined,
        opacity: s.opacity,
      });
    } else if (s.kind === 'circle') {
      ctx.circle(tx(s.cx), ty(s.cy), s.r * scale, {
        fillColor: s.fill ? hexToPdfColor(s.fill) : undefined,
        strokeColor: s.stroke ? hexToPdfColor(s.stroke) : undefined,
        lineWidth: s.strokeWidth ? s.strokeWidth * scale : undefined,
        opacity: s.opacity,
      });
    } else if (s.kind === 'polygon') {
      ctx.polygon(
        s.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
        {
          fillColor: s.fill ? hexToPdfColor(s.fill) : undefined,
          strokeColor: s.stroke ? hexToPdfColor(s.stroke) : undefined,
          lineWidth: s.strokeWidth ? s.strokeWidth * scale : undefined,
          opacity: s.opacity,
        }
      );
    } else if (s.kind === 'polyline') {
      ctx.polyline(
        s.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
        {
          strokeColor: hexToPdfColor(s.stroke),
          lineWidth: (s.strokeWidth ?? 4) * scale,
          opacity: s.opacity,
          lineCap: 'round',
        }
      );
    }
  }
}

function renderMazeCommon(
  ctx: PdfDrawContext,
  instance: LabyrintheInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const tpl = getTemplateById(instance.templateId);
  const subtitleReserve = withSolution ? 0 : 7;
  const availH = Math.max(20, box.height - subtitleReserve);
  const size = Math.min(box.width, availH);
  const originX = box.x + (box.width - size) / 2;
  const originY = box.y + subtitleReserve + (availH - size) / 2;
  const scale = size / tpl.viewBox;

  const tx = (x: number) => originX + x * scale;
  const ty = (y: number) => originY + y * scale;

  // Sous-titre discret en haut de la page puzzle A4
  if (!withSolution) {
    ctx.centeredText(`${tpl.title} — ${tpl.theme} (${tpl.familyLabel})`, box.x + box.width / 2, box.y + 2.8, {
      fontSize: 9.5,
      weight: 'bold',
      color: PDF_COLORS.darkGray,
    });
  }

  // 1. Décors d'arrière-plan colorés
  renderDecorPdf(ctx, tpl.decorBack, tx, ty, scale);

  // 2. Remplissage coloré des cellules prédécoupées
  const fills = [
    hexToPdfColor(tpl.palette.cellFill),
    hexToPdfColor(tpl.palette.cellAltFill),
    hexToPdfColor(tpl.palette.cellThirdFill),
  ];
  const wallColor = hexToPdfColor(tpl.palette.wallColor);
  const seamWidth = Math.max(0.08, 0.9 * scale);

  for (const cell of tpl.cells) {
    ctx.polygon(
      cell.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
      {
        fillColor: fills[cell.tint] ?? fills[0],
        strokeColor: wallColor,
        lineWidth: seamWidth,
        opacity: 1,
      }
    );
  }

  // Réatténuer visuellement les coutures internes sur les passages ouverts en redessinant
  // un trait fin de la couleur de cellule (garde un rendu fluide de couloirs propres)
  const openSet = new Set(instance.openEdgeIndices);
  for (const idx of instance.openEdgeIndices) {
    const e = tpl.edges[idx];
    const cFill = fills[tpl.cells[e.u]?.tint ?? 0] ?? fills[0];
    ctx.polyline(
      e.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
      {
        strokeColor: cFill,
        lineWidth: Math.max(0.18, 2.2 * scale),
        lineCap: 'round',
      }
    );
  }

  // 3. Murs fermés (arêtes internes non ouvertes) + bordures extérieures (hors portes)
  const baseWallUnits =
    instance.difficulty === 1 ? 7.8 : instance.difficulty === 2 ? 6.6 : instance.difficulty === 3 ? 5.5 : 4.1;
  const wallWidthMm = Math.max(withSolution ? 0.28 : 0.55, baseWallUnits * scale);
  const outerWidthMm = wallWidthMm * 1.18;

  for (let i = 0; i < tpl.edges.length; i++) {
    if (openSet.has(i)) continue;
    const e = tpl.edges[i];
    ctx.polyline(
      e.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
      {
        strokeColor: wallColor,
        lineWidth: wallWidthMm,
        lineCap: 'round',
      }
    );
  }

  for (const w of tpl.outerWalls) {
    if (w.gate) continue;
    ctx.polyline(
      w.pts.map(([px, py]) => ({ x: tx(px), y: ty(py) })),
      {
        strokeColor: wallColor,
        lineWidth: outerWidthMm,
        lineCap: 'round',
      }
    );
  }

  // 4. Décors d'avant-plan (arbres, planètes, abeilles, etc.)
  renderDecorPdf(ctx, tpl.decorFront, tx, ty, scale);

  // 5. Tracé de la solution (pour A6)
  if (withSolution && instance.solutionPath.length >= 2) {
    const pathPts: Point2D[] = [
      tpl.entryMarker,
      ...instance.solutionPath.map((cid): Point2D => [tpl.cells[cid].cx, tpl.cells[cid].cy]),
      ...(tpl.exitAtCenter ? [] : [tpl.exitMarker]),
    ];
    const mapped = pathPts.map(([px, py]) => ({ x: tx(px), y: ty(py) }));
    const solWidth = Math.max(instance.difficulty === 4 ? 0.55 : 0.75, (instance.difficulty === 4 ? 8.2 : 11) * scale);
    // Halo blanc sous le chemin solution pour un contraste maximal sur tous les thèmes
    ctx.polyline(mapped, {
      strokeColor: PDF_COLORS.white,
      lineWidth: solWidth * 1.55,
      lineCap: 'round',
      opacity: 0.9,
    });
    ctx.polyline(mapped, {
      strokeColor: hexToPdfColor(tpl.palette.pathColor),
      lineWidth: solWidth,
      lineCap: 'round',
    });
  }

  // 6. Repères visuels d'entrée (D) et de sortie (A)
  const badgeR = Math.max(withSolution ? 1.8 : 3.4, 24 * scale);
  const badgeFontPt = withSolution ? Math.max(4.8, badgeR * 2.1) : Math.max(8, badgeR * 2.2);
  const [ex, ey] = tpl.entryMarker;
  const [fx, fy] = tpl.exitMarker;

  ctx.circle(tx(ex), ty(ey), badgeR, {
    fillColor: hexToPdfColor(tpl.palette.entryColor),
    strokeColor: PDF_COLORS.white,
    lineWidth: Math.max(0.28, badgeR * 0.16),
  });
  ctx.centeredText('D', tx(ex), ty(ey), {
    fontSize: badgeFontPt,
    weight: 'bold',
    color: PDF_COLORS.white,
  });

  ctx.circle(tx(fx), ty(fy), badgeR, {
    fillColor: hexToPdfColor(tpl.palette.exitColor),
    strokeColor: PDF_COLORS.white,
    lineWidth: Math.max(0.28, badgeR * 0.16),
  });
  ctx.centeredText('A', tx(fx), ty(fy), {
    fontSize: badgeFontPt,
    weight: 'bold',
    color: PDF_COLORS.white,
  });

  // Cadre net autour de l'illustration
  ctx.rect(originX, originY, size, size, {
    strokeColor: PDF_COLORS.darkGray,
    lineWidth: withSolution ? 0.25 : 0.4,
  });
}

export function renderLabyrinthePuzzlePdf(
  ctx: PdfDrawContext,
  instance: LabyrintheInstance,
  box: PdfRect
): void {
  renderMazeCommon(ctx, instance, box, false);
}

export function renderLabyrintheSolutionPdf(
  ctx: PdfDrawContext,
  instance: LabyrintheInstance,
  box: PdfRect
): void {
  renderMazeCommon(ctx, instance, box, true);
}
