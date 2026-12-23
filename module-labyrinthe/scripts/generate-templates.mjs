import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const IMAGES_DIR = path.resolve(DATA_DIR, 'images');

// ---------------------------------------------------------------------------
// Deterministic PRNG (Mulberry32) for reproducible offline template generation
// ---------------------------------------------------------------------------
function makeRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n) => Math.round(n * 10) / 10;
const roundPts = (pts) => pts.map(([x, y]) => [r1(x), r1(y)]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function polyAreaAndCentroid(pts) {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    const cross = x0 * y1 - x1 * y0;
    area2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  const area = area2 / 2;
  if (Math.abs(area) < 1e-6) {
    const mx = pts.reduce((s, p) => s + p[0], 0) / n;
    const my = pts.reduce((s, p) => s + p[1], 0) / n;
    return { area: 0, cx: mx, cy: my };
  }
  return { area: Math.abs(area), cx: cx / (6 * area), cy: cy / (6 * area) };
}

function ensureCCW(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    sum += (x1 - x0) * (y1 + y0);
  }
  return sum > 0 ? [...pts].reverse() : pts;
}

// ---------------------------------------------------------------------------
// Generic polygon-mesh edge extractor with canonical vertex snapping
// ---------------------------------------------------------------------------
function buildMeshFromPolygons(rawPolys, snapEps = 1.4) {
  const canonPts = [];
  const snapPt = ([x, y]) => {
    for (let i = 0; i < canonPts.length; i++) {
      if (Math.hypot(canonPts[i][0] - x, canonPts[i][1] - y) <= snapEps) {
        return i;
      }
    }
    canonPts.push([r1(x), r1(y)]);
    return canonPts.length - 1;
  };

  const cellVertIds = [];
  const cellTints = [];
  for (const item of rawPolys) {
    const ids = [];
    for (const p of item.pts) {
      const vid = snapPt(p);
      if (ids.length === 0 || ids[ids.length - 1] !== vid) {
        ids.push(vid);
      }
    }
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    if (ids.length < 3) continue;
    const pts = ids.map((id) => canonPts[id]);
    const { area } = polyAreaAndCentroid(pts);
    if (area < 120) continue;
    cellVertIds.push(ids);
    cellTints.push(item.tint ?? 0);
  }

  // Map undirected edge key -> list of { cellIdx, a, b }
  const edgeMap = new Map();
  for (let ci = 0; ci < cellVertIds.length; ci++) {
    const ids = cellVertIds[ci];
    for (let k = 0; k < ids.length; k++) {
      const a = ids[k];
      const b = ids[(k + 1) % ids.length];
      if (a === b) continue;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let list = edgeMap.get(key);
      if (!list) {
        list = [];
        edgeMap.set(key, list);
      }
      list.push({ cellIdx: ci, a, b });
    }
  }

  const adj = Array.from({ length: cellVertIds.length }, () => []);
  const rawInternal = [];
  const rawOuter = [];

  for (const entries of edgeMap.values()) {
    if (entries.length === 2) {
      const u = entries[0].cellIdx;
      const v = entries[1].cellIdx;
      if (u === v) continue;
      const pts = [canonPts[entries[0].a], canonPts[entries[0].b]];
      adj[u].push(v);
      adj[v].push(u);
      rawInternal.push({ u, v, pts });
    } else if (entries.length === 1) {
      const e = entries[0];
      rawOuter.push({ cellId: e.cellIdx, pts: [canonPts[e.a], canonPts[e.b]] });
    }
  }

  // Keep largest connected component
  const visited = new Uint8Array(cellVertIds.length);
  let bestComp = [];
  for (let i = 0; i < cellVertIds.length; i++) {
    if (visited[i]) continue;
    const comp = [];
    const q = [i];
    visited[i] = 1;
    while (q.length > 0) {
      const cur = q.shift();
      comp.push(cur);
      for (const nb of adj[cur]) {
        if (!visited[nb]) {
          visited[nb] = 1;
          q.push(nb);
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }

  const remap = new Map();
  bestComp.forEach((oldIdx, newIdx) => remap.set(oldIdx, newIdx));

  const cells = bestComp.map((oldIdx, newIdx) => {
    const pts = ensureCCW(cellVertIds[oldIdx].map((id) => canonPts[id]));
    const { cx, cy } = polyAreaAndCentroid(pts);
    return { id: newIdx, cx: r1(cx), cy: r1(cy), pts, tint: cellTints[oldIdx] };
  });

  const seenPair = new Set();
  const edges = [];
  for (const e of rawInternal) {
    const nu = remap.get(e.u);
    const nv = remap.get(e.v);
    if (nu === undefined || nv === undefined) continue;
    const pk = nu < nv ? `${nu}_${nv}` : `${nv}_${nu}`;
    if (seenPair.has(pk)) continue;
    seenPair.add(pk);
    edges.push({ u: Math.min(nu, nv), v: Math.max(nu, nv), pts: roundPts(e.pts) });
  }

  const outerWalls = [];
  for (const w of rawOuter) {
    const nc = remap.get(w.cellId);
    if (nc === undefined) continue;
    outerWalls.push({ cellId: nc, pts: roundPts(w.pts) });
  }

  return { cells, edges, outerWalls };
}

// ---------------------------------------------------------------------------
// 1. Concentric Polar / Elliptical / Floral / Swirl-Polar Generator
// ---------------------------------------------------------------------------
function buildPolarMesh(opts) {
  const {
    rings, // array of sector counts per ring, e.g. [1, 6, 12, 12, 24]
    maxR = 375,
    rxScale = 1,
    ryScale = 1,
    twist = 0, // radians per ring fraction
    petalAmp = 0,
    petalCount = 8,
    centerY = 500,
    centerX = 500,
    arcSegs = 4,
  } = opts;

  const numRings = rings.length;
  const rStep = maxR / (numRings - 0.15);

  const mapPt = (ringFrac, theta) => {
    const baseR = ringFrac * rStep;
    const petal = 1 + petalAmp * Math.cos(petalCount * theta) * Math.min(1, ringFrac / 1.5);
    const ang = theta + twist * (ringFrac / numRings);
    const x = centerX + Math.cos(ang) * baseR * rxScale * petal;
    const y = centerY + Math.sin(ang) * baseR * ryScale * petal;
    return [r1(x), r1(y)];
  };

  const sampleArc = (ringFrac, a0, a1, segs = arcSegs) => {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push(mapPt(ringFrac, a0 + (a1 - a0) * t));
    }
    return pts;
  };

  const sampleRadial = (r0, r1f, theta, segs = 2) => {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push(mapPt(r0 + (r1f - r0) * t, theta));
    }
    return pts;
  };

  const cells = [];
  const cellIndex = []; // cellIndex[ring][sector] = id
  let idCounter = 0;

  for (let r = 0; r < numRings; r++) {
    const nSec = rings[r];
    cellIndex[r] = [];
    if (r === 0 && nSec === 1) {
      const nextSec = rings[1];
      const poly = [];
      for (let s = 0; s < nextSec; s++) {
        const a0 = (s / nextSec) * Math.PI * 2;
        const a1 = ((s + 1) / nextSec) * Math.PI * 2;
        const arc = sampleArc(0.85, a0, a1, 2);
        for (let k = 0; k < arc.length - 1; k++) poly.push(arc[k]);
      }
      cells.push({
        id: idCounter,
        cx: r1(centerX),
        cy: r1(centerY),
        pts: poly,
        tint: 2,
      });
      cellIndex[0][0] = idCounter++;
    } else {
      const rIn = r === 0 ? 0.35 : r === 1 && rings[0] === 1 ? 0.85 : r - 0.15;
      const rOut = r + 0.85;
      for (let s = 0; s < nSec; s++) {
        const a0 = (s / nSec) * Math.PI * 2;
        const a1 = ((s + 1) / nSec) * Math.PI * 2;
        const innerArc = sampleArc(rIn, a0, a1, arcSegs);
        const rightRad = sampleRadial(rIn, rOut, a1, 2);
        const outerArc = sampleArc(rOut, a1, a0, arcSegs);
        const leftRad = sampleRadial(rOut, rIn, a0, 2);
        const poly = [
          ...innerArc.slice(0, -1),
          ...rightRad.slice(0, -1),
          ...outerArc.slice(0, -1),
          ...leftRad.slice(0, -1),
        ];
        const midPt = mapPt((rIn + rOut) / 2, (a0 + a1) / 2);
        cells.push({
          id: idCounter,
          cx: midPt[0],
          cy: midPt[1],
          pts: poly,
          tint: (r + s) % 2 === 0 ? 0 : 1,
        });
        cellIndex[r][s] = idCounter++;
      }
    }
  }

  const edges = [];
  const outerWalls = [];

  for (let r = 0; r < numRings; r++) {
    const nSec = rings[r];
    if (r === 0 && nSec === 1) {
      // Connections from center to ring 1
      const nNext = rings[1];
      for (let s = 0; s < nNext; s++) {
        const a0 = (s / nNext) * Math.PI * 2;
        const a1 = ((s + 1) / nNext) * Math.PI * 2;
        edges.push({
          u: cellIndex[0][0],
          v: cellIndex[1][s],
          pts: sampleArc(0.85, a0, a1, 3),
        });
      }
      continue;
    }

    const rIn = r === 1 && rings[0] === 1 ? 0.85 : r - 0.15;
    const rOut = r + 0.85;

    // Tangential neighbors within same ring
    for (let s = 0; s < nSec; s++) {
      const nextS = (s + 1) % nSec;
      const theta = ((s + 1) / nSec) * Math.PI * 2;
      edges.push({
        u: cellIndex[r][s],
        v: cellIndex[r][nextS],
        pts: sampleRadial(rIn, rOut, theta, 2),
      });
    }

    // Radial neighbors to outer ring (or outer wall if last ring)
    if (r < numRings - 1) {
      const nNext = rings[r + 1];
      for (let s = 0; s < nSec; s++) {
        const a0 = (s / nSec) * Math.PI * 2;
        const a1 = ((s + 1) / nSec) * Math.PI * 2;
        for (let ns = 0; ns < nNext; ns++) {
          const b0 = (ns / nNext) * Math.PI * 2;
          const b1 = ((ns + 1) / nNext) * Math.PI * 2;
          const lo = Math.max(a0, b0);
          const hi = Math.min(a1, b1);
          if (hi - lo > 1e-5) {
            edges.push({
              u: cellIndex[r][s],
              v: cellIndex[r + 1][ns],
              pts: sampleArc(rOut, lo, hi, Math.max(2, Math.round(((hi - lo) / (a1 - a0)) * arcSegs))),
            });
          }
        }
      }
    } else {
      for (let s = 0; s < nSec; s++) {
        const a0 = (s / nSec) * Math.PI * 2;
        const a1 = ((s + 1) / nSec) * Math.PI * 2;
        outerWalls.push({
          cellId: cellIndex[r][s],
          pts: sampleArc(rOut, a0, a1, arcSegs),
        });
      }
    }
  }

  return { cells, edges, outerWalls };
}

// ---------------------------------------------------------------------------
// 2. Hexagonal Mesh Clipped to Thematic Silhouette
// ---------------------------------------------------------------------------
function buildHexMesh({ radius, maskFn, pointy = true, centerX = 500, centerY = 500 }) {
  const rawPolys = [];
  const range = Math.ceil(420 / radius) + 2;
  for (let q = -range; q <= range; q++) {
    for (let r = -range; r <= range; r++) {
      let cx, cy;
      if (pointy) {
        cx = centerX + radius * Math.sqrt(3) * (q + r / 2);
        cy = centerY + radius * 1.5 * r;
      } else {
        cx = centerX + radius * 1.5 * q;
        cy = centerY + radius * Math.sqrt(3) * (r + q / 2);
      }
      if (!maskFn(cx, cy)) continue;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const ang = ((pointy ? 60 * k - 30 : 60 * k) * Math.PI) / 180;
        pts.push([cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)]);
      }
      const tint = (((q - r) % 3) + 3) % 3;
      rawPolys.push({ pts, tint });
    }
  }
  return buildMeshFromPolygons(rawPolys, 1.5);
}

