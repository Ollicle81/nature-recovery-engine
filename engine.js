/* Nature Recovery Opportunity Engine: shared model code (browser and Node).
   Grids are row-major, row 0 at the north edge. Units: metres, British National Grid. */
(function (root) {
'use strict';

/* ---------- Classes ---------- */
// Living England 2022-23 broad habitats, folded to 15 codes
const LE = ['No data','Broadleaved woodland','Coniferous woodland','Scrub','Semi-natural grassland','Improved grassland','Arable','Bracken','Heath','Bog','Fen, marsh and swamp','Water','Bare ground','Built-up and gardens','Coastal'];
function leCode(s) {
  s = String(s || '').toLowerCase();
  if (/unimproved|acid grass|calcareous grass|neutral grass/.test(s)) return 4;
  if (/improved/.test(s)) return 5;
  if (/salt|dune|coast|shingle|sand|intertidal|cliff/.test(s)) return 14;
  if (/broadleaved|mixed.*wood|yew/.test(s)) return 1;
  if (/conifer/.test(s)) return 2;
  if (/scrub/.test(s)) return 3;
  if (/arable|horticult/.test(s)) return 6;
  if (/bracken/.test(s)) return 7;
  if (/heath/.test(s)) return 8;
  if (/bog/.test(s)) return 9;
  if (/fen|marsh|swamp/.test(s)) return 10;
  if (/water/.test(s)) return 11;
  if (/bare/.test(s)) return 12;
  if (/built|urban|garden/.test(s)) return 13;
  if (/grass/.test(s)) return 4;
  return 0;
}
// Priority Habitat Inventory groups: 1 woodland, 2 grassland, 3 wetland, 4 heath and bog, 5 coastal, 6 other
const GROUPS = ['None','Woodland','Grassland','Wetland','Heath and bog','Coastal','Other semi-natural'];
function phiOne(s) {
  s = String(s || '').toLowerCase();
  if (!s) return 0;
  if (/grazing marsh|fen|reed|swamp|flush|pond|lake|mire|rush past/.test(s)) return 3;
  if (/wood|orchard|parkland/.test(s)) return 1;
  if (/heath|bog|moor|mountain/.test(s)) return 4;
  if (/grass|meadow|pavement/.test(s)) return 2;
  if (/mud|salt|dune|shingle|cliff|coastal|lagoon|sand/.test(s)) return 5;
  return 6;
}
function phiGroup(p) {
  const m = phiOne(p.mainhabs);
  if (m && !/no main habitat/i.test(p.mainhabs || '')) return m;
  const a = String(p.addhabs || '').split(/[,;]/).map(phiOne).find(v => v && v !== 6);
  return a || 6;
}

/* Flags */
const F = { SSSI: 1, NNR: 2, LNR: 4, AW: 8, FZ2: 16, FZ3: 32 };

/* ---------- Habitat focus settings ---------- */
//                  nd  bl  cf  sc  sg  ig  ar  br  he  bo  fe  wa  ba  bu  co
const FOCUS = {
  wood:  { g: 1, name: 'woodland', T: 2000, R: [20, 1, 3, 2, 6, 10, 12, 4, 6, 12, 8, 40, 30, 80, 40], ok: [3, 5, 6, 7] },
  grass: { g: 2, name: 'grassland', T: 2000, R: [20, 12, 15, 5, 1, 4, 10, 5, 4, 8, 6, 40, 12, 80, 20], ok: [5, 6] },
  wet:   { g: 3, name: 'wetland', T: 2000, R: [20, 6, 15, 8, 4, 7, 12, 8, 6, 2, 1, 2, 20, 80, 6], ok: [5, 6] },
  heath: { g: 4, name: 'heath and bog', T: 2000, R: [20, 10, 10, 4, 3, 8, 12, 3, 1, 2, 6, 40, 8, 80, 10], ok: [2, 3, 5, 6, 7] }
};

/* ---------- Coordinates ---------- */
// WGS84 lat/lon to OSGB36 easting/northing (Helmert + Transverse Mercator, about 5 m)
function toBNG(lat, lon) {
  const rad = Math.PI / 180; let φ = lat * rad, λ = lon * rad;
  let a = 6378137, b = 6356752.3142, e2 = 1 - (b * b) / (a * a);
  let ν = a / Math.sqrt(1 - e2 * Math.sin(φ) ** 2);
  let x = ν * Math.cos(φ) * Math.cos(λ), y = ν * Math.cos(φ) * Math.sin(λ), z = (1 - e2) * ν * Math.sin(φ);
  const tx = -446.448, ty = 125.157, tz = -542.06, s = 20.4894e-6;
  const rx = -0.1502 / 3600 * rad, ry = -0.247 / 3600 * rad, rz = -0.8421 / 3600 * rad;
  const x2 = tx + (1 + s) * x - rz * y + ry * z, y2 = ty + rz * x + (1 + s) * y - rx * z, z2 = tz - ry * x + rx * y + (1 + s) * z;
  a = 6377563.396; b = 6356256.909; e2 = 1 - (b * b) / (a * a);
  const p = Math.hypot(x2, y2); φ = Math.atan2(z2, p * (1 - e2));
  for (let i = 0; i < 10; i++) { ν = a / Math.sqrt(1 - e2 * Math.sin(φ) ** 2); φ = Math.atan2(z2 + e2 * ν * Math.sin(φ), p); }
  λ = Math.atan2(y2, x2);
  const F0 = 0.9996012717, φ0 = 49 * rad, λ0 = -2 * rad, N0 = -100000, E0 = 400000, n = (a - b) / (a + b);
  const sφ = Math.sin(φ), cφ = Math.cos(φ), tφ = Math.tan(φ);
  ν = a * F0 / Math.sqrt(1 - e2 * sφ * sφ); const ρ = a * F0 * (1 - e2) / Math.pow(1 - e2 * sφ * sφ, 1.5), η2 = ν / ρ - 1;
  const dφ = φ - φ0, Sφ = φ + φ0;
  const M = b * F0 * ((1 + n + 1.25 * n * n + 1.25 * n ** 3) * dφ - (3 * n + 3 * n * n + 21 / 8 * n ** 3) * Math.sin(dφ) * Math.cos(Sφ) + (15 / 8 * n * n + 15 / 8 * n ** 3) * Math.sin(2 * dφ) * Math.cos(2 * Sφ) - 35 / 24 * n ** 3 * Math.sin(3 * dφ) * Math.cos(3 * Sφ));
  const I = M + N0, II = ν / 2 * sφ * cφ, III = ν / 24 * sφ * cφ ** 3 * (5 - tφ * tφ + 9 * η2), IIIA = ν / 720 * sφ * cφ ** 5 * (61 - 58 * tφ * tφ + tφ ** 4);
  const IV = ν * cφ, V = ν / 6 * cφ ** 3 * (ν / ρ - tφ * tφ), VI = ν / 120 * cφ ** 5 * (5 - 18 * tφ * tφ + tφ ** 4 + 14 * η2 - 58 * tφ * tφ * η2);
  const dλ = λ - λ0;
  return [E0 + IV * dλ + V * dλ ** 3 + VI * dλ ** 5, I + II * dλ ** 2 + III * dλ ** 4 + IIIA * dλ ** 6];
}
const L100 = 'VWXYZQRSTULMNOPFGHJKABCDE';
function gridRef(e, n, digits) {
  digits = digits || 8; const h = digits / 2;
  const e1 = Math.floor(e / 100000), n1 = Math.floor(n / 100000);
  if (e1 < 0 || e1 > 6 || n1 < 0 || n1 > 12) return '';
  const l1 = (19 - n1) - (19 - n1) % 5 + Math.floor((e1 + 10) / 5);
  const l2 = (19 - n1) * 5 % 25 + e1 % 5;
  const ab = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
  const f = v => String(Math.floor((v % 100000) / Math.pow(10, 5 - h))).padStart(h, '0');
  return ab[l1] + ab[l2] + ' ' + f(e) + ' ' + f(n);
}
function parseGridRef(s) {
  const m = String(s).toUpperCase().replace(/\s+/g, '').match(/^([HNOST])([A-HJ-Z])(\d{2,10})$/);
  if (!m || m[3].length % 2) return null;
  const ab = 'ABCDEFGHJKLMNOPQRSTUVWXYZ', i1 = ab.indexOf(m[1]), i2 = ab.indexOf(m[2]);
  const e100 = ((i1 - 2) % 5) * 5 + i2 % 5, n100 = 19 - Math.floor(i1 / 5) * 5 - Math.floor(i2 / 5);
  const h = m[3].length / 2, sc = Math.pow(10, 5 - h);
  const e = e100 * 100000 + (+m[3].slice(0, h) + 0.5) * sc, n = n100 * 100000 + (+m[3].slice(h) + 0.5) * sc;
  return [e, n];
}

/* ---------- Grid ---------- */
function makeGrid(cx, cy, size) {
  const cell = Math.max(10, Math.round(size / 500));
  const W = Math.round(size / cell), H = W;
  const x0 = Math.round(cx - W * cell / 2), y1 = Math.round(cy + H * cell / 2);
  return { cx, cy, size, cell, W, H, x0, y1, x1: x0 + W * cell, y0: y1 - H * cell };
}
// Even-odd scanline fill of one polygon (array of rings) at cell centres
function fillPoly(g, rings, fn) {
  let ymin = Infinity, ymax = -Infinity;
  for (const r of rings) for (const p of r) { if (p[1] < ymin) ymin = p[1]; if (p[1] > ymax) ymax = p[1]; }
  let r0 = Math.max(0, Math.ceil((g.y1 - ymax) / g.cell - 0.5)), r1 = Math.min(g.H - 1, Math.floor((g.y1 - ymin) / g.cell - 0.5));
  const xs = [];
  for (let row = r0; row <= r1; row++) {
    const y = g.y1 - (row + 0.5) * g.cell; xs.length = 0;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - g.x0) / g.cell - 0.5)), c1 = Math.min(g.W - 1, Math.floor((xs[k + 1] - g.x0) / g.cell - 0.5));
      for (let c = c0; c <= c1; c++) fn(row * g.W + c);
    }
  }
}
function eachPoly(geom, f) {
  if (!geom) return;
  if (geom.type === 'Polygon') f(geom.coordinates);
  else if (geom.type === 'MultiPolygon') for (const p of geom.coordinates) f(p);
}
// Turn the fetched layers into rasters: {cls, phi, flags, did, names}
function rasterise(g, L) {
  const N = g.W * g.H, cls = new Uint8Array(N), phi = new Uint8Array(N), flags = new Uint8Array(N), did = new Uint8Array(N), names = [''];
  for (const f of L.le || []) { const v = leCode(f.properties.prmry_h); eachPoly(f.geometry, p => fillPoly(g, p, i => { cls[i] = v; })); }
  // PHI: smaller polygons last so they win over big mosaics
  const ph = (L.phi || []).slice().sort((a, b) => (b.properties.areaha || 0) - (a.properties.areaha || 0));
  for (const f of ph) { const v = phiGroup(f.properties); eachPoly(f.geometry, p => fillPoly(g, p, i => { phi[i] = v; })); }
  const des = [['sssi', F.SSSI], ['nnr', F.NNR], ['lnr', F.LNR]];
  for (const [k, bit] of des) for (const f of L[k] || []) {
    const nm = String(f.properties.label || f.properties.name || '').trim();
    let id = nm ? names.indexOf(nm) : 0; if (nm && id < 0 && names.length < 255) { names.push(nm); id = names.length - 1; }
    eachPoly(f.geometry, p => fillPoly(g, p, i => { flags[i] |= bit; if (id > 0 && (!did[i] || bit !== F.LNR)) did[i] = id; }));
  }
  for (const f of L.aw || []) eachPoly(f.geometry, p => fillPoly(g, p, i => { flags[i] |= F.AW; }));
  for (const f of L.fz || []) { const bit = /3/.test(f.properties.flood_zone) ? F.FZ3 | F.FZ2 : F.FZ2; eachPoly(f.geometry, p => fillPoly(g, p, i => { flags[i] |= bit; })); }
  return { cls, phi, flags, did, names };
}

