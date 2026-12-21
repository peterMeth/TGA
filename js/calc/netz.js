// Netzprüfung: baut je Gewerk einen Graphen aus Leitungen, Symbolen und FBH-Flächen
// und findet Teilnetze, offene Leitungsenden, nicht angeschlossene Symbole und Netze ohne Quelle.
import { dist, segDist } from '../core/util.js';
import { S, floor, rev } from '../core/store.js';
import { symbol, layer } from '../data/stammdaten.js';

export const TOL = 0.1; // Fangabstand in m
export const itemRadius = it => { const sy = symbol(it.type); return sy.shape === 'rect' ? Math.max(0.2, Math.hypot(sy.w || 0.5, sy.d || 0.5) / 2) : 0.2; };
// Symbole, die keine Leitung brauchen (Funk, Batterie)
const NO_NET = new Set(['rauchmelder', 'rtr', 'wlan']);
export const needsNet = it => !NO_NET.has(it.type) && !symbol(it.type).noNet && it.layer !== 'arch';

let cache = { rev: -1, p: null, res: {} };
export function analyze(layerId) {
  if (cache.rev !== rev() || cache.p !== S.p) cache = { rev: rev(), p: S.p, res: {} };
  return cache.res[layerId] ||= build(layerId);
}

function build(layerId) {
  const P = S.p;
  const lines = P.lines.filter(l => l.layer === layerId && l.pts?.length > 1);
  const items = P.items.filter(i => i.layer === layerId);
  const heats = (P.heats || []).filter(z => z.layer === layerId);
  const nodes = [], adj = [];
  const node = (n) => { nodes.push(n); adj.push([]); return nodes.length - 1; };
  const edge = (a, b, len, ref) => { if (a === b) return; adj[a].push({ to: b, len, ref }); adj[b].push({ to: a, len, ref }); };
  // Leitungsknoten
  const lv = new Map(); // line.id -> [nodeIdx je Punkt]
  for (const ln of lines) {
    const ids = ln.pts.map((p, i) => node({ t: 'v', floor: ln.floor, p, line: ln.id, end: i === 0 || i === ln.pts.length - 1 }));
    for (let i = 1; i < ids.length; i++) edge(ids[i - 1], ids[i], dist(ln.pts[i - 1], ln.pts[i]), { kind: 'lines', id: ln.id });
    lv.set(ln.id, ids);
  }
  const itN = new Map(); for (const it of items) itN.set(it.id, node({ t: 'item', floor: it.floor, p: [it.x, it.y], item: it.id }));
  const hzN = new Map(); for (const hz of heats) hzN.set(hz.id, node({ t: 'heat', floor: hz.floor, p: hz.conn || hz.poly[0], heat: hz.id }));
  const touched = new Set();
  // Leitungspunkte ↔ andere Leitungen, Symbole
  for (const ln of lines) {
    const ids = lv.get(ln.id);
    ln.pts.forEach((p, i) => {
      const me = ids[i], isEnd = i === 0 || i === ln.pts.length - 1;
      for (const it of items) if (it.floor === ln.floor && dist(p, [it.x, it.y]) <= itemRadius(it)) { edge(me, itN.get(it.id), 0, null); touched.add(me); }
      for (const hz of heats) if (hz.floor === ln.floor && dist(p, hz.conn || hz.poly[0]) <= TOL * 2) { edge(me, hzN.get(hz.id), 0, null); touched.add(me); }
      if (!isEnd) return;
      for (const o of lines) {
        if (o === ln) continue;
        const oid = lv.get(o.id);
        if (o.floor === ln.floor) {
          let hit = false;
          o.pts.forEach((q, j) => { if (!hit && dist(p, q) <= TOL) { edge(me, oid[j], dist(p, q), null); hit = true; } });
          if (!hit) for (let j = 1; j < o.pts.length; j++) { const a = o.pts[j - 1], b = o.pts[j]; if (segDist(p, a, b) <= TOL) { edge(me, oid[j - 1], dist(p, a), null); edge(me, oid[j], dist(p, b), null); hit = true; break; } }
          if (hit) touched.add(me);
        } else {
          // Steigleitung: Endpunkte an gleicher Stelle in anderem Geschoss
          for (const j of [0, o.pts.length - 1]) if (dist(p, o.pts[j]) <= TOL) { edge(me, oid[j], Math.abs((floor(o.floor)?.level || 0) - (floor(ln.floor)?.level || 0)), null); touched.add(me); }
        }
      }
    });
  }
  // FBH-Fläche ↔ Verteiler
  for (const hz of heats) if (hz.manifold && itN.has(hz.manifold)) { const it = P.items.find(i => i.id === hz.manifold); edge(hzN.get(hz.id), itN.get(hz.manifold), dist(hz.conn || hz.poly[0], [it.x, it.y]) * 1.1, null); }
  // Teilnetze
  const comp = new Array(nodes.length).fill(-1); const comps = [];
  for (let s = 0; s < nodes.length; s++) {
    if (comp[s] >= 0) continue;
    const c = { id: comps.length, nodes: [], lines: new Set(), items: [], heats: [], floors: new Set(), sources: [] };
    const st = [s]; comp[s] = c.id;
    while (st.length) { const n = st.pop(); c.nodes.push(n); const N = nodes[n]; c.floors.add(N.floor); if (N.line) c.lines.add(N.line); if (N.item) { c.items.push(N.item); if (symbol(P.items.find(i => i.id === N.item).type).source) c.sources.push(n); } if (N.heat) c.heats.push(N.heat); for (const e of adj[n]) if (comp[e.to] < 0) { comp[e.to] = c.id; st.push(e.to); } }
    c.lines = [...c.lines]; comps.push(c);
  }
  // Abstände von der Quelle (Dijkstra) – für Spannungsfall, Fließwege
  const d = new Array(nodes.length).fill(Infinity);
  const q = []; for (const c of comps) for (const s of c.sources) { d[s] = 0; q.push(s); }
  while (q.length) { let bi = 0; for (let i = 1; i < q.length; i++) if (d[q[i]] < d[q[bi]]) bi = i; const n = q.splice(bi, 1)[0]; for (const e of adj[n]) { const nd = d[n] + e.len; if (nd < d[e.to] - 1e-9) { d[e.to] = nd; q.push(e.to); } } }
  // Befunde
  const issues = [];
  for (const ln of lines) { const ids = lv.get(ln.id); for (const k of [0, ids.length - 1]) if (!touched.has(ids[k])) issues.push({ type: 'open', msg: 'Offenes Leitungsende', ref: { kind: 'lines', id: ln.id }, floor: ln.floor, p: ln.pts[k === 0 ? 0 : ln.pts.length - 1] }); }
  const net = comps.filter(c => c.lines.length || c.heats.length > 0 && c.items.length);
  for (const c of comps) if (!c.lines.length && c.items.length === 1 && !c.heats.length) { const it = P.items.find(i => i.id === c.items[0]); if (needsNet(it)) issues.push({ type: 'lone', msg: symbol(it.type).name + ' nicht angeschlossen', ref: { kind: 'items', id: it.id }, floor: it.floor, p: [it.x, it.y] }); }
  for (const hz of heats) { const c = comps[comp[hzN.get(hz.id)]]; if (!c.lines.length && !hz.manifold) issues.push({ type: 'lone', msg: 'Fußbodenheizung ohne Anschluss (Verteiler wählen oder Leitung an den Anschlusspunkt)', ref: { kind: 'heats', id: hz.id }, floor: hz.floor, p: hz.conn || hz.poly[0] }); }
  for (const c of net) if (!c.sources.length && (c.items.length || c.heats.length)) issues.push({ type: 'nosrc', msg: `Teilnetz ohne ${SRC_NAME[layerId] || 'Quelle'}`, ref: c.lines[0] ? { kind: 'lines', id: c.lines[0] } : { kind: 'items', id: c.items[0] }, floor: [...c.floors][0], p: null, comp: c.id });
  return { layer: layerId, nodes, adj, comps, net, comp, dist: d, issues, itemNode: itN, heatNode: hzN };
}
export const SRC_NAME = { strom: 'Einspeisung (Unterverteilung)', daten: 'Netzwerkverteiler', wasser: 'Hausanschluss', abwasser: 'Fallrohr / Anschluss Kanal', heizung: 'Wärmeerzeuger', lueftung: 'Lüftungsgerät' };
export const NET_LAYERS = ['strom', 'daten', 'wasser', 'abwasser', 'heizung', 'lueftung'];
export const layerName = id => layer(id).short;