// ---------------------------------------------------------------------------
// 3. Triangular / Delta Mesh Clipped to Thematic Silhouette
// ---------------------------------------------------------------------------
function buildTriMesh({ side, maskFn, centerX = 500, centerY = 500 }) {
  const h = (side * Math.sqrt(3)) / 2;
  const cols = Math.ceil(900 / (side / 2)) + 4;
  const rows = Math.ceil(900 / h) + 4;
  const startX = centerX - Math.floor(cols / 2) * (side / 2);
  const startY = centerY - Math.floor(rows / 2) * h;

  const rawPolys = [];
  for (let row = 0; row < rows; row++) {
    const y0 = startY + row * h;
    const y1 = y0 + h;
    for (let col = 0; col < cols; col++) {
      const x = startX + col * (side / 2);
      const up = (row + col) % 2 === 0;
      const pts = up
        ? [
            [x, y1],
            [x + side, y1],
            [x + side / 2, y0],
          ]
        : [
            [x, y0],
            [x + side, y0],
            [x + side / 2, y1],
          ];
      const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
      const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      if (!maskFn(cx, cy)) continue;
      rawPolys.push({ pts, tint: up ? 0 : 1 });
    }
  }
  return buildMeshFromPolygons(rawPolys, 1.5);
}

// ---------------------------------------------------------------------------
// 4. Cairo Pentagonal Tiling Clipped to Thematic Silhouette
// ---------------------------------------------------------------------------
function buildCairoMesh({ tileSize, maskFn, centerX = 500, centerY = 500, d = 0.27 }) {
  const half = Math.ceil(450 / tileSize) + 2;
  const rawPolys = [];

  const toWorld = (gx, gy) => [centerX + gx * tileSize, centerY + gy * tileSize];

  for (let tx = -half; tx <= half; tx++) {
    for (let ty = -half; ty <= half; ty++) {
      if ((((tx + ty) % 2) + 2) % 2 !== 0) continue; // Only even tiles own the 4 pentagons
      const L = toWorld(tx + d, ty + 0.5);
      const R = toWorld(tx + 1 - d, ty + 0.5);
      const C00 = toWorld(tx, ty);
      const C10 = toWorld(tx + 1, ty);
      const C11 = toWorld(tx + 1, ty + 1);
      const C01 = toWorld(tx, ty + 1);

      const pentas = [
        // Right pentagon
        {
          pts: [R, C10, toWorld(tx + 1.5, ty + d), toWorld(tx + 1.5, ty + 1 - d), C11],
          tint: 0,
        },
        // Left pentagon
        {
          pts: [L, C01, toWorld(tx - 0.5, ty + 1 - d), toWorld(tx - 0.5, ty + d), C00],
          tint: 1,
        },
        // Top pentagon
        {
          pts: [L, C00, toWorld(tx + 0.5, ty - d), C10, R],
          tint: 2,
        },
        // Bottom pentagon
        {
          pts: [R, C11, toWorld(tx + 0.5, ty + 1 + d), C01, L],
          tint: 0,
        },
      ];

      for (const p of pentas) {
        const { cx, cy } = polyAreaAndCentroid(p.pts);
        if (maskFn(cx, cy)) {
          rawPolys.push(p);
        }
      }
    }
  }
  return buildMeshFromPolygons(rawPolys, 1.5);
}

// ---------------------------------------------------------------------------
// 5. Warped Curvilinear Non-Square Mesh
// ---------------------------------------------------------------------------
function buildWarpedMesh({ cols, rows, warpFn, maskGridFn, segs = 3 }) {
  const sampleEdge = (u0, v0, u1, v1) => {
    const pts = [];
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const [x, y] = warpFn(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
      pts.push([r1(x), r1(y)]);
    }
    return pts;
  };

  const gridId = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  const rawCells = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const v0 = r / rows;
      const v1 = (r + 1) / rows;
      if (maskGridFn && !maskGridFn(c, r, cols, rows)) continue;
      const top = sampleEdge(u0, v0, u1, v0);
      const right = sampleEdge(u1, v0, u1, v1);
      const bottom = sampleEdge(u1, v1, u0, v1);
      const left = sampleEdge(u0, v1, u0, v0);
      const pts = [
        ...top.slice(0, -1),
        ...right.slice(0, -1),
        ...bottom.slice(0, -1),
        ...left.slice(0, -1),
      ];
      const mid = warpFn((u0 + u1) / 2, (v0 + v1) / 2);
      gridId[r][c] = rawCells.length;
      rawCells.push({
        id: rawCells.length,
        cx: r1(mid[0]),
        cy: r1(mid[1]),
        pts,
        tint: (r + c) % 3,
      });
    }
  }

  const adj = Array.from({ length: rawCells.length }, () => []);
  const rawEdges = [];
  const rawOuter = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = gridId[r][c];
      if (id === -1) continue;
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const v0 = r / rows;
      const v1 = (r + 1) / rows;

      // Top
      if (r === 0 || gridId[r - 1][c] === -1) {
        rawOuter.push({ cellId: id, pts: sampleEdge(u0, v0, u1, v0) });
      }
      // Left
      if (c === 0 || gridId[r][c - 1] === -1) {
        rawOuter.push({ cellId: id, pts: sampleEdge(u0, v0, u0, v1) });
      }
      // Right
      if (c + 1 < cols && gridId[r][c + 1] !== -1) {
        const nb = gridId[r][c + 1];
        adj[id].push(nb);
        adj[nb].push(id);
        rawEdges.push({ u: id, v: nb, pts: sampleEdge(u1, v0, u1, v1) });
      } else {
        rawOuter.push({ cellId: id, pts: sampleEdge(u1, v0, u1, v1) });
      }
      // Bottom
      if (r + 1 < rows && gridId[r + 1][c] !== -1) {
        const nb = gridId[r + 1][c];
        adj[id].push(nb);
        adj[nb].push(id);
        rawEdges.push({ u: id, v: nb, pts: sampleEdge(u0, v1, u1, v1) });
      } else {
        rawOuter.push({ cellId: id, pts: sampleEdge(u0, v1, u1, v1) });
      }
    }
  }

  // Keep largest connected component
  const visited = new Uint8Array(rawCells.length);
  let best = [];
  for (let i = 0; i < rawCells.length; i++) {
    if (visited[i]) continue;
    const comp = [];
    const q = [i];
    visited[i] = 1;
    while (q.length) {
      const cur = q.shift();
      comp.push(cur);
      for (const nb of adj[cur]) {
        if (!visited[nb]) {
          visited[nb] = 1;
          q.push(nb);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }

  const remap = new Map();
  best.forEach((oldId, newId) => remap.set(oldId, newId));
  const cells = best.map((oldId, newId) => ({ ...rawCells[oldId], id: newId }));
  const edges = rawEdges
    .filter((e) => remap.has(e.u) && remap.has(e.v))
    .map((e) => ({ u: remap.get(e.u), v: remap.get(e.v), pts: e.pts }));
  const outerWalls = rawOuter
    .filter((w) => remap.has(w.cellId))
    .map((w) => ({ cellId: remap.get(w.cellId), pts: w.pts }));

  return { cells, edges, outerWalls };
}

// ---------------------------------------------------------------------------
// 6. Relaxed Voronoi Organic Cellular Mesh (Sutherland-Hodgman Exact Clipping)
// ---------------------------------------------------------------------------
function clipPolygonHalfPlane(poly, ax, ay, nx, ny) {
  // Keep points p where (p - a) . n <= 0
  if (poly.length === 0) return [];
  const out = [];
  const evalPt = (p) => (p[0] - ax) * nx + (p[1] - ay) * ny;
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % poly.length];
    const dCur = evalPt(cur);
    const dNxt = evalPt(nxt);
    const inCur = dCur <= 1e-7;
    const inNxt = dNxt <= 1e-7;
    if (inCur && inNxt) {
      out.push(nxt);
    } else if (inCur && !inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + (nxt[0] - cur[0]) * t, cur[1] + (nxt[1] - cur[1]) * t]);
    } else if (!inCur && inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + (nxt[0] - cur[0]) * t, cur[1] + (nxt[1] - cur[1]) * t]);
      out.push(nxt);
    }
  }
  return out;
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function buildVoronoiMesh({ seedKey, siteCount, boundaryPoly, relaxIters = 5 }) {
  const rng = makeRng(seedKey);
  const xs = boundaryPoly.map((p) => p[0]);
  const ys = boundaryPoly.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  // Sample initial well-spaced sites inside boundaryPoly
  const sites = [];
  let attempts = 0;
  while (sites.length < siteCount && attempts < siteCount * 80) {
    attempts++;
    const x = minX + rng() * (maxX - minX);
    const y = minY + rng() * (maxY - minY);
    if (pointInPoly(x, y, boundaryPoly)) {
      sites.push([x, y]);
    }
  }

  // Compute Voronoi cells via clipping against convex/near-convex boundary + bisectors
  // Note: Sutherland-Hodgman works best on convex boundaries, so we clip a bounding box
  // first against all site bisectors (exact Voronoi cell), THEN filter sites whose centroid
  // lies inside boundaryPoly (or clip against convex hull/boundary)!
  const bbox = [
    [minX - 40, minY - 40],
    [maxX + 40, minY - 40],
    [maxX + 40, maxY + 40],
    [minX - 40, maxY + 40],
  ];

  const isConvexBoundary = (() => {
    let sign = 0;
    const n = boundaryPoly.length;
    for (let i = 0; i < n; i++) {
      const p0 = boundaryPoly[i];
      const p1 = boundaryPoly[(i + 1) % n];
      const p2 = boundaryPoly[(i + 2) % n];
      const cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
      if (Math.abs(cross) > 1e-4) {
        const s = cross > 0 ? 1 : -1;
        if (sign === 0) sign = s;
        else if (sign !== s) return false;
      }
    }
    return true;
  })();

  const computeCells = (curSites) => {
    const basePoly = isConvexBoundary ? ensureCCW(boundaryPoly) : bbox;
    return curSites.map((s, i) => {
      let poly = basePoly;
      for (let j = 0; j < curSites.length; j++) {
        if (i === j) continue;
        const o = curSites[j];
        const mx = (s[0] + o[0]) / 2;
        const my = (s[1] + o[1]) / 2;
        const nx = o[0] - s[0];
        const ny = o[1] - s[1];
        poly = clipPolygonHalfPlane(poly, mx, my, nx, ny);
        if (poly.length < 3) break;
      }
      return poly;
    });
  };

  for (let iter = 0; iter < relaxIters; iter++) {
    const polys = computeCells(sites);
    for (let i = 0; i < sites.length; i++) {
      if (polys[i].length < 3) continue;
      const { cx, cy } = polyAreaAndCentroid(polys[i]);
      if (pointInPoly(cx, cy, boundaryPoly)) {
        sites[i] = [cx, cy];
      }
    }
  }

  const finalPolys = computeCells(sites);
  const rawPolys = [];
  for (let i = 0; i < finalPolys.length; i++) {
    const poly = finalPolys[i];
    if (poly.length < 3) continue;
    const { cx, cy } = polyAreaAndCentroid(poly);
    if (!isConvexBoundary && !pointInPoly(cx, cy, boundaryPoly)) continue;
    // Remove ultra-short edges (< 4 units)
    const cleaned = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k];
      if (cleaned.length === 0 || dist(cleaned[cleaned.length - 1], p) >= 4) {
        cleaned.push(p);
      }
    }
    if (cleaned.length > 2 && dist(cleaned[0], cleaned[cleaned.length - 1]) < 4) {
      cleaned.pop();
    }
    if (cleaned.length < 3) continue;
    rawPolys.push({ pts: cleaned, tint: i % 3 });
  }

  return buildMeshFromPolygons(rawPolys, 3.5);
}

// ---------------------------------------------------------------------------
// Boundary polygon helpers (for Voronoi / Masks)
// ---------------------------------------------------------------------------
function makeRegularPoly(cx, cy, rx, ry, n, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry)]);
  }
  return pts;
}