/* ---------- Run-length packing for presets ---------- */
function pack(a) { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i] && j - i < 65535) j++; o.push(a[i], j - i); i = j; } return o; }
function unpack(o, N) { const a = new Uint8Array(N); let k = 0; for (let i = 0; i < o.length; i += 2) { a.fill(o[i], k, k + o[i + 1]); k += o[i + 1]; } return a; }

/* ---------- Graph tools ---------- */
function heap(cap) {
  let k = new Float64Array(cap), v = new Int32Array(cap), n = 0;
  return {
    get size() { return n; },
    push(key, val) {
      if (n === k.length) { const k2 = new Float64Array(n * 2), v2 = new Int32Array(n * 2); k2.set(k); v2.set(v); k = k2; v = v2; }
      let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val;
    },
    pop() {
      const top = v[0], tk = k[0]; n--; const lk = k[n], lv = v[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv; heap.lastKey = tk; return top;
    }
  };
}
const NB = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]];

function patches(g, core) {
  const N = g.W * g.H, lab = new Int32Array(N).fill(-1), area = [], q = new Int32Array(N);
  let n = 0;
  for (let s = 0; s < N; s++) if (core[s] && lab[s] < 0) {
    let h = 0, t = 0; q[t++] = s; lab[s] = n; let c = 0;
    while (h < t) { const i = q[h++]; c++; const x = i % g.W, y = (i / g.W) | 0;
      for (const [dx, dy] of NB) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.W || Y >= g.H) continue; const j = Y * g.W + X; if (core[j] && lab[j] < 0) { lab[j] = n; q[t++] = j; } } }
    area.push(c * g.cell * g.cell / 1e4); n++;
  }
  return { lab, area, n };
}
// Multi-source least-cost spread from every core cell
function spread(g, core, R, lab) {
  const N = g.W * g.H, dist = new Float64Array(N).fill(Infinity), src = new Int32Array(N).fill(-1), pred = new Int32Array(N).fill(-1), H = heap(N);
  for (let i = 0; i < N; i++) if (core[i]) { dist[i] = 0; src[i] = lab[i]; H.push(0, i); }
  while (H.size) {
    const i = H.pop(); const d = heap.lastKey; if (d > dist[i]) continue;
    const x = i % g.W, y = (i / g.W) | 0;
    for (const [dx, dy, m] of NB) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.W || Y >= g.H) continue;
      const j = Y * g.W + X; if (core[j]) continue; const nd = d + (R[i] + R[j]) / 2 * g.cell * m;
      if (nd < dist[j]) { dist[j] = nd; src[j] = src[i]; pred[j] = i; H.push(nd, j); } }
  }
  return { dist, src, pred };
}
// Cheapest link between every pair of patches whose cost zones meet
function links(g, sp, R) {
  const best = new Map();
  for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
    const a = y * g.W + x, sa = sp.src[a]; if (sa < 0) continue;
    for (const [dx, dy, m] of [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2]]) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y >= g.H || X >= g.W) continue;
      const b = Y * g.W + X, sb = sp.src[b]; if (sb < 0 || sb === sa) continue;
      const c = sp.dist[a] + sp.dist[b] + (R[a] + R[b]) / 2 * g.cell * m;
      const key = sa < sb ? sa * 100000 + sb : sb * 100000 + sa, cur = best.get(key);
      if (!cur || c < cur.c) best.set(key, { p: Math.min(sa, sb), q: Math.max(sa, sb), c, a, b });
    }
  }
  return [...best.values()];
}
function uf(n) { const p = new Int32Array(n); for (let i = 0; i < n; i++) p[i] = i; const f = i => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; }; return { f, u(a, b) { a = f(a); b = f(b); if (a !== b) p[a] = b; return a !== b; } }; }
function networks(pt, lk, T) {
  const U = uf(pt.n); for (const l of lk) if (l.c <= T) U.u(l.p, l.q);
  const net = new Map(); for (let i = 0; i < pt.n; i++) { const r = U.f(i); net.set(r, (net.get(r) || 0) + pt.area[i]); }
  return { U, net };
}
// Per-cell network id (core cells and cells within the functional distance), and which id is largest
function netMap(g, pt, sp, nw, T, core) {
  const N = g.W * g.H, m = new Int32Array(N).fill(-1); let big = -1, bv = -1;
  for (const [r, a] of nw.net) if (a > bv) { bv = a; big = r; }
  for (let i = 0; i < N; i++) { if (core[i]) m[i] = nw.U.f(pt.lab[i]); else if (sp.src[i] >= 0 && sp.dist[i] <= T / 2) m[i] = nw.U.f(sp.src[i]); }
  return { m, big };
}
function summary(pt, nw) {
  const total = pt.area.reduce((s, v) => s + v, 0); const sizes = [...nw.net.values()].sort((a, b) => b - a);
  return { ha: total, patches: pt.area.filter(a => a >= 0.1).length, nets: sizes.filter(a => a >= 1).length, largest: sizes[0] || 0, share: total ? (sizes[0] || 0) / total : 0 };
}

