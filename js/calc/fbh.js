// Fußbodenheizung: Verlegemuster (Mäander, Schnecke) und Kennwerte einer Heizfläche
import { area, bbox, dist, polyLen, edgeDist } from '../core/util.js';

export const FBH_PATTERNS = { meander: 'Mäander', snail: 'Schnecke (bifilar)' };
export const FBH_SPACINGS = [0.10, 0.15, 0.20, 0.25, 0.30];
// Wärmeleitwert K_H in W/(m²K) je Verlegeabstand – Näherung für Nassestrich 45 mm mit Fliesen (EN 1264)
const KH = [[0.10, 6.7], [0.15, 5.9], [0.20, 5.2], [0.25, 4.6], [0.30, 4.0]];
const kh = va => { if (va <= KH[0][0]) return KH[0][1]; for (let i = 1; i < KH.length; i++) if (va <= KH[i][0]) { const [a, ka] = KH[i - 1], [b, kb] = KH[i]; return ka + (kb - ka) * (va - a) / (b - a); } return KH.at(-1)[1]; };

// Muster im (eingerückten) Rechteck der Fläche, Start in der Ecke nahe am Anschluss.
// Gibt Vorlauf- und Rücklauf-Pfad zurück; die Darstellung wird mit dem Umriss beschnitten.
export function fbhPaths(hz) {
  const b = bbox(hz.poly), r = hz.edge ?? 0.1, va = Math.max(0.05, hz.spacing || 0.15);
  const conn = hz.conn || hz.poly[0];
  const swap = hz.dir === 'v' || (hz.dir !== 'h' && b.h > b.w);
  const W = swap ? b.h : b.w, H = swap ? b.w : b.h;
  const fx = conn[0] > b.x + b.w / 2, fy = conn[1] > b.y + b.h / 2;
  const map = ([u, v]) => { let [x, y] = swap ? [v, u] : [u, v]; if (fx) x = b.w - x; if (fy) y = b.h - y; return [+(b.x + x).toFixed(3), +(b.y + y).toFixed(3)]; };
  let sup = [], ret = [];
  if ((hz.pattern || 'meander') === 'snail') {
    const spiral = o => { const p = 2 * va; let a = o, t = o, c = W - o, d = H - o; const pts = [[a, t]]; for (let n = 0; n < 400 && c - a > 1e-6 && d - t > 1e-6; n++) { pts.push([c, t], [c, d], [a, d]); t += p; if (d - t < 1e-6) break; pts.push([a, t]); a += p; c -= p; d -= p; } return pts; };
    sup = spiral(r); ret = spiral(r + va).reverse();
    if (sup.length && ret.length) sup.push(ret[0]);
  } else {
    const xs = r + va, xe = W - r; const lines = [];
    for (let v = r; v <= H - r + 1e-6; v += va) lines.push(v);
    lines.forEach((v, i) => { if (i % 2 === 0) sup.push([xs, v], [xe, v]); else sup.push([xe, v], [xs, v]); });
    const last = lines.at(-1) ?? r;
    ret = [sup.at(-1) || [xs, last], [r, last], [r, r]];
    sup.unshift([r, r]);
  }
  return { sup: sup.map(map), ret: ret.map(map), start: map([r, r]) };
}

// Kennwerte: Netto-Fläche, Rohrlänge (A/VA + Anbindung), Leistung aus Heizmittelübertemperatur
export function fbhStats(hz, { vl = 35, rl = 28, ti = 20, manifold = null } = {}) {
  const A = area(hz.poly), per = polyLen([...hz.poly, hz.poly[0]]);
  const r = hz.edge ?? 0.1, va = hz.spacing || 0.15;
  const net = Math.max(0, A - per * r);
  const conn = hz.conn || hz.poly[0];
  const anb = manifold ? 2 * dist(conn, [manifold.x, manifold.y]) * 1.1 : 0; // Vor- und Rücklauf, 10 % Zuschlag
  const pipe = net / va + anb;
  const dT = vl > ti && rl > ti && vl !== rl ? (vl - rl) / Math.log((vl - ti) / (rl - ti)) : Math.max(0, (vl + rl) / 2 - ti);
  let q = kh(va) * dT; const limited = q > 100; if (limited) q = 100; // Grenzwert Oberflächentemperatur ≈ 29 °C
  const circuits = Math.max(1, Math.ceil(pipe / 100)); // max. ca. 100 m je Heizkreis bei 16 mm
  return { A, net, pipe, anb, q, P: q * net, dT, circuits, limited, kh: kh(va) };
}
// Punkt auf dem Umriss, der p am nächsten ist (für den Anschluss)
export function nearestOnPoly(p, poly) {
  let best = poly[0], bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); const q = [a[0] + t * dx, a[1] + t * dy];
    const d = dist(p, q); if (d < bd) { bd = d; best = q; }
  }
  return [+best[0].toFixed(3), +best[1].toFixed(3)];
}
export { edgeDist };