function makeOrganicCurvePoly(cx, cy, n, radiusFn) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [rx, ry] = radiusFn(a);
    pts.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry)]);
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Entry / Exit Gate Placement
// ---------------------------------------------------------------------------
function attachEntryAndExit(mesh, { exitAtCenter, entryTarget, exitTarget }) {
  const { cells, edges, outerWalls } = mesh;

  // Map cellId -> its outerWall indices
  const cellOuter = new Map();
  outerWalls.forEach((w, idx) => {
    let arr = cellOuter.get(w.cellId);
    if (!arr) {
      arr = [];
      cellOuter.set(w.cellId, arr);
    }
    arr.push(idx);
  });

  const boundaryCells = cells.filter((c) => (cellOuter.get(c.id)?.length ?? 0) > 0);

  const pickClosestCell = (pool, target, excludeId = -1) => {
    let best = pool[0];
    let bestD = Infinity;
    for (const c of pool) {
      if (c.id === excludeId) continue;
      const d = Math.hypot(c.cx - target[0], c.cy - target[1]);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  };

  const entryCellObj = pickClosestCell(boundaryCells, entryTarget);
  const exitCellObj = exitAtCenter
    ? pickClosestCell(cells, [500, 500], entryCellObj.id)
    : pickClosestCell(boundaryCells, exitTarget, entryCellObj.id);

  // Pick best outer wall for gate (closest midpoint to target, longest if tie)
  const markGate = (cellObj, target, gateType) => {
    const wallIdxs = cellOuter.get(cellObj.id) ?? [];
    let bestIdx = wallIdxs[0];
    let bestScore = Infinity;
    for (const wi of wallIdxs) {
      const pts = outerWalls[wi].pts;
      const mid = pts[Math.floor(pts.length / 2)];
      const d = Math.hypot(mid[0] - target[0], mid[1] - target[1]);
      if (d < bestScore) {
        bestScore = d;
        bestIdx = wi;
      }
    }
    if (bestIdx === undefined) return [cellObj.cx, cellObj.cy];
    outerWalls[bestIdx].gate = gateType;
    const pts = outerWalls[bestIdx].pts;
    const pStart = pts[0];
    const pEnd = pts[pts.length - 1];
    const mid = [(pStart[0] + pEnd[0]) / 2, (pStart[1] + pEnd[1]) / 2];
    const vx = mid[0] - cellObj.cx;
    const vy = mid[1] - cellObj.cy;
    const len = Math.hypot(vx, vy) || 1;
    const mx = Math.max(48, Math.min(952, mid[0] + (vx / len) * 42));
    const my = Math.max(48, Math.min(952, mid[1] + (vy / len) * 42));
    return [r1(mx), r1(my)];
  };

  const entryMarker = markGate(entryCellObj, entryTarget, 'entry');
  const exitMarker = exitAtCenter
    ? [exitCellObj.cx, exitCellObj.cy]
    : markGate(exitCellObj, exitTarget, 'exit');

  return {
    cells,
    edges,
    outerWalls,
    entryCell: entryCellObj.id,
    exitCell: exitCellObj.id,
    entryMarker,
    exitMarker,
    exitAtCenter: Boolean(exitAtCenter),
  };
}

// ---------------------------------------------------------------------------
// Rich Colorful Thematic Illustration Helpers
// ---------------------------------------------------------------------------
function makeStarPoly(cx, cy, rOuter, rInner, points = 5, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push([r1(cx + Math.cos(a) * r), r1(cy + Math.sin(a) * r)]);
  }
  return pts;
}

function makeDecorBase(palette) {
  return [
    { kind: 'rect', x: 0, y: 0, w: 1000, h: 1000, fill: palette.bg },
    {
      kind: 'rect',
      x: 24,
      y: 24,
      w: 952,
      h: 952,
      stroke: palette.bgAccent,
      strokeWidth: 4,
      opacity: 0.7,
    },
  ];
}

function addCornerStars(shapes, palette, count = 14, seedStr = 'stars') {
  const rng = makeRng(seedStr);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.25;
    const distR = 425 + rng() * 65;
    const x = Math.max(44, Math.min(956, 500 + Math.cos(angle) * distR));
    const y = Math.max(44, Math.min(956, 500 + Math.sin(angle) * distR));
    const size = 7 + rng() * 9;
    shapes.push({
      kind: 'polygon',
      pts: makeStarPoly(x, y, size, size * 0.42, 4),
      fill: i % 2 === 0 ? palette.decorPrimary : palette.decorSecondary,
      opacity: 0.85,
    });
  }
}

function addFloralPetals(shapes, palette, nPetals = 16, rIn = 355, rOut = 455) {
  for (let i = 0; i < nPetals; i++) {
    const a0 = (i / nPetals) * Math.PI * 2;
    const aMid = ((i + 0.5) / nPetals) * Math.PI * 2;
    const a1 = ((i + 1) / nPetals) * Math.PI * 2;
    const pts = [
      [r1(500 + Math.cos(a0) * rIn), r1(500 + Math.sin(a0) * rIn)],
      [r1(500 + Math.cos(aMid - 0.08) * (rOut - 18)), r1(500 + Math.sin(aMid - 0.08) * (rOut - 18))],
      [r1(500 + Math.cos(aMid) * rOut), r1(500 + Math.sin(aMid) * rOut)],
      [r1(500 + Math.cos(aMid + 0.08) * (rOut - 18)), r1(500 + Math.sin(aMid + 0.08) * (rOut - 18))],
      [r1(500 + Math.cos(a1) * rIn), r1(500 + Math.sin(a1) * rIn)],
    ];
    shapes.push({
      kind: 'polygon',
      pts,
      fill: i % 2 === 0 ? palette.decorPrimary : palette.decorSecondary,
      stroke: palette.wallColor,
      strokeWidth: 2,
      opacity: 0.9,
    });
  }
}

function addWavesBackdrop(shapes, palette) {
  for (let band = 0; band < 4; band++) {
    const yBase = 160 + band * 230;
    const pts = [[0, 1000], [0, yBase]];
    for (let x = 0; x <= 1000; x += 50) {
      const y = yBase + Math.sin((x / 1000) * Math.PI * 4 + band * 1.1) * 28;
      pts.push([x, r1(y)]);
    }
    pts.push([1000, 1000]);
    shapes.push({
      kind: 'polygon',
      pts,
      fill: band % 2 === 0 ? palette.bgAccent : palette.decorSecondary,
      opacity: 0.22 + band * 0.05,
    });
  }
}

function addPineTree(shapes, x, y, scale, fill, trunk) {
  shapes.push({
    kind: 'rect',
    x: r1(x - 5 * scale),
    y: r1(y),
    w: r1(10 * scale),
    h: r1(20 * scale),
    fill: trunk,
  });
  shapes.push({
    kind: 'polygon',
    pts: [
      [r1(x), r1(y - 52 * scale)],
      [r1(x - 26 * scale), r1(y - 10 * scale)],
      [r1(x + 26 * scale), r1(y - 10 * scale)],
    ],
    fill,
  });
  shapes.push({
    kind: 'polygon',
    pts: [
      [r1(x), r1(y - 35 * scale)],
      [r1(x - 32 * scale), r1(y + 4 * scale)],
      [r1(x + 32 * scale), r1(y + 4 * scale)],
    ],
    fill,
  });
}

function addPalmTree(shapes, x, y, scale, leafColor, trunkColor) {
  shapes.push({
    kind: 'polygon',
    pts: [
      [r1(x - 6 * scale), r1(y + 48 * scale)],
      [r1(x + 6 * scale), r1(y + 48 * scale)],
      [r1(x + 3 * scale), r1(y)],
      [r1(x - 3 * scale), r1(y)],
    ],
    fill: trunkColor,
  });
  const angles = [-2.6, -2.0, -1.1, -0.5, 0.2];
  for (const a of angles) {
    shapes.push({
      kind: 'polygon',
      pts: [
        [r1(x), r1(y)],
        [r1(x + Math.cos(a) * 26 * scale), r1(y + Math.sin(a) * 20 * scale - 8 * scale)],
        [r1(x + Math.cos(a) * 44 * scale), r1(y + Math.sin(a) * 24 * scale + 6 * scale)],
        [r1(x + Math.cos(a) * 20 * scale), r1(y + Math.sin(a) * 10 * scale + 4 * scale)],
      ],
      fill: leafColor,
    });
  }
}

function addCompassPoints(shapes, palette) {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const longR = i % 2 === 0 ? 470 : 435;
    const baseR = 370;
    const da = 0.09;
    shapes.push({
      kind: 'polygon',
      pts: [
        [r1(500 + Math.cos(a) * longR), r1(500 + Math.sin(a) * longR)],
        [r1(500 + Math.cos(a - da) * baseR), r1(500 + Math.sin(a - da) * baseR)],
        [r1(500 + Math.cos(a + da) * baseR), r1(500 + Math.sin(a + da) * baseR)],
      ],
      fill: i % 2 === 0 ? palette.decorPrimary : palette.decorSecondary,
      stroke: palette.wallColor,
      strokeWidth: 2,
    });
  }
}

function addBubbles(shapes, palette, seedStr) {
  const rng = makeRng(seedStr);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rng() * 0.2;
    const rad = 415 + rng() * 65;
    const cx = Math.max(46, Math.min(954, 500 + Math.cos(a) * rad));
    const cy = Math.max(46, Math.min(954, 500 + Math.sin(a) * rad));
    const r = 8 + rng() * 14;
    shapes.push({
      kind: 'circle',
      cx: r1(cx),
      cy: r1(cy),
      r: r1(r),
      fill: i % 2 === 0 ? palette.decorSecondary : '#ffffff',
      stroke: palette.decorPrimary,
      strokeWidth: 2,
      opacity: 0.6,
    });
  }
}

function addBlossoms(shapes, palette, seedStr) {
  const rng = makeRng(seedStr);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const rad = 435 + rng() * 40;
    const cx = Math.max(55, Math.min(945, 500 + Math.cos(a) * rad));
    const cy = Math.max(55, Math.min(945, 500 + Math.sin(a) * rad));
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      shapes.push({
        kind: 'circle',
        cx: r1(cx + Math.cos(pa) * 9),
        cy: r1(cy + Math.sin(pa) * 9),
        r: 7,
        fill: palette.decorPrimary,
        opacity: 0.85,
      });
    }
    shapes.push({ kind: 'circle', cx: r1(cx), cy: r1(cy), r: 4.5, fill: palette.decorSecondary });
  }
}

// ---------------------------------------------------------------------------
// 36 Thematic Template Specifications (12 Facile + 12 Intermédiaire + 12 Difficile)
// ---------------------------------------------------------------------------
const FAMILY_LABELS = {
  polar: 'Concentrique',
  ellipse: 'Elliptique',
  'swirl-polar': 'Spirale',
  hex: 'Hexagonal',
  tri: 'Triangulaire',
  warped: 'Déformé',
  voronoi: 'Organique (Voronoï)',
  cairo: 'Pentagonal (Caire)',
};