/* ---------- The model ---------- */
function run(g, d, focusKey, budgetPct) {
  const fc = FOCUS[focusKey], N = g.W * g.H;
  const R = new Float32Array(N), core = new Uint8Array(N);
  let land = 0;
  for (let i = 0; i < N; i++) { core[i] = d.phi[i] === fc.g ? 1 : 0; R[i] = core[i] ? 1 : fc.R[d.cls[i]]; if (d.cls[i] && d.cls[i] !== 11) land++; }
  const pt = patches(g, core), sp = spread(g, core, R, pt.lab), lk = links(g, sp, R);
  const nw = networks(pt, lk, fc.T), before = summary(pt, nw);

  // Where creation is allowed: listed cover, not already priority habitat, not SSSI or NNR
  const okc = new Uint8Array(15); for (const c of fc.ok) okc[c] = 1;
  const ok = new Uint8Array(N);
  for (let i = 0; i < N; i++) ok[i] = okc[d.cls[i]] && !d.phi[i] && !(d.flags[i] & (F.SSSI | F.NNR)) && !(focusKey !== 'wood' && d.flags[i] & F.AW) ? 1 : 0;

  // Patch weights: designated or ancient patches count for more
  const pdes = new Uint8Array(pt.n), pname = new Int32Array(pt.n);
  for (let i = 0; i < N; i++) if (core[i]) { const p = pt.lab[i]; if (d.flags[i] & (F.SSSI | F.NNR | F.LNR | F.AW)) pdes[p] = 1; if (d.did[i] && !pname[p]) pname[p] = d.did[i]; }

  // Joined: pick links greedily that merge separate networks most cheaply
  const U = uf(pt.n), nets = new Map(); for (const l of lk) if (l.c <= fc.T) U.u(l.p, l.q);
  const netArea = () => { nets.clear(); for (let i = 0; i < pt.n; i++) { const r = U.f(i); nets.set(r, (nets.get(r) || 0) + pt.area[i]); } };
  const Tmax = fc.T * 10, chosen = [];
  let cand = lk.filter(l => l.c > fc.T && l.c <= Tmax);
  for (let k = 0; k < 14 && cand.length; k++) {
    netArea(); let bi = -1, bv = 0;
    cand.forEach((l, j) => { const A = U.f(l.p), B = U.f(l.q); if (A === B) return; const v = Math.min(nets.get(A), nets.get(B)) / l.c; if (v > bv) { bv = v; bi = j; } });
    if (bi < 0) break; const l = cand[bi]; cand.splice(bi, 1);
    if (Math.min(nets.get(U.f(l.p)), nets.get(U.f(l.q))) < 0.5) continue;
    U.u(l.p, l.q); chosen.push(l);
  }
  const join = new Float32Array(N), path = new Int16Array(N).fill(-1), wid = Math.max(1, Math.round(30 / g.cell));
  chosen.forEach((l, k) => {
    const w = 1 - 0.4 * k / Math.max(1, chosen.length - 1), cells = [];
    l.ends = []; l.halves = [];
    for (let s of [l.a, l.b]) { let last = s; const h = []; while (s >= 0 && !core[s]) { cells.push(s); h.push(s); last = s; s = sp.pred[s]; } if (s >= 0) h.push(s); l.ends.push(last); l.halves.push(h); }
    l.cells = cells; l.len = cells.length * g.cell;
    l.barrier = cells.filter(i => d.cls[i] === 13 || d.cls[i] === 11).length * g.cell;
    for (const i of cells) { path[i] = k; const x = i % g.W, y = (i / g.W) | 0;
      for (let dy = -wid; dy <= wid; dy++) for (let dx = -wid; dx <= wid; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.W || Y >= g.H || dx * dx + dy * dy > wid * wid + 1) continue;
        const j = Y * g.W + X; const v = w * (1 - 0.25 * Math.hypot(dx, dy) / wid); if (v > join[j]) join[j] = v; } }
  });

  // Bigger: buffer existing patches, weighted to designated or ancient ones
  const B = 1200, score = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!ok[i]) continue;
    let big = 0; if (sp.dist[i] <= B && sp.src[i] >= 0) big = (1 - sp.dist[i] / B) * (pdes[sp.src[i]] ? 0.85 : 0.6);
    let s = Math.max(join[i], big);
    if (focusKey === 'wet') s *= d.flags[i] & F.FZ3 ? 1.15 : d.flags[i] & F.FZ2 ? 1 : 0.35;
    if (focusKey === 'wood' && d.flags[i] & F.FZ2) s *= 1.08;
    score[i] = s;
  }

  // Spend the land budget on the best cells
  const budget = Math.round(land * budgetPct / 100), idx = [];
  for (let i = 0; i < N; i++) if (score[i] > 0.05) idx.push(i);
  idx.sort((a, b) => score[b] - score[a]);
  const pick = new Uint8Array(N); for (let k = 0; k < Math.min(budget, idx.length); k++) pick[idx[k]] = 1;

  // Group picked cells into sites
  const st = patches(g, pick), sites = [];
  for (let s = 0; s < st.n; s++) sites.push({ id: s, ha: st.area[s], sc: 0, n: 0, ex: 0, ny: 0, cov: new Float64Array(15), fz: 0, link: new Set(), big: 0, near: new Map() });
  for (let i = 0; i < N; i++) { const s = st.lab[i]; if (s < 0) continue; const o = sites[s];
    o.sc += score[i]; o.n++; o.ex += i % g.W; o.ny += (i / g.W) | 0; o.cov[d.cls[i]]++; if (d.flags[i] & F.FZ2) o.fz++;
    if (path[i] >= 0) o.link.add(path[i]);
    if (sp.src[i] >= 0 && sp.dist[i] <= B) { o.big++; }
  }
  // Link membership by corridor overlap
  chosen.forEach((l, k) => { const seen = new Set(); for (const i of l.cells) { const x = i % g.W, y = (i / g.W) | 0;
    for (let dy = -wid; dy <= wid; dy++) for (let dx = -wid; dx <= wid; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.W || Y >= g.H) continue; const s = st.lab[Y * g.W + X]; if (s >= 0 && !seen.has(s)) { seen.add(s); sites[s].link.add(k); } } } });
  // Nearby designated names (within about 250 m)
  const rr = Math.round(250 / g.cell);
  for (const o of sites) o.cx = o.ex / o.n, o.cy = o.ny / o.n;
  const top = sites.filter(o => o.ha >= 0.5).sort((a, b) => b.sc - a.sc).slice(0, 8);
  for (const o of top) {
    for (let y = Math.max(0, Math.round(o.cy) - rr); y <= Math.min(g.H - 1, Math.round(o.cy) + rr); y++)
      for (let x = Math.max(0, Math.round(o.cx) - rr); x <= Math.min(g.W - 1, Math.round(o.cx) + rr); x++) { const v = d.did[y * g.W + x]; if (v) o.near.set(v, (o.near.get(v) || 0) + 1); }
    o.e = g.x0 + (o.cx + 0.5) * g.cell; o.nn = g.y1 - (o.cy + 0.5) * g.cell; o.ref = gridRef(o.e, o.nn, 8);
    let mc = 0; for (let c = 1; c < 15; c++) if (o.cov[c] > o.cov[mc]) mc = c; o.now = mc;
    o.fzShare = o.fz / o.n; o.kind = o.link.size ? 'Joined' : 'Bigger';
    o.patch = sp.src[Math.round(o.cy) * g.W + Math.round(o.cx)];
    o.names = [...o.near.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => d.names[e[0]]);
    o.links = [...o.link].map(k => chosen[k]).filter(Boolean);
    o.joins = new Set(); for (const l of o.links) { o.joins.add(l.p); o.joins.add(l.q); }
  }
  top.forEach((o, k) => o.letter = 'ABCDEFGH'[k]);

  // After: treat picked cells as new habitat and re-measure
  const core2 = new Uint8Array(N); for (let i = 0; i < N; i++) core2[i] = core[i] || pick[i];
  const R2 = new Float32Array(N); for (let i = 0; i < N; i++) R2[i] = core2[i] ? 1 : R[i];
  const pt2 = patches(g, core2), sp2 = spread(g, core2, R2, pt2.lab), lk2 = links(g, sp2, R2), nw2 = networks(pt2, lk2, fc.T), after = summary(pt2, nw2);
  const net1 = netMap(g, pt, sp, nw, fc.T, core), net2 = netMap(g, pt2, sp2, nw2, fc.T, core2);
  // Patch area of new habitat only
  let newHa = 0; for (let i = 0; i < N; i++) if (pick[i]) newHa += g.cell * g.cell / 1e4;

  // Land cover shares
  const cov = new Float64Array(15); for (let i = 0; i < N; i++) cov[d.cls[i]]++;
  const desig = new Map(); for (let i = 0; i < N; i++) if (d.did[i]) desig.set(d.did[i], (desig.get(d.did[i]) || 0) + 1);
  let aw = 0, fz = 0; for (let i = 0; i < N; i++) { if (d.flags[i] & F.AW) aw++; if (d.flags[i] & F.FZ2) fz++; }
  return { net1, net2, fc, focusKey, core, pick, score, join, path, dist: sp.dist, src: sp.src, nwU: nw.U, pt, chosen, sites: top, allSites: sites.filter(o => o.ha >= 0.5).length,
    before, after, newHa, landHa: land * g.cell * g.cell / 1e4, cov, N, pname, pdes,
    desig: [...desig.entries()].sort((a, b) => b[1] - a[1]).map(e => ({ name: d.names[e[0]], ha: e[1] * g.cell * g.cell / 1e4 })),
    awHa: aw * g.cell * g.cell / 1e4, fzHa: fz * g.cell * g.cell / 1e4 };
}

