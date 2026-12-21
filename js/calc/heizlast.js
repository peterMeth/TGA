// Vereinfachte Heizlast je Raum (angelehnt an DIN EN 12831): Transmission über Außen- und
// Trennflächen zu unbeheizt, Fenster/Türen, Boden gegen Erdreich, Dach; Lüftung über Luftwechsel.
import { area, dist, segDist, inside, edgeDist } from '../core/util.js';
import { S, floor, wallType, roomGeoArea, rev } from '../core/store.js';
import { symbol } from '../data/stammdaten.js';
import { fbhStats } from './fbh.js';

export const heated = r => r.category === 'wohn' && (r.factor ?? 1) >= 0.5;
export const roomTi = r => r.ti ?? (/bad|dusche|wc/i.test(r.name) ? S.p.heat.tiBad : heated(r) ? S.p.heat.tiWohn : S.p.heat.tiNeben);
const signed = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

let cache = { rev: -1, p: null, v: null };
export function heatLoad() {
  if (cache.rev === rev() && cache.p === S.p) return cache.v;
  const H = S.p.heat, te = H.te;
  const lv = [...S.p.floors].sort((a, b) => (a.level || 0) - (b.level || 0));
  const lowest = lv[0]?.id, top = lv.at(-1)?.id;
  const out = [];
  for (const r of S.p.rooms) {
    if (!heated(r) || !(r.poly?.length > 2)) continue;
    const ti = roomTi(r), dT = ti - te, hh = r.height ?? floor(r.floor)?.height ?? 2.5;
    const A = roomGeoArea(r), cw = signed(r.poly) > 0; // Umlaufsinn (y nach unten)
    const parts = []; let extEdges = [];
    for (let i = 0; i < r.poly.length; i++) {
      const a = r.poly[i], b = r.poly[(i + 1) % r.poly.length], L = dist(a, b); if (L < 0.05) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; if (!cw) { nx = -nx; ny = -ny; }
      const q = [m[0] + nx * 0.6, m[1] + ny * 0.6];
      const nb = S.p.rooms.find(o => o !== r && o.floor === r.floor && o.poly?.length > 2 && inside(q, o.poly));
      if (nb && heated(nb)) continue;
      const outdoor = nb && /terrasse|balkon|loggia|carport|überdach|freisitz/i.test(nb.name); // Freiflächen zählen als außen
      const b_ = nb && !outdoor ? H.bUnheated : 1;
      const w = nearestWall(r.floor, m);
      const ext = w ? (w.ext ?? wallType(w.type).ext ?? wallType(w.type).u > 0) : true;
      if (!ext && !nb) continue; // als Innenwand markiert
      const T = w ? wallType(w.type) : null; const U = T?.u > 0 ? T.u : H.uExt;
      extEdges.push({ a, b, i });
      parts.push({ kind: 'wall', name: (nb && !outdoor ? 'Wand zu ' + nb.name : 'Außenwand' + (outdoor ? ' (an ' + nb.name + ')' : '')) + (T ? ' (' + T.name + ')' : ''), A: L * hh, U, b: b_, edge: i });
    }
    // Fenster und Außentüren an diesen Kanten
    for (const it of S.p.items) {
      if (it.floor !== r.floor || it.layer !== 'arch') continue;
      const sy = symbol(it.type); if (sy.shape !== 'window' && !(sy.shape === 'door' && it.type !== 'tuer')) continue;
      const e = extEdges.find(e => segDist([it.x, it.y], e.a, e.b) < 0.45); if (!e) continue;
      const pv = k => +(it.params?.[k] ?? sy.params?.find(p => p.k === k)?.def ?? 0);
      const Ao = pv('b') * pv('h'), wall = parts.find(p => p.edge === e.i);
      if (wall) wall.A = Math.max(0, wall.A - Ao);
      parts.push({ kind: 'open', name: sy.name + (it.label ? ' ' + it.label : ''), A: Ao, U: pv('u'), b: wall?.b ?? 1, ref: it.id });
    }
    if (r.floor === lowest) parts.push({ kind: 'floor', name: 'Boden gegen Erdreich', A, U: H.uFloor, b: 0.6 });
    if (r.floor === top) parts.push({ kind: 'roof', name: 'Dach / oberste Decke', A, U: H.uRoof, b: 1 });
    for (const p of parts) p.phi = p.A * p.U * p.b * dT;
    const phiT = parts.reduce((s, p) => s + p.phi, 0);
    const V = A * hh, phiV = 0.34 * (r.n ?? H.n) * V * dT;
    // installierte Leistung im Raum
    let inst = 0; const heaters = [];
    for (const it of S.p.items) if (it.layer === 'heizung' && it.floor === r.floor && symbol(it.type).id === 'heizkoerper' && (it.room === r.id || inside([it.x, it.y], r.poly))) { const P = +(it.params?.power ?? 1200); inst += P; heaters.push({ kind: 'items', id: it.id, P }); }
    for (const hz of S.p.heats || []) if (hz.floor === r.floor && hz.poly?.length > 2 && inside(cent(hz.poly), r.poly)) { const st = fbhStats(hz, { vl: H.vl, rl: H.rl, ti }); inst += st.P; heaters.push({ kind: 'heats', id: hz.id, P: st.P }); }
    out.push({ room: r, ti, A, V, parts, phiT, phiV, phi: phiT + phiV, inst, heaters });
  }
  const total = out.reduce((s, x) => s + x.phi, 0), inst = out.reduce((s, x) => s + x.inst, 0);
  const gen = S.p.items.filter(i => i.layer === 'heizung' && symbol(i.type).id === 'erzeuger').reduce((s, i) => s + 1000 * +(i.params?.power ?? 12), 0);
  cache = { rev: rev(), p: S.p, v: { rooms: out, total, inst, gen } };
  return cache.v;
}
const cent = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
function nearestWall(fl, m) {
  let best = null, bd = 0.5;
  for (const w of S.p.walls) {
    if (w.floor !== fl) continue;
    let d;
    if (w.pts) { d = Infinity; for (let i = 1; i < w.pts.length; i++) d = Math.min(d, segDist(m, w.pts[i - 1], w.pts[i])); }
    else if (w.poly) d = inside(m, w.poly) ? 0 : edgeDist(m, w.poly);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
}