const SPECS = [
  // =========================================================================
  // NIVEAU 1 — FACILE (12 modèles, ~34..54 cellules)
  // =========================================================================
  {
    id: 'facile-01-soleil',
    title: 'Système solaire',
    theme: 'Espace & planètes',
    family: 'polar',
    difficulty: 1,
    palette: {
      bg: '#16203a',
      bgAccent: '#334e8c',
      cellFill: '#eef4ff',
      cellAltFill: '#dde9ff',
      cellThirdFill: '#fde68a',
      wallColor: '#1e293b',
      pathColor: '#ea580c',
      entryColor: '#10b981',
      exitColor: '#f59e0b',
      decorPrimary: '#fbbf24',
      decorSecondary: '#60a5fa',
    },
    buildMesh: () => buildPolarMesh({ rings: [1, 6, 12, 12, 12], maxR: 355 }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 410, stroke: pal.bgAccent, strokeWidth: 3, opacity: 0.5 });
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 455, stroke: pal.bgAccent, strokeWidth: 2, opacity: 0.35 });
      addCornerStars(back, pal, 18, 'soleil');
      const front = [
        { kind: 'circle', cx: 120, cy: 130, r: 28, fill: '#f97316', stroke: '#fde68a', strokeWidth: 3 },
        { kind: 'circle', cx: 880, cy: 145, r: 22, fill: '#38bdf8', stroke: '#e0f2fe', strokeWidth: 3 },
        { kind: 'circle', cx: 885, cy: 860, r: 26, fill: '#a78bfa', stroke: '#ede9fe', strokeWidth: 3 },
        { kind: 'circle', cx: 115, cy: 850, r: 18, fill: '#34d399' },
      ];
      return { back, front };
    },
  },
  {
    id: 'facile-02-ruche',
    title: 'Ruche dorée',
    theme: 'Abeilles & miel',
    family: 'hex',
    difficulty: 1,
    palette: {
      bg: '#fef9e7',
      bgAccent: '#f59e0b',
      cellFill: '#fffbeb',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#fde68a',
      wallColor: '#78350f',
      pathColor: '#d97706',
      entryColor: '#16a34a',
      exitColor: '#dc2626',
      decorPrimary: '#fbbf24',
      decorSecondary: '#f97316',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 62,
        maskFn: (x, y) => Math.hypot(x - 500, y - 500) < 350,
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [120, 500], exitTarget: [880, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: makeRegularPoly(500, 500, 425, 425, 6, Math.PI / 6),
        fill: '#fde68a',
        opacity: 0.35,
      });
      addBlossoms(back, { decorPrimary: '#f472b6', decorSecondary: '#facc15' }, 'ruche');
      const front = [
        // Stylized golden bee icons
        { kind: 'circle', cx: 120, cy: 140, r: 18, fill: '#facc15', stroke: '#78350f', strokeWidth: 3 },
        { kind: 'circle', cx: 106, cy: 126, r: 10, fill: '#ffffff', opacity: 0.85 },
        { kind: 'circle', cx: 885, cy: 845, r: 18, fill: '#facc15', stroke: '#78350f', strokeWidth: 3 },
        { kind: 'circle', cx: 899, cy: 830, r: 10, fill: '#ffffff', opacity: 0.85 },
      ];
      return { back, front };
    },
  },
  {
    id: 'facile-03-pyramide',
    title: 'Pyramide de Gizeh',
    theme: 'Désert égyptien',
    family: 'tri',
    difficulty: 1,
    palette: {
      bg: '#fff7ed',
      bgAccent: '#ea580c',
      cellFill: '#fef3c7',
      cellAltFill: '#fde68a',
      cellThirdFill: '#fed7aa',
      wallColor: '#7c2d12',
      pathColor: '#0284c7',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#f59e0b',
      decorSecondary: '#fb923c',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 112,
        centerY: 540,
        maskFn: (x, y) => {
          const topY = 145;
          const botY = 825;
          if (y < topY || y > botY) return false;
          const halfW = ((y - topY) / (botY - topY)) * 410 + 18;
          return Math.abs(x - 500) <= halfW;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [140, 840], exitTarget: [500, 110] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Warm desert sky & dunes
      back.push({ kind: 'rect', x: 24, y: 24, w: 952, h: 660, fill: '#ffedd5', opacity: 0.65 });
      back.push({ kind: 'circle', cx: 820, cy: 170, r: 68, fill: '#fbbf24', opacity: 0.9 });
      back.push({
        kind: 'polygon',
        pts: [[24, 976], [24, 780], [260, 740], [560, 790], [840, 735], [976, 775], [976, 976]],
        fill: '#fdba74',
        opacity: 0.6,
      });
      const front = [];
      addPalmTree(front, 110, 825, 1.05, '#15803d', '#92400e');
      addPalmTree(front, 890, 825, 1.05, '#15803d', '#92400e');
      return { back, front };
    },
  },
  {
    id: 'facile-04-feuille',
    title: 'Feuille tropicale',
    theme: 'Botanique',
    family: 'voronoi',
    difficulty: 1,
    palette: {
      bg: '#ecfdf5',
      bgAccent: '#10b981',
      cellFill: '#f0fdf4',
      cellAltFill: '#dcfce7',
      cellThirdFill: '#bbf7d0',
      wallColor: '#065f46',
      pathColor: '#c2410c',
      entryColor: '#15803d',
      exitColor: '#d97706',
      decorPrimary: '#34d399',
      decorSecondary: '#059669',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'feuille-v1',
        siteCount: 44,
        boundaryPoly: makeOrganicCurvePoly(500, 485, 28, (a) => {
          // Pointed leaf shape (vertical)
          const sinA = Math.sin(a);
          const rx = 290 * Math.pow(Math.max(0.2, 1 - Math.abs(sinA) * 0.48), 0.7);
          const ry = 355;
          return [rx, ry];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 890], exitTarget: [500, 95] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Leaf stem at bottom
      back.push({
        kind: 'polyline',
        pts: [[500, 830], [500, 945], [530, 960]],
        stroke: '#047857',
        strokeWidth: 12,
      });
      addBubbles(back, { decorPrimary: '#10b981', decorSecondary: '#a7f3d0' }, 'dew-leaf');
      return { back, front: [] };
    },
  },
  {
    id: 'facile-05-vague',
    title: 'Vagues marines',
    theme: 'Océan & houle',
    family: 'warped',
    difficulty: 1,
    palette: {
      bg: '#eff6ff',
      bgAccent: '#2563eb',
      cellFill: '#f0f9ff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#bae6fd',
      wallColor: '#1e3a8a',
      pathColor: '#e11d48',
      entryColor: '#059669',
      exitColor: '#dc2626',
      decorPrimary: '#38bdf8',
      decorSecondary: '#0284c7',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 7,
        rows: 6,
        warpFn: (u, v) => {
          const x = 140 + u * 720 + Math.sin(v * Math.PI * 2) * 32;
          const y = 215 + v * 570 + Math.sin(u * Math.PI * 2.2) * 62;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          if ((c === 0 && r === 0) || (c === cols - 1 && r === rows - 1)) return false;
          return true;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [100, 520], exitTarget: [900, 480] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 830, cy: 135, r: 58, fill: '#fb7185', opacity: 0.85 });
      addWavesBackdrop(back, pal);
      return { back, front: [] };
    },
  },
  {
    id: 'facile-06-lanterne',
    title: 'Lanterne japonaise',
    theme: 'Fête des lanternes',
    family: 'cairo',
    difficulty: 1,
    palette: {
      bg: '#fff1f2',
      bgAccent: '#be123c',
      cellFill: '#fff7ed',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#fecdd3',
      wallColor: '#881337',
      pathColor: '#1d4ed8',
      entryColor: '#15803d',
      exitColor: '#b45309',
      decorPrimary: '#e11d48',
      decorSecondary: '#f59e0b',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 132,
        maskFn: (x, y) => ((x - 500) / 345) ** 2 + ((y - 495) / 315) ** 2 <= 1,
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 860], exitTarget: [500, 140] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Top & bottom lantern caps + hanging tassel
      back.push({ kind: 'rect', x: 380, y: 120, w: 240, h: 42, fill: '#881337' });
      back.push({ kind: 'rect', x: 400, y: 825, w: 200, h: 38, fill: '#881337' });
      back.push({ kind: 'polyline', pts: [[500, 24], [500, 120]], stroke: '#f59e0b', strokeWidth: 8 });
      back.push({ kind: 'polyline', pts: [[500, 863], [500, 955]], stroke: '#f59e0b', strokeWidth: 10 });
      back.push({ kind: 'circle', cx: 500, cy: 905, r: 16, fill: '#f59e0b' });
      addBlossoms(back, { decorPrimary: '#fda4af', decorSecondary: '#fbbf24' }, 'lanterne');
      return { back, front: [] };
    },
  },
  {
    id: 'facile-07-flocon',
    title: 'Flocon de cristal',
    theme: 'Hiver & givre',
    family: 'hex',
    difficulty: 1,
    palette: {
      bg: '#f0f9ff',
      bgAccent: '#0284c7',
      cellFill: '#ffffff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#bae6fd',
      wallColor: '#0c4a6e',
      pathColor: '#7c3aed',
      entryColor: '#059669',
      exitColor: '#0284c7',
      decorPrimary: '#38bdf8',
      decorSecondary: '#818cf8',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 56,
        maskFn: (x, y) => {
          const dx = x - 500;
          const dy = y - 500;
          const r = Math.hypot(dx, dy);
          const a = Math.atan2(dy, dx);
          const limit = 255 + 120 * Math.pow(Math.abs(Math.cos(3 * a)), 1.6);
          return r <= limit;
        },
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 16, 'flocon');
      return { back, front: [] };
    },
  },
  {
    id: 'facile-08-tournesol',
    title: "Tournesol d'été",
    theme: 'Jardin ensoleillé',
    family: 'polar',
    difficulty: 1,
    palette: {
      bg: '#fefce8',
      bgAccent: '#ca8a04',
      cellFill: '#fffbeb',
      cellAltFill: '#fef9c3',
      cellThirdFill: '#d9f99d',
      wallColor: '#713f12',
      pathColor: '#15803d',
      entryColor: '#16a34a',
      exitColor: '#b45309',
      decorPrimary: '#facc15',
      decorSecondary: '#f59e0b',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 8, 8, 16, 16],
        maxR: 340,
        petalAmp: 0.06,
        petalCount: 8,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addFloralPetals(back, pal, 16, 330, 445);
      return { back, front: [] };
    },
  },
  {
    id: 'facile-09-diamant',
    title: 'Diamant impérial',
    theme: 'Joaillerie',
    family: 'tri',
    difficulty: 1,
    palette: {
      bg: '#f0fdfa',
      bgAccent: '#0d9488',
      cellFill: '#ffffff',
      cellAltFill: '#ccfbf1',
      cellThirdFill: '#99f6e4',
      wallColor: '#134e4a',
      pathColor: '#be185d',
      entryColor: '#059669',
      exitColor: '#db2777',
      decorPrimary: '#14b8a6',
      decorSecondary: '#38bdf8',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 108,
        maskFn: (x, y) => Math.abs(x - 500) / 380 + Math.abs(y - 500) / 380 <= 1,
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [110, 500], exitTarget: [890, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: [[500, 70], [920, 500], [500, 930], [80, 500]],
        fill: '#99f6e4',
        opacity: 0.35,
      });
      addCornerStars(back, pal, 12, 'diamant');
      return { back, front: [] };
    },
  },
  {
    id: 'facile-10-nuage',
    title: 'Nuage céleste',
    theme: 'Ciel & météo',
    family: 'voronoi',
    difficulty: 1,
    palette: {
      bg: '#e0f2fe',
      bgAccent: '#0284c7',
      cellFill: '#ffffff',
      cellAltFill: '#f0f9ff',
      cellThirdFill: '#e0e7ff',
      wallColor: '#1e3a8a',
      pathColor: '#f59e0b',
      entryColor: '#10b981',
      exitColor: '#ef4444',
      decorPrimary: '#fbbf24',
      decorSecondary: '#60a5fa',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'nuage-v1',
        siteCount: 66,
        boundaryPoly: makeOrganicCurvePoly(500, 510, 32, (a) => {
          const bump = 1 + 0.14 * Math.cos(5 * a - 0.5);
          return [360 * bump, 270 * bump];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [120, 530], exitTarget: [880, 510] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Warm sun peeking behind top-right
      back.push({ kind: 'circle', cx: 815, cy: 175, r: 82, fill: '#fde047', opacity: 0.9 });
      back.push({ kind: 'circle', cx: 815, cy: 175, r: 108, stroke: '#facc15', strokeWidth: 4, opacity: 0.5 });
      // Golden lightning bolt below
      back.push({
        kind: 'polygon',
        pts: [[510, 770], [465, 860], [505, 860], [480, 950], [545, 845], [505, 845]],
        fill: '#f59e0b',
      });
      return { back, front: [] };
    },
  },
  {
    id: 'facile-11-zen',
    title: 'Jardin zen',
    theme: 'Sérénité japonaise',
    family: 'warped',
    difficulty: 1,
    palette: {
      bg: '#f5f5f4',
      bgAccent: '#78716c',
      cellFill: '#fafaf9',
      cellAltFill: '#f5f5dc',
      cellThirdFill: '#ecfccb',
      wallColor: '#44403c',
      pathColor: '#db2777',
      entryColor: '#15803d',
      exitColor: '#be185d',
      decorPrimary: '#f472b6',
      decorSecondary: '#84cc16',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 7,
        rows: 7,
        warpFn: (u, v) => {
          const cx = (u - 0.5) * 2;
          const cy = (v - 0.5) * 2;
          const r2 = cx * cx + cy * cy;
          const bulge = 1 + 0.14 * (1 - r2 * 0.5);
          const x = 500 + cx * 340 * bulge + Math.sin(v * Math.PI) * 28;
          const y = 500 + cy * 330 * bulge + Math.cos(u * Math.PI * 2) * 26;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          const dc = (c + 0.5) / cols - 0.5;
          const dr = (r + 0.5) / rows - 0.5;
          return Math.hypot(dc, dr) <= 0.56;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [130, 500], exitTarget: [870, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Raked sand concentric arcs + smooth zen stones
      for (let r = 390; r <= 450; r += 20) {
        back.push({ kind: 'circle', cx: 500, cy: 500, r, stroke: '#d6d3d1', strokeWidth: 3 });
      }
      addBlossoms(back, pal, 'zen');
      const front = [
        { kind: 'circle', cx: 120, cy: 865, r: 32, fill: '#78716c' },
        { kind: 'circle', cx: 158, cy: 882, r: 20, fill: '#a8a29e' },
      ];
      return { back, front };
    },
  },
  {
    id: 'facile-12-oeuf',
    title: 'Œuf de Fabergé',
    theme: 'Orfèvrerie',
    family: 'ellipse',
    difficulty: 1,
    palette: {
      bg: '#fdf4ff',
      bgAccent: '#a21caf',
      cellFill: '#ffffff',
      cellAltFill: '#fae8ff',
      cellThirdFill: '#fef3c7',
      wallColor: '#701a75',
      pathColor: '#d97706',
      entryColor: '#059669',
      exitColor: '#c026d3',
      decorPrimary: '#eab308',
      decorSecondary: '#d946ef',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 6, 12, 12, 12],
        maxR: 350,
        rxScale: 0.82,
        ryScale: 1.06,
        centerY: 485,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 910], exitTarget: [500, 485] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Golden pedestal under egg
      back.push({
        kind: 'polygon',
        pts: [[380, 930], [620, 930], [565, 865], [435, 865]],
        fill: '#eab308',
        stroke: '#713f12',
        strokeWidth: 3,
      });
      addCornerStars(back, pal, 12, 'faberge');
      return { back, front: [] };
    },
  },

  // =========================================================================
  // NIVEAU 2 — INTERMÉDIAIRE (12 modèles, ~68..106 cellules)
  // =========================================================================
  {
    id: 'inter-01-rosace',
    title: 'Rosace de cathédrale',
    theme: 'Vitrail gothique',
    family: 'polar',
    difficulty: 2,
    palette: {
      bg: '#1e1b4b',
      bgAccent: '#4338ca',
      cellFill: '#eef2ff',
      cellAltFill: '#fce7f3',
      cellThirdFill: '#fef9c3',
      wallColor: '#1e1b4b',
      pathColor: '#dc2626',
      entryColor: '#10b981',
      exitColor: '#eab308',
      decorPrimary: '#f43f5e',
      decorSecondary: '#38bdf8',
    },
    buildMesh: () => buildPolarMesh({ rings: [1, 8, 16, 16, 24, 24], maxR: 365 }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addFloralPetals(back, pal, 24, 355, 435);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 445, stroke: '#fbbf24', strokeWidth: 5 });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-02-ile',
    title: 'Île au trésor',
    theme: 'Pirates & lagon',
    family: 'hex',
    difficulty: 2,
    palette: {
      bg: '#cffafe',
      bgAccent: '#0891b2',
      cellFill: '#fef9c3',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#d9f99d',
      wallColor: '#78350f',
      pathColor: '#dc2626',
      entryColor: '#059669',
      exitColor: '#b91c1c',
      decorPrimary: '#06b6d4',
      decorSecondary: '#f59e0b',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 46,
        maskFn: (x, y) => {
          const dx = x - 500;
          const dy = y - 500;
          const a = Math.atan2(dy, dx);
          const rad = 330 + 45 * Math.sin(3 * a + 0.5) + 25 * Math.cos(5 * a);
          return Math.hypot(dx, dy) < rad;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [110, 520], exitTarget: [870, 420] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addWavesBackdrop(back, { bgAccent: '#67e8f9', decorSecondary: '#22d3ee' });
      const front = [];
      addPalmTree(front, 118, 180, 1.0, '#16a34a', '#92400e');
      addPalmTree(front, 882, 825, 1.05, '#15803d', '#92400e');
      return { back, front };
    },
  },
  {
    id: 'inter-03-etoile',
    title: 'Étoile polaire',
    theme: 'Nuit boréale',
    family: 'tri',
    difficulty: 2,
    palette: {
      bg: '#0f172a',
      bgAccent: '#38bdf8',
      cellFill: '#f0f9ff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#ddd6fe',
      wallColor: '#1e293b',
      pathColor: '#f59e0b',
      entryColor: '#10b981',
      exitColor: '#ec4899',
      decorPrimary: '#34d399',
      decorSecondary: '#a78bfa',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 82,
        maskFn: (x, y) => {
          // Six-pointed Star of David (union of two equilateral triangles)
          const dx = x - 500;
          const dy = y - 500;
          const R = 395;
          const inUp = dy <= R * 0.52 && dy >= -R && Math.abs(dx) <= ((dy + R) / (1.52 * R)) * (R * 0.92);
          const inDn = dy >= -R * 0.52 && dy <= R && Math.abs(dx) <= ((R - dy) / (1.52 * R)) * (R * 0.92);
          return inUp || inDn;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 910], exitTarget: [500, 90] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 22, 'etoile-polaire');
      return { back, front: [] };
    },
  },
  {
    id: 'inter-04-corail',
    title: 'Récif de corail',
    theme: 'Fonds marins',
    family: 'voronoi',
    difficulty: 2,
    palette: {
      bg: '#ecfeff',
      bgAccent: '#06b6d4',
      cellFill: '#fff1f2',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#e0f2fe',
      wallColor: '#9f1239',
      pathColor: '#0284c7',
      entryColor: '#059669',
      exitColor: '#e11d48',
      decorPrimary: '#fb7185',
      decorSecondary: '#22d3ee',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'corail-v2',
        siteCount: 118,
        boundaryPoly: makeOrganicCurvePoly(500, 500, 36, (a) => {
          const lobe = 1 + 0.12 * Math.sin(4 * a) + 0.08 * Math.cos(6 * a);
          return [355 * lobe, 340 * lobe];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [130, 740], exitTarget: [870, 260] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addBubbles(back, pal, 'corail-bub');
      return { back, front: [] };
    },
  },
  {
    id: 'inter-05-canyon',
    title: 'Canyon rouge',
    theme: 'Ouest américain',
    family: 'warped',
    difficulty: 2,
    palette: {
      bg: '#fff7ed',
      bgAccent: '#c2410c',
      cellFill: '#fffbeb',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#fecaca',
      wallColor: '#7c2d12',
      pathColor: '#0369a1',
      entryColor: '#15803d',
      exitColor: '#991b1b',
      decorPrimary: '#ea580c',
      decorSecondary: '#a855f7',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 10,
        rows: 9,
        warpFn: (u, v) => {
          const bend = Math.sin(v * Math.PI * 1.5) * 65;
          const pinch = 0.72 + 0.28 * Math.sin(v * Math.PI);
          const x = 500 + (u - 0.5) * 700 * pinch + bend;
          const y = 135 + v * 730 + Math.cos(u * Math.PI * 2) * 28;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => !(r === 0 && (c === 0 || c === cols - 1)) && !(r === rows - 1 && (c === 0 || c === cols - 1)),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 910], exitTarget: [500, 90] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'rect', x: 24, y: 24, w: 952, h: 300, fill: '#f5d0fe', opacity: 0.35 });
      back.push({ kind: 'circle', cx: 165, cy: 145, r: 54, fill: '#fb923c', opacity: 0.85 });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-06-alhambra',
    title: "Palais d'Alhambra",
    theme: 'Mosaïque mauresque',
    family: 'cairo',
    difficulty: 2,
    palette: {
      bg: '#eff6ff',
      bgAccent: '#1d4ed8',
      cellFill: '#ffffff',
      cellAltFill: '#dbeafe',
      cellThirdFill: '#ffedd5',
      wallColor: '#1e3a8a',
      pathColor: '#c2410c',
      entryColor: '#059669',
      exitColor: '#dc2626',
      decorPrimary: '#ea580c',
      decorSecondary: '#eab308',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 96,
        maskFn: (x, y) => {
          const dx = Math.abs(x - 500);
          const dy = Math.abs(y - 500);
          return dx <= 355 && dy <= 355 && dx + dy <= 525;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [130, 500], exitTarget: [870, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: makeRegularPoly(500, 500, 445, 445, 8, Math.PI / 8),
        fill: '#bfdbfe',
        stroke: '#eab308',
        strokeWidth: 5,
        opacity: 0.45,
      });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-07-tortue',
    title: 'Tortue marine',
    theme: 'Faune océanique',
    family: 'hex',
    difficulty: 2,
    palette: {
      bg: '#e0f2fe',
      bgAccent: '#0284c7',
      cellFill: '#f0fdf4',
      cellAltFill: '#dcfce7',
      cellThirdFill: '#ccfbf1',
      wallColor: '#064e3b',
      pathColor: '#ea580c',
      entryColor: '#16a34a',
      exitColor: '#dc2626',
      decorPrimary: '#10b981',
      decorSecondary: '#0ea5e9',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 43,
        maskFn: (x, y) => ((x - 500) / 305) ** 2 + ((y - 510) / 345) ** 2 <= 1,
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 895], exitTarget: [500, 130] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Turtle head + 4 flippers + tail around the hex carapace!
      back.push({ kind: 'circle', cx: 500, cy: 135, r: 52, fill: '#34d399', stroke: '#064e3b', strokeWidth: 4 });
      back.push({ kind: 'circle', cx: 482, cy: 120, r: 7, fill: '#064e3b' });
      back.push({ kind: 'circle', cx: 518, cy: 120, r: 7, fill: '#064e3b' });
      // Flippers
      back.push({
        kind: 'polygon',
        pts: [[245, 340], [95, 220], [115, 315], [215, 425]],
        fill: '#34d399',
        stroke: '#064e3b',
        strokeWidth: 4,
      });
      back.push({
        kind: 'polygon',
        pts: [[755, 340], [905, 220], [885, 315], [785, 425]],
        fill: '#34d399',
        stroke: '#064e3b',
        strokeWidth: 4,
      });
      back.push({
        kind: 'polygon',
        pts: [[260, 700], [140, 820], [190, 865], [315, 780]],
        fill: '#34d399',
        stroke: '#064e3b',
        strokeWidth: 4,
      });
      back.push({
        kind: 'polygon',
        pts: [[740, 700], [860, 820], [810, 865], [685, 780]],
        fill: '#34d399',
        stroke: '#064e3b',
        strokeWidth: 4,
      });
      addBubbles(back, pal, 'tortue-bub');
      return { back, front: [] };
    },
  },
  {
    id: 'inter-08-sablier',
    title: 'Sablier du temps',
    theme: 'Horlogerie antique',
    family: 'tri',
    difficulty: 2,
    palette: {
      bg: '#faf5ef',
      bgAccent: '#b45309',
      cellFill: '#fffbeb',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#fed7aa',
      wallColor: '#78350f',
      pathColor: '#2563eb',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#d97706',
      decorSecondary: '#92400e',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 78,
        maskFn: (x, y) => {
          if (y < 145 || y > 855) return false;
          const t = Math.abs(y - 500) / 355;
          const halfW = 95 + t * 270;
          return Math.abs(x - 500) <= halfW;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 110], exitTarget: [500, 890] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Brass top and bottom plates + side pillars
      back.push({ kind: 'rect', x: 115, y: 100, w: 770, h: 40, fill: '#b45309', stroke: '#78350f', strokeWidth: 4 });
      back.push({ kind: 'rect', x: 115, y: 860, w: 770, h: 40, fill: '#b45309', stroke: '#78350f', strokeWidth: 4 });
      back.push({ kind: 'rect', x: 145, y: 140, w: 22, h: 720, fill: '#d97706', opacity: 0.75 });
      back.push({ kind: 'rect', x: 833, y: 140, w: 22, h: 720, fill: '#d97706', opacity: 0.75 });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-09-canopee',
    title: "Canopée d'automne",
    theme: 'Forêt dorée',
    family: 'voronoi',
    difficulty: 2,
    palette: {
      bg: '#fffbeb',
      bgAccent: '#d97706',
      cellFill: '#fef9c3',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#dcfce7',
      wallColor: '#713f12',
      pathColor: '#dc2626',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#ea580c',
      decorSecondary: '#65a30d',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'canopee-v2',
        siteCount: 120,
        boundaryPoly: makeOrganicCurvePoly(500, 425, 32, (a) => {
          const fl = 1 + 0.1 * Math.cos(5 * a);
          return [350 * fl, 305 * fl];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 775], exitTarget: [500, 95] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Illustrated tree trunk & grass meadow
      back.push({
        kind: 'polygon',
        pts: [[24, 976], [24, 875], [500, 845], [976, 875], [976, 976]],
        fill: '#bbf7d0',
      });
      back.push({
        kind: 'polygon',
        pts: [[445, 710], [555, 710], [585, 930], [415, 930]],
        fill: '#92400e',
        stroke: '#451a03',
        strokeWidth: 4,
      });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-10-boussole',
    title: 'Boussole des mers',
    theme: 'Navigation',
    family: 'polar',
    difficulty: 2,
    palette: {
      bg: '#f5f0e1',
      bgAccent: '#0f766e',
      cellFill: '#fffdf7',
      cellAltFill: '#f0fdfa',
      cellThirdFill: '#fef3c7',
      wallColor: '#134e4a',
      pathColor: '#b91c1c',
      entryColor: '#059669',
      exitColor: '#b45309',
      decorPrimary: '#0d9488',
      decorSecondary: '#d97706',
    },
    buildMesh: () => buildPolarMesh({ rings: [1, 8, 16, 16, 24, 24], maxR: 350 }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 900], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCompassPoints(back, pal);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 382, stroke: '#b45309', strokeWidth: 5 });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-11-aurore',
    title: 'Aurore boréale',
    theme: 'Cercle polaire',
    family: 'warped',
    difficulty: 2,
    palette: {
      bg: '#0f172a',
      bgAccent: '#14b8a6',
      cellFill: '#ecfdf5',
      cellAltFill: '#cffafe',
      cellThirdFill: '#ede9fe',
      wallColor: '#0f172a',
      pathColor: '#f43f5e',
      entryColor: '#10b981',
      exitColor: '#f59e0b',
      decorPrimary: '#2dd4bf',
      decorSecondary: '#c084fc',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 11,
        rows: 8,
        warpFn: (u, v) => {
          const x = 115 + u * 770;
          const wave = Math.sin(u * Math.PI * 2.5) * 85 + Math.cos(u * Math.PI * 1.3) * 35;
          const y = 215 + v * 520 + wave * (1 - Math.abs(v - 0.5) * 0.4);
          return [x, y];
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [95, 500], exitTarget: [905, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 20, 'aurore');
      // Silhouette mountains at bottom
      back.push({
        kind: 'polygon',
        pts: [[24, 976], [24, 860], [210, 770], [390, 875], [600, 755], [780, 860], [976, 790], [976, 976]],
        fill: '#1e293b',
      });
      return { back, front: [] };
    },
  },
  {
    id: 'inter-12-papillon',
    title: 'Papillon monarque',
    theme: 'Insectes & ailes',
    family: 'cairo',
    difficulty: 2,
    palette: {
      bg: '#fff7ed',
      bgAccent: '#ea580c',
      cellFill: '#ffedd5',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#fed7aa',
      wallColor: '#312e81',
      pathColor: '#0284c7',
      entryColor: '#15803d',
      exitColor: '#be185d',
      decorPrimary: '#f97316',
      decorSecondary: '#6366f1',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 92,
        maskFn: (x, y) => {
          // Symmetric butterfly wing silhouette
          const ax = Math.abs(x - 500);
          const dy = y - 500;
          if (ax < 55 && Math.abs(dy) < 260) return true; // body bridge
          const upperWing = ((ax - 210) / 210) ** 2 + ((dy + 135) / 215) ** 2 <= 1;
          const lowerWing = ((ax - 175) / 175) ** 2 + ((dy - 155) / 180) ** 2 <= 1;
          return upperWing || lowerWing;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [110, 360], exitTarget: [890, 650] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Butterfly antennae at top center
      back.push({ kind: 'polyline', pts: [[490, 250], [450, 145], [425, 130]], stroke: '#312e81', strokeWidth: 6 });
      back.push({ kind: 'polyline', pts: [[510, 250], [550, 145], [575, 130]], stroke: '#312e81', strokeWidth: 6 });
      back.push({ kind: 'circle', cx: 425, cy: 130, r: 9, fill: '#f97316' });
      back.push({ kind: 'circle', cx: 575, cy: 130, r: 9, fill: '#f97316' });
      addBlossoms(back, { decorPrimary: '#fdba74', decorSecondary: '#818cf8' }, 'papillon');
      return { back, front: [] };
    },
  },

  // =========================================================================
  // NIVEAU 3 — DIFFICILE (12 modèles, ~120..172 cellules)
  // =========================================================================
  {
    id: 'difficile-01-galaxie',
    title: 'Galaxie spirale',
    theme: 'Cosmos profond',
    family: 'swirl-polar',
    difficulty: 3,
    palette: {
      bg: '#090d1f',
      bgAccent: '#6366f1',
      cellFill: '#eef2ff',
      cellAltFill: '#e0e7ff',
      cellThirdFill: '#cffafe',
      wallColor: '#1e1b4b',
      pathColor: '#f43f5e',
      entryColor: '#10b981',
      exitColor: '#fbbf24',
      decorPrimary: '#38bdf8',
      decorSecondary: '#c084fc',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 8, 16, 16, 32, 32, 32],
        maxR: 375,
        twist: 0.72,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 930], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 28, 'galaxie');
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 425, stroke: '#818cf8', strokeWidth: 3, opacity: 0.4 });
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-02-bouclier',
    title: 'Bouclier médiéval',
    theme: 'Héraldique',
    family: 'hex',
    difficulty: 3,
    palette: {
      bg: '#eff6ff',
      bgAccent: '#1e40af',
      cellFill: '#ffffff',
      cellAltFill: '#dbeafe',
      cellThirdFill: '#fef3c7',
      wallColor: '#1e3a8a',
      pathColor: '#dc2626',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#eab308',
      decorSecondary: '#dc2626',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 34,
        maskFn: (x, y) => {
          if (y < 145 || y > 875) return false;
          const dx = Math.abs(x - 500);
          if (y <= 470) return dx <= 335;
          const t = (y - 470) / 405;
          return dx <= 335 * (1 - t * t);
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 120], exitTarget: [500, 890] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      // Heraldic golden shield aura
      back.push({
        kind: 'polygon',
        pts: [[135, 115], [865, 115], [865, 480], [720, 740], [500, 915], [280, 740], [135, 480]],
        fill: '#fef08a',
        stroke: '#ca8a04',
        strokeWidth: 6,
        opacity: 0.45,
      });
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-03-alpes',
    title: 'Pic des Alpes',
    theme: 'Haute montagne',
    family: 'tri',
    difficulty: 3,
    palette: {
      bg: '#e0f2fe',
      bgAccent: '#0369a1',
      cellFill: '#ffffff',
      cellAltFill: '#f0f9ff',
      cellThirdFill: '#e2e8f0',
      wallColor: '#0f172a',
      pathColor: '#ea580c',
      entryColor: '#15803d',
      exitColor: '#dc2626',
      decorPrimary: '#38bdf8',
      decorSecondary: '#15803d',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 71,
        maskFn: (x, y) => {
          if (y > 835 || y < 140) return false;
          // Twin alpine peaks silhouette
          const mainPeak = Math.abs(x - 455) <= ((y - 140) / 695) * 410 + 14;
          const sidePeak = y >= 290 && Math.abs(x - 715) <= ((y - 290) / 545) * 260 + 14;
          return mainPeak || sidePeak;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [110, 845], exitTarget: [455, 120] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 830, cy: 145, r: 54, fill: '#fef08a' });
      back.push({ kind: 'rect', x: 24, y: 830, w: 952, h: 146, fill: '#bbf7d0', opacity: 0.7 });
      const front = [];
      addPineTree(front, 82, 910, 0.85, '#15803d', '#78350f');
      addPineTree(front, 315, 920, 0.72, '#166534', '#78350f');
      addPineTree(front, 905, 910, 0.9, '#15803d', '#78350f');
      return { back, front };
    },
  },
  {
    id: 'difficile-04-volcan',
    title: 'Cratère du volcan',
    theme: 'Magma & basalte',
    family: 'voronoi',
    difficulty: 3,
    palette: {
      bg: '#1c1917',
      bgAccent: '#ea580c',
      cellFill: '#fff7ed',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#fef2f2',
      wallColor: '#431407',
      pathColor: '#0284c7',
      entryColor: '#10b981',
      exitColor: '#f59e0b',
      decorPrimary: '#f97316',
      decorSecondary: '#ef4444',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'volcan-v3',
        siteCount: 185,
        boundaryPoly: makeOrganicCurvePoly(500, 500, 36, (a) => {
          const jag = 1 + 0.08 * Math.sin(7 * a) + 0.05 * Math.cos(11 * a);
          return [375 * jag, 365 * jag];
        }),
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 420, fill: '#ea580c', opacity: 0.25 });
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 445, stroke: '#f97316', strokeWidth: 4, opacity: 0.65 });
      addCornerStars(back, { decorPrimary: '#fb923c', decorSecondary: '#fde047' }, 16, 'sparks');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-05-dunes',
    title: 'Dunes du Sahara',
    theme: 'Vagues de sable',
    family: 'warped',
    difficulty: 3,
    palette: {
      bg: '#fef3c7',
      bgAccent: '#d97706',
      cellFill: '#fffbeb',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#ffedd5',
      wallColor: '#78350f',
      pathColor: '#1d4ed8',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#f59e0b',
      decorSecondary: '#ea580c',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 13,
        rows: 11,
        warpFn: (u, v) => {
          const x = 115 + u * 770 + Math.sin(v * Math.PI * 2.5) * 34;
          const y = 165 + v * 670 + Math.sin(u * Math.PI * 3 + v * 1.2) * 44;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          const corners =
            (c === 0 && r === 0) ||
            (c === cols - 1 && r === 0) ||
            (c === 0 && r === rows - 1) ||
            (c === cols - 1 && r === rows - 1);
          return !corners;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [90, 500], exitTarget: [910, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 500, cy: 100, r: 62, fill: '#fbbf24', opacity: 0.85 });
      addWavesBackdrop(back, { bgAccent: '#fcd34d', decorSecondary: '#fb923c' });
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-06-arche',
    title: 'Arche gothique',
    theme: 'Cathédrale de pierre',
    family: 'cairo',
    difficulty: 3,
    palette: {
      bg: '#f5f3ff',
      bgAccent: '#6d28d9',
      cellFill: '#ffffff',
      cellAltFill: '#ede9fe',
      cellThirdFill: '#fce7f3',
      wallColor: '#3b0764',
      pathColor: '#d97706',
      entryColor: '#059669',
      exitColor: '#db2777',
      decorPrimary: '#8b5cf6',
      decorSecondary: '#ec4899',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 74,
        maskFn: (x, y) => {
          if (y > 860 || y < 125) return false;
          const dx = Math.abs(x - 500);
          if (y >= 490) return dx <= 335;
          // Pointed gothic arch top
          const t = (490 - y) / 365;
          return dx <= 335 * Math.pow(1 - t, 0.65);
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [240, 880], exitTarget: [760, 880] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'rect', x: 115, y: 865, w: 770, h: 36, fill: '#c4b5fd', stroke: '#4c1d95', strokeWidth: 3 });
      addCornerStars(back, pal, 14, 'arche');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-07-nautilus',
    title: 'Nautilus des abysses',
    theme: 'Coquillage nacré',
    family: 'ellipse',
    difficulty: 3,
    palette: {
      bg: '#ecfeff',
      bgAccent: '#0e7490',
      cellFill: '#ffffff',
      cellAltFill: '#cffafe',
      cellThirdFill: '#fef3c7',
      wallColor: '#164e63',
      pathColor: '#e11d48',
      entryColor: '#059669',
      exitColor: '#f59e0b',
      decorPrimary: '#06b6d4',
      decorSecondary: '#f472b6',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 8, 16, 16, 32, 32, 32],
        maxR: 375,
        rxScale: 1.06,
        ryScale: 0.88,
        twist: 0.45,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [920, 500], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addBubbles(back, pal, 'nautilus');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-08-amethyste',
    title: "Cristal d'améthyste",
    theme: 'Minéralogie',
    family: 'hex',
    difficulty: 3,
    palette: {
      bg: '#faf5ff',
      bgAccent: '#7e22ce',
      cellFill: '#ffffff',
      cellAltFill: '#f3e8ff',
      cellThirdFill: '#e9d5ff',
      wallColor: '#4c1d95',
      pathColor: '#059669',
      entryColor: '#10b981',
      exitColor: '#db2777',
      decorPrimary: '#a855f7',
      decorSecondary: '#ec4899',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 34,
        pointy: false,
        maskFn: (x, y) => {
          // Elongated crystal gem silhouette
          const dx = Math.abs(x - 500);
          const dy = Math.abs(y - 500);
          return dx <= 310 && dy <= 395 && dx / 310 + Math.max(0, dy - 165) / 230 <= 1.05;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 910], exitTarget: [500, 90] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: [[500, 65], [840, 315], [840, 685], [500, 935], [160, 685], [160, 315]],
        fill: '#e9d5ff',
        stroke: '#9333ea',
        strokeWidth: 4,
        opacity: 0.45,
      });
      addCornerStars(back, pal, 16, 'amethyste');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-09-origami',
    title: 'Origami céleste',
    theme: 'Papier plié',
    family: 'tri',
    difficulty: 3,
    palette: {
      bg: '#fff1f2',
      bgAccent: '#e11d48',
      cellFill: '#ffffff',
      cellAltFill: '#ffe4e6',
      cellThirdFill: '#e0e7ff',
      wallColor: '#312e81',
      pathColor: '#0284c7',
      entryColor: '#059669',
      exitColor: '#e11d48',
      decorPrimary: '#fb7185',
      decorSecondary: '#6366f1',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 71,
        maskFn: (x, y) => {
          // Origami kite / soaring bird silhouette
          const dx = Math.abs(x - 500);
          const dy = y - 500;
          if (dy < -360 || dy > 380) return false;
          if (dy <= 0) return dx <= (1 + dy / 360) * 390 + 10;
          return dx <= (1 - dy / 380) * 320 + 10;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 900], exitTarget: [500, 120] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 16, 'origami');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-10-dragon',
    title: 'Écailles de dragon',
    theme: 'Légende impériale',
    family: 'voronoi',
    difficulty: 3,
    palette: {
      bg: '#ecfdf5',
      bgAccent: '#047857',
      cellFill: '#ffffff',
      cellAltFill: '#d1fae5',
      cellThirdFill: '#fef3c7',
      wallColor: '#064e3b',
      pathColor: '#dc2626',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#dc2626',
      decorSecondary: '#eab308',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'dragon-v3',
        siteCount: 142,
        boundaryPoly: makeOrganicCurvePoly(500, 500, 32, (a) => {
          const crest = 1 + 0.08 * Math.cos(3 * a);
          return [360 * crest, 375 * crest];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [140, 760], exitTarget: [860, 240] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: makeRegularPoly(500, 500, 445, 445, 12, 0),
        stroke: '#eab308',
        strokeWidth: 4,
        opacity: 0.65,
      });
      addCornerStars(back, pal, 14, 'dragon');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-11-riviere',
    title: 'Rivière enchantée',
    theme: 'Méandres & nénuphars',
    family: 'warped',
    difficulty: 3,
    palette: {
      bg: '#f0fdf4',
      bgAccent: '#16a34a',
      cellFill: '#f0f9ff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#ccfbf1',
      wallColor: '#0c4a6e',
      pathColor: '#db2777',
      entryColor: '#15803d',
      exitColor: '#be185d',
      decorPrimary: '#22c55e',
      decorSecondary: '#f472b6',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 12,
        rows: 12,
        warpFn: (u, v) => {
          const riverBend = Math.sin(v * Math.PI * 2) * 85;
          const x = 165 + u * 670 + riverBend * (0.4 + 0.6 * Math.sin(u * Math.PI));
          const y = 125 + v * 750 + Math.sin(u * Math.PI * 2) * 28;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          if ((r === 0 || r === rows - 1) && (c === 0 || c === cols - 1)) return false;
          return true;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 910], exitTarget: [500, 90] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addBlossoms(back, { decorPrimary: '#f472b6', decorSecondary: '#fde047' }, 'riviere');
      return { back, front: [] };
    },
  },
  {
    id: 'difficile-12-kaleidoscope',
    title: 'Kaléidoscope royal',
    theme: 'Polychrome',
    family: 'cairo',
    difficulty: 3,
    palette: {
      bg: '#fdf2f8',
      bgAccent: '#be185d',
      cellFill: '#ffffff',
      cellAltFill: '#fce7f3',
      cellThirdFill: '#dbeafe',
      wallColor: '#1e1b4b',
      pathColor: '#d97706',
      entryColor: '#059669',
      exitColor: '#e11d48',
      decorPrimary: '#ec4899',
      decorSecondary: '#06b6d4',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 70,
        maskFn: (x, y) => Math.hypot(x - 500, y - 500) <= 375,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 915], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addFloralPetals(back, pal, 20, 365, 450);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 455, stroke: '#eab308', strokeWidth: 4 });
      return { back, front: [] };
    },
  },

  // =========================================================================
  // NIVEAU 4 — DIABOLIQUE (12 modèles haute densité, ~245..345 cellules)
  // =========================================================================
  {
    id: 'diabolique-01-nebuleuse',
    title: "Nébuleuse d'Orion",
    theme: 'Espace profond',
    family: 'swirl-polar',
    difficulty: 4,
    palette: {
      bg: '#070a18',
      bgAccent: '#7c3aed',
      cellFill: '#f5f3ff',
      cellAltFill: '#e0e7ff',
      cellThirdFill: '#cffafe',
      wallColor: '#1e1b4b',
      pathColor: '#f43f5e',
      entryColor: '#10b981',
      exitColor: '#fbbf24',
      decorPrimary: '#38bdf8',
      decorSecondary: '#e879f9',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 8, 16, 16, 32, 32, 48, 48, 64],
        maxR: 390,
        twist: 0.95,
        arcSegs: 2,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 940], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 32, 'nebuleuse-orion');
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 432, stroke: '#c084fc', strokeWidth: 3, opacity: 0.45 });
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-02-citadelle',
    title: 'Citadelle céleste',
    theme: 'Forteresse octogonale',
    family: 'hex',
    difficulty: 4,
    palette: {
      bg: '#eef2ff',
      bgAccent: '#3730a3',
      cellFill: '#ffffff',
      cellAltFill: '#e0e7ff',
      cellThirdFill: '#fef3c7',
      wallColor: '#1e1b4b',
      pathColor: '#dc2626',
      entryColor: '#059669',
      exitColor: '#d97706',
      decorPrimary: '#6366f1',
      decorSecondary: '#eab308',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 24.5,
        maskFn: (x, y) => {
          const dx = Math.abs(x - 500);
          const dy = Math.abs(y - 500);
          return dx <= 375 && dy <= 375 && dx + dy <= 550;
        },
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 920], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: makeRegularPoly(500, 500, 448, 448, 8, Math.PI / 8),
        fill: '#c7d2fe',
        stroke: '#4338ca',
        strokeWidth: 5,
        opacity: 0.45,
      });
      addCornerStars(back, pal, 16, 'citadelle');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-03-himalaya',
    title: "Chaîne de l'Himalaya",
    theme: 'Sommets géants',
    family: 'tri',
    difficulty: 4,
    palette: {
      bg: '#dbeafe',
      bgAccent: '#1d4ed8',
      cellFill: '#ffffff',
      cellAltFill: '#eff6ff',
      cellThirdFill: '#e2e8f0',
      wallColor: '#0f172a',
      pathColor: '#ea580c',
      entryColor: '#15803d',
      exitColor: '#dc2626',
      decorPrimary: '#38bdf8',
      decorSecondary: '#0f766e',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 52,
        maskFn: (x, y) => {
          if (y > 845 || y < 120) return false;
          const pCenter = Math.abs(x - 500) <= ((y - 120) / 725) * 370 + 12;
          const pLeft = y >= 270 && Math.abs(x - 275) <= ((y - 270) / 575) * 245 + 12;
          const pRight = y >= 250 && Math.abs(x - 730) <= ((y - 250) / 595) * 245 + 12;
          return pCenter || pLeft || pRight;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [100, 865], exitTarget: [500, 105] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 855, cy: 135, r: 48, fill: '#fde047' });
      back.push({ kind: 'rect', x: 24, y: 840, w: 952, h: 136, fill: '#bbf7d0', opacity: 0.72 });
      const front = [];
      addPineTree(front, 260, 918, 0.75, '#15803d', '#78350f');
      addPineTree(front, 740, 918, 0.75, '#166534', '#78350f');
      addPineTree(front, 905, 912, 0.85, '#15803d', '#78350f');
      return { back, front };
    },
  },
  {
    id: 'diabolique-04-abysses',
    title: 'Fosse des Mariannes',
    theme: 'Grands fonds',
    family: 'voronoi',
    difficulty: 4,
    palette: {
      bg: '#082f49',
      bgAccent: '#0284c7',
      cellFill: '#f0f9ff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#cffafe',
      wallColor: '#0c4a6e',
      pathColor: '#f43f5e',
      entryColor: '#10b981',
      exitColor: '#f59e0b',
      decorPrimary: '#38bdf8',
      decorSecondary: '#2dd4bf',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'abysses-v4',
        siteCount: 345,
        relaxIters: 4,
        boundaryPoly: makeOrganicCurvePoly(500, 500, 36, (a) => {
          const lobe = 1 + 0.08 * Math.sin(5 * a) + 0.05 * Math.cos(9 * a);
          return [385 * lobe, 375 * lobe];
        }),
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 930], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addBubbles(back, pal, 'abysses-bub');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-05-maelstrom',
    title: 'Maelström océanique',
    theme: 'Courants marins',
    family: 'warped',
    difficulty: 4,
    palette: {
      bg: '#eff6ff',
      bgAccent: '#1d4ed8',
      cellFill: '#ffffff',
      cellAltFill: '#dbeafe',
      cellThirdFill: '#cffafe',
      wallColor: '#1e3a8a',
      pathColor: '#e11d48',
      entryColor: '#059669',
      exitColor: '#dc2626',
      decorPrimary: '#0ea5e9',
      decorSecondary: '#6366f1',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 18,
        rows: 16,
        segs: 2,
        warpFn: (u, v) => {
          const cx = (u - 0.5) * 2;
          const cy = (v - 0.5) * 2;
          const r = Math.hypot(cx, cy);
          const swirl = 0.24 * (1 - Math.min(1, r * 0.7));
          const sx = cx * Math.cos(swirl) - cy * Math.sin(swirl);
          const sy = cx * Math.sin(swirl) + cy * Math.cos(swirl);
          const x = 500 + sx * 370 + Math.sin(v * Math.PI * 3) * 24;
          const y = 500 + sy * 365 + Math.cos(u * Math.PI * 3) * 24;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          const dc = (c + 0.5) / cols - 0.5;
          const dr = (r + 0.5) / rows - 0.5;
          return Math.hypot(dc, dr) <= 0.54;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [85, 500], exitTarget: [915, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addWavesBackdrop(back, pal);
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-06-cathedrale',
    title: 'Grande rosace royale',
    theme: 'Vitrail monumental',
    family: 'cairo',
    difficulty: 4,
    palette: {
      bg: '#1f102e',
      bgAccent: '#9333ea',
      cellFill: '#ffffff',
      cellAltFill: '#fae8ff',
      cellThirdFill: '#fef9c3',
      wallColor: '#3b0764',
      pathColor: '#dc2626',
      entryColor: '#10b981',
      exitColor: '#f59e0b',
      decorPrimary: '#f43f5e',
      decorSecondary: '#38bdf8',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 55,
        maskFn: (x, y) => Math.hypot(x - 500, y - 500) <= 385,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 930], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addFloralPetals(back, pal, 24, 375, 455);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 460, stroke: '#fbbf24', strokeWidth: 4 });
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-07-astrolabe',
    title: 'Astrolabe astronomique',
    theme: 'Instruments anciens',
    family: 'polar',
    difficulty: 4,
    palette: {
      bg: '#faf5eb',
      bgAccent: '#b45309',
      cellFill: '#fffdf7',
      cellAltFill: '#fef3c7',
      cellThirdFill: '#e0f2fe',
      wallColor: '#451a03',
      pathColor: '#1d4ed8',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#d97706',
      decorSecondary: '#0284c7',
    },
    buildMesh: () =>
      buildPolarMesh({
        rings: [1, 8, 16, 24, 24, 48, 48, 48, 48],
        maxR: 385,
        arcSegs: 2,
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 930], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCompassPoints(back, pal);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 400, stroke: '#b45309', strokeWidth: 5 });
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-08-emeraude',
    title: "Caverne d'émeraude",
    theme: 'Géode cristalline',
    family: 'hex',
    difficulty: 4,
    palette: {
      bg: '#ecfdf5',
      bgAccent: '#047857',
      cellFill: '#ffffff',
      cellAltFill: '#d1fae5',
      cellThirdFill: '#ccfbf1',
      wallColor: '#064e3b',
      pathColor: '#be185d',
      entryColor: '#15803d',
      exitColor: '#db2777',
      decorPrimary: '#10b981',
      decorSecondary: '#14b8a6',
    },
    buildMesh: () =>
      buildHexMesh({
        radius: 23.5,
        pointy: false,
        maskFn: (x, y) => {
          const dx = Math.abs(x - 500);
          const dy = Math.abs(y - 500);
          return dx <= 335 && dy <= 405 && dx / 335 + Math.max(0, dy - 180) / 225 <= 1.05;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 925], exitTarget: [500, 75] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: [[500, 55], [860, 310], [860, 690], [500, 945], [140, 690], [140, 310]],
        fill: '#a7f3d0',
        stroke: '#059669',
        strokeWidth: 4,
        opacity: 0.4,
      });
      addCornerStars(back, pal, 18, 'emeraude');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-09-phenix',
    title: 'Ailes du phénix',
    theme: 'Mythologie solaire',
    family: 'tri',
    difficulty: 4,
    palette: {
      bg: '#fff7ed',
      bgAccent: '#c2410c',
      cellFill: '#fffbeb',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#fee2e2',
      wallColor: '#7c2d12',
      pathColor: '#1d4ed8',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#f97316',
      decorSecondary: '#eab308',
    },
    buildMesh: () =>
      buildTriMesh({
        side: 50,
        maskFn: (x, y) => {
          const ax = Math.abs(x - 500);
          const dy = y - 500;
          if (dy < -375 || dy > 385) return false;
          // Deployed wings + central tail
          const wings = dy >= -330 && dy <= 130 && ax <= 415 - Math.abs(dy + 95) * 0.62;
          const body = ax <= 150 * (1 - Math.max(0, dy) / 420) + 18;
          return wings || body;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 915], exitTarget: [500, 120] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({ kind: 'circle', cx: 500, cy: 500, r: 425, stroke: '#fdba74', strokeWidth: 4, opacity: 0.55 });
      addCornerStars(back, pal, 18, 'phenix');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-10-jungle',
    title: 'Jungle amazonienne',
    theme: 'Forêt tropicale',
    family: 'voronoi',
    difficulty: 4,
    palette: {
      bg: '#f0fdf4',
      bgAccent: '#15803d',
      cellFill: '#ffffff',
      cellAltFill: '#dcfce7',
      cellThirdFill: '#fef9c3',
      wallColor: '#14532d',
      pathColor: '#dc2626',
      entryColor: '#15803d',
      exitColor: '#ca8a04',
      decorPrimary: '#22c55e',
      decorSecondary: '#f59e0b',
    },
    buildMesh: () =>
      buildVoronoiMesh({
        seedKey: 'jungle-v4',
        siteCount: 340,
        relaxIters: 4,
        boundaryPoly: makeOrganicCurvePoly(500, 500, 36, (a) => {
          const leaf = 1 + 0.09 * Math.cos(4 * a + 0.4) + 0.05 * Math.sin(7 * a);
          return [380 * leaf, 370 * leaf];
        }),
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [110, 770], exitTarget: [890, 230] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addBlossoms(back, { decorPrimary: '#f43f5e', decorSecondary: '#facc15' }, 'jungle');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-11-fjord',
    title: 'Fjord boréal',
    theme: 'Vallée glaciaire',
    family: 'warped',
    difficulty: 4,
    palette: {
      bg: '#f0f9ff',
      bgAccent: '#0369a1',
      cellFill: '#ffffff',
      cellAltFill: '#e0f2fe',
      cellThirdFill: '#e0e7ff',
      wallColor: '#0c4a6e',
      pathColor: '#e11d48',
      entryColor: '#059669',
      exitColor: '#dc2626',
      decorPrimary: '#0ea5e9',
      decorSecondary: '#14b8a6',
    },
    buildMesh: () =>
      buildWarpedMesh({
        cols: 18,
        rows: 17,
        segs: 2,
        warpFn: (u, v) => {
          const bend = Math.sin(v * Math.PI * 2.5) * 62;
          const x = 140 + u * 720 + bend * (0.55 + 0.45 * Math.sin(u * Math.PI));
          const y = 115 + v * 770 + Math.sin(u * Math.PI * 3) * 24;
          return [x, y];
        },
        maskGridFn: (c, r, cols, rows) => {
          if ((r === 0 || r === rows - 1) && (c <= 1 || c >= cols - 2)) return false;
          return true;
        },
      }),
    gateOpts: { exitAtCenter: false, entryTarget: [500, 925], exitTarget: [500, 75] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      addCornerStars(back, pal, 18, 'fjord');
      return { back, front: [] };
    },
  },
  {
    id: 'diabolique-12-minos',
    title: 'Labyrinthe de Minos',
    theme: 'Palais de Cnossos',
    family: 'cairo',
    difficulty: 4,
    palette: {
      bg: '#fef7ed',
      bgAccent: '#9a3412',
      cellFill: '#ffffff',
      cellAltFill: '#ffedd5',
      cellThirdFill: '#fef3c7',
      wallColor: '#431407',
      pathColor: '#1d4ed8',
      entryColor: '#15803d',
      exitColor: '#b91c1c',
      decorPrimary: '#c2410c',
      decorSecondary: '#ca8a04',
    },
    buildMesh: () =>
      buildCairoMesh({
        tileSize: 54,
        maskFn: (x, y) => {
          const dx = Math.abs(x - 500);
          const dy = Math.abs(y - 500);
          return dx <= 378 && dy <= 378 && dx + dy <= 555;
        },
      }),
    gateOpts: { exitAtCenter: true, entryTarget: [500, 925], exitTarget: [500, 500] },
    buildDecor: (pal) => {
      const back = makeDecorBase(pal);
      back.push({
        kind: 'polygon',
        pts: makeRegularPoly(500, 500, 456, 456, 8, Math.PI / 8),
        fill: '#fed7aa',
        stroke: '#9a3412',
        strokeWidth: 5,
        opacity: 0.45,
      });
      return { back, front: [] };
    },
  },
];

// ---------------------------------------------------------------------------
// Standalone Colorful SVG Exporter for each Pre-Cut Base Image
// ---------------------------------------------------------------------------
function renderDecorSvg(shapes) {
  return shapes
    .map((s) => {
      const op = s.opacity !== undefined ? ` opacity="${s.opacity}"` : '';
      if (s.kind === 'rect') {
        return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.strokeWidth ?? 2}"` : ''}${op}/>`;
      }
      if (s.kind === 'circle') {
        return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.strokeWidth ?? 2}"` : ''}${op}/>`;
      }
      if (s.kind === 'polygon') {
        const pts = s.pts.map((p) => `${p[0]},${p[1]}`).join(' ');
        return `<polygon points="${pts}" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.strokeWidth ?? 2}"` : ''}${op}/>`;
      }
      if (s.kind === 'polyline') {
        const pts = s.pts.map((p) => `${p[0]},${p[1]}`).join(' ');
        return `<polyline points="${pts}" fill="none" stroke="${s.stroke}" stroke-width="${s.strokeWidth ?? 4}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
      }
      return '';
    })
    .join('\n  ');
}