/* ---------- Live data (Defra Data Services Platform, open, CORS) ---------- */
const WFS = 'https://environment.data.gov.uk/spatialdata/';
const LAYERS = {
  phi: ['priority-habitat-inventory-england', 'dataset-92b43165-0dd0-4e69-a712-1e49bb5aa0d0:Priority_Habitat_Inventory_England'],
  sssi: ['sites-of-special-scientific-interest-england', 'dataset-ba8dc201-66ef-4983-9d46-7378af21027e:Sites_of_Special_Scientific_Interest_England'],
  nnr: ['national-nature-reserves-england', 'dataset-ff213e4c-423a-4d7e-9e6f-b220600a8db3:National_Nature_Reserves_England'],
  lnr: ['local-nature-reserves-england', 'dataset-9364d6af-927e-4349-b4c3-dbaf7acb842d:Local_Nature_Reserves_England'],
  aw: ['ancient-woodland-england', 'dataset-f425f1e1-fc18-4b5a-88d8-76934125627c:Ancient_Woodland_England'],
  fz: ['flood-map-for-planning-flood-zones', 'dataset-04532375-a198-476e-985e-0579a0a11b47:Flood_Zones_2_3_Rivers_and_Sea']
};
// Living England 2022-23 comes in 13 zones; extents in km of BNG
const LEZ = { 1: [291, 446, 409, 579], 2: [342, 501, 469, 658], 3: [313, 366, 439, 526], 4: [418, 334, 531, 525], 5: [319, 254, 441, 387], 6: [390, 277, 504, 445], 7: [475, 259, 581, 471], 8: [514, 197, 664, 353], 9: [418, 171, 554, 309], 10: [431, 92, 647, 239], 11: [313, 115, 464, 293], 12: [329, 66, 567, 233], 13: [74, -4, 344, 161] };
function wfsUrl(slug, type, g, start, count) {
  return WFS + slug + '/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=' + encodeURIComponent(type) + '&outputFormat=application/json&srsName=urn:ogc:def:crs:EPSG::27700&bbox=' + [g.x0, g.y0, g.x1, g.y1].join(',') + ',urn:ogc:def:crs:EPSG::27700&count=' + count + '&startIndex=' + start;
}
function layerList(g) {
  const out = Object.entries(LAYERS).map(([k, v]) => ({ key: k, slug: v[0], type: v[1] }));
  for (const z in LEZ) { const b = LEZ[z]; if (g.x1 / 1000 > b[0] && g.x0 / 1000 < b[2] && g.y1 / 1000 > b[1] && g.y0 / 1000 < b[3]) out.push({ key: 'le', slug: 'living-england-2022-23', type: 'dataset-042f14b2-3076-420d-b604-9657c0398fae:Living_England_2022_2023_Zone_' + z }); }
  return out;
}