function renderTemplateBaseSvg(tpl) {
  const fills = [tpl.palette.cellFill, tpl.palette.cellAltFill, tpl.palette.cellThirdFill];
  const cellPolys = tpl.cells
    .map((c) => {
      const pts = c.pts.map((p) => `${p[0]},${p[1]}`).join(' ');
      return `<polygon points="${pts}" fill="${fills[c.tint] ?? fills[0]}" stroke="${tpl.palette.wallColor}" stroke-opacity="0.18" stroke-width="1.5"/>`;
    })
    .join('\n  ');

  const outerPaths = tpl.outerWalls
    .filter((w) => !w.gate)
    .map((w) => {
      const pts = w.pts.map((p) => `${p[0]},${p[1]}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="${tpl.palette.wallColor}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('\n  ');

  const [ex, ey] = tpl.entryMarker;
  const [fx, fy] = tpl.exitMarker;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tpl.viewBox} ${tpl.viewBox}">
  <title>${tpl.title} (${tpl.familyLabel}) — Base prédécoupée</title>
  ${renderDecorSvg(tpl.decorBack)}
  <g data-layer="precut-cells">
  ${cellPolys}
  </g>
  <g data-layer="outer-border">
  ${outerPaths}
  </g>
  ${renderDecorSvg(tpl.decorFront)}
  <circle cx="${ex}" cy="${ey}" r="22" fill="${tpl.palette.entryColor}" stroke="#ffffff" stroke-width="4"/>
  <circle cx="${fx}" cy="${fy}" r="22" fill="${tpl.palette.exitColor}" stroke="#ffffff" stroke-width="4"/>
</svg>
`;
}

// ---------------------------------------------------------------------------
// Generate all 36 pre-cut templates & verify every single one
// ---------------------------------------------------------------------------
fs.mkdirSync(IMAGES_DIR, { recursive: true });

const templates = [];
for (const spec of SPECS) {
  const rawMesh = spec.buildMesh();
  const mesh = attachEntryAndExit(rawMesh, spec.gateOpts);
  const { back, front } = spec.buildDecor(spec.palette);

  // Sanity verification: connectivity via BFS
  const adj = Array.from({ length: mesh.cells.length }, () => []);
  for (const e of mesh.edges) {
    adj[e.u].push(e.v);
    adj[e.v].push(e.u);
  }
  const seen = new Uint8Array(mesh.cells.length);
  const q = [mesh.entryCell];
  seen[mesh.entryCell] = 1;
  let reached = 0;
  while (q.length) {
    const cur = q.shift();
    reached++;
    for (const nb of adj[cur]) {
      if (!seen[nb]) {
        seen[nb] = 1;
        q.push(nb);
      }
    }
  }
  if (reached !== mesh.cells.length || !seen[mesh.exitCell]) {
    throw new Error(`Template ${spec.id} is disconnected (${reached}/${mesh.cells.length})!`);
  }

  const tpl = {
    id: spec.id,
    title: spec.title,
    theme: spec.theme,
    family: spec.family,
    familyLabel: FAMILY_LABELS[spec.family],
    difficulty: spec.difficulty,
    viewBox: 1000,
    palette: spec.palette,
    decorBack: back,
    decorFront: front,
    cells: mesh.cells,
    edges: mesh.edges,
    outerWalls: mesh.outerWalls,
    entryCell: mesh.entryCell,
    exitCell: mesh.exitCell,
    entryMarker: mesh.entryMarker,
    exitMarker: mesh.exitMarker,
    exitAtCenter: mesh.exitAtCenter,
  };
  templates.push(tpl);

  // Save standalone colorful pre-cut base SVG image
  fs.writeFileSync(path.join(IMAGES_DIR, `${tpl.id}.svg`), renderTemplateBaseSvg(tpl), 'utf8');
}

const jsonPath = path.join(DATA_DIR, 'templates.json');
fs.writeFileSync(jsonPath, JSON.stringify(templates), 'utf8');

// Report summary table
const byDiff = { 1: [], 2: [], 3: [], 4: [] };
for (const t of templates) byDiff[t.difficulty].push(t);
for (const d of [1, 2, 3, 4]) {
  console.log(`\n=== Difficulté ${d} (${byDiff[d].length} modèles) ===`);
  for (const t of byDiff[d]) {
    console.log(
      `  ${t.id.padEnd(28)} | ${t.family.padEnd(11)} | ${String(t.cells.length).padStart(3)} cellules | ${String(t.edges.length).padStart(3)} passages potentiels | ${t.title}`
    );
  }
}
const sizeKb = (fs.statSync(jsonPath).size / 1024).toFixed(1);
console.log(`\nÉcrit ${templates.length} modèles dans ${jsonPath} (${sizeKb} KB) + ${templates.length} images SVG dans ${IMAGES_DIR}`);