/* ---------- Vector geometry (for drawing; the model itself stays on the grid) ---------- */
// Douglas-Peucker on an array of [x,y]
function dp(p, tol) {
  const n = p.length; if (n < 4) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]], t2 = tol * tol;
  while (st.length) {
    const [a, b] = st.pop(); const ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay, l2 = dx * dx + dy * dy; let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { let t = l2 ? ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + t * dx - p[i][0], ey = ay + t * dy - p[i][1], d = ex * ex + ey * ey; if (d > md) { md = d; mi = i; } }
    if (md > t2) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
// Sutherland-Hodgman against the rectangle [lo,hi]^2
function clipRect(pts, lo, hi) {
  const edges = [[0, 1, lo], [0, -1, -hi], [1, 1, lo], [1, -1, -hi]];
  for (const [ax, sg, c] of edges) {
    const out = [], n = pts.length; if (!n) break;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], ina = sg * a[ax] >= c, inb = sg * b[ax] >= c;
      if (ina) out.push(a);
      if (ina !== inb) { const bnd = c * sg, u = (bnd - a[ax]) / (b[ax] - a[ax]), q = [0, 0]; q[ax] = bnd; q[1 - ax] = a[1 - ax] + u * (b[1 - ax] - a[1 - ax]); out.push(q); }
    }
    pts = out;
  }
  return pts;
}
function area2(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; }
// Compact form: [class, areaHa, ring, ring...]; a ring is delta-coded integer metres from the grid's NW corner, y down
function vectorise(L, g, tolLE, tolPHI) {
  const out = { le: [], phi: [] }, lo = -80, hi = g.size + 80;
  const push = (arr, c, a, f, tol, minA) => eachPoly(f.geometry, poly => {
    const rings = [];
    poly.forEach((r, k) => {
      let q = r.slice(0, -1).map(p => [p[0] - g.x0, g.y1 - p[1]]);
      q = clipRect(q, lo, hi); if (q.length < 3) return; q = dp(q.concat([q[0]]), tol); q.pop(); if (q.length < 3 || area2(q) < minA) return;
      const flat = []; let px = 0, py = 0; for (const p of q) { const x = Math.round(p[0]), y = Math.round(p[1]); flat.push(x - px, y - py); px = x; py = y; }
      rings.push(flat);
    });
    if (rings.length) arr.push([c, Math.round(a * 100) / 100, ...rings]);
  });
  for (const f of L.le || []) { const c = leCode(f.properties.prmry_h); if (c) push(out.le, c, 0, f, tolLE || 5, 60); }
  for (const f of L.phi || []) push(out.phi, phiGroup(f.properties), f.properties.areaha || 0, f, tolPHI || 2, 20);
  out.le.sort((a, b) => a[0] - b[0]); out.phi.sort((a, b) => b[1] - a[1]);
  return out;
}
function decodeVec(enc) {
  const dec = list => list.map(([c, a, ...rs]) => ({ c, a, rings: rs.map(r => { const o = new Float32Array(r.length); let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o[i] = x; o[i + 1] = y; } return o; }) }));
  return { le: dec(enc.le), phi: dec(enc.phi) };
}
// Corner cutting: turns stair-stepped pixel edges into soft curves
function chaikin(r, it) {
  for (; it > 0; it--) {
    const n = r.length / 2, o = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, x0 = r[2 * i], y0 = r[2 * i + 1], x1 = r[2 * j], y1 = r[2 * j + 1];
      o[4 * i] = .75 * x0 + .25 * x1; o[4 * i + 1] = .75 * y0 + .25 * y1; o[4 * i + 2] = .25 * x0 + .75 * x1; o[4 * i + 3] = .25 * y0 + .75 * y1; }
    r = o;
  }
  return r;
}
function chaikinOpen(pts, it) {
  for (; it > 0; it--) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]); } o.push(pts[pts.length - 1]); pts = o; }
  return pts;
}

// Inverse of toBNG by Newton iteration (about 1 m)
function fromBNG(e, n) {
  let lat = 53, lon = -2 + (e - 400000) / (111320 * Math.cos(53 * Math.PI / 180));
  for (let i = 0; i < 6; i++) {
    const [e0, n0] = toBNG(lat, lon), h = 1e-5, [e1, n1] = toBNG(lat + h, lon), [e2, n2] = toBNG(lat, lon + h);
    const a = (e1 - e0) / h, b = (e2 - e0) / h, c = (n1 - n0) / h, d = (n2 - n0) / h, det = a * d - b * c, de = e - e0, dn = n - n0;
    lat += (d * de - b * dn) / det; lon += (-c * de + a * dn) / det;
  }
  return [lat, lon];
}
const api = { fromBNG, vectorise, decodeVec, chaikin, chaikinOpen, LE, GROUPS, FOCUS, F, leCode, phiGroup, toBNG, gridRef, parseGridRef, makeGrid, rasterise, pack, unpack, run, wfsUrl, layerList };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NRE = api;
})(typeof self !== 'undefined' ? self : this);
