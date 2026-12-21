// Stationäre Simulation je Gewerk (Näherungen zur Auslegung), aufbauend auf der Netzprüfung
import { S, floor } from '../core/store.js';
import { symbol, lineType } from '../data/stammdaten.js';
import { analyze } from './netz.js';
import { fbhStats } from './fbh.js';
import { heatLoad } from './heizlast.js';

const item = id => S.p.items.find(i => i.id === id);
const par = (it, k, d = 0) => { const v = it.params?.[k]; if (v != null && v !== '') return +v; const p = symbol(it.type).params?.find(p => p.k === k); return p?.def != null ? +p.def : d; };
const lineTypesIn = c => [...new Set(c.lines.map(id => S.p.lines.find(l => l.id === id)).filter(Boolean).map(l => l.type))].map(t => lineType(S.p.lines.find(l => l.type === t)?.layer, t)).filter(Boolean);
const len = c => c.lines.reduce((s, id) => { const l = S.p.lines.find(x => x.id === id); let L = 0; for (let i = 1; i < l.pts.length; i++) L += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); return s + L; }, 0);
const velocity = (lps, di) => di ? (lps / 1000) / (Math.PI * (di / 1000) ** 2 / 4) : null; // m/s

// Ergebnis: [{ comp, title, rows: [[Größe, Wert, Einheit, status?]], warn: [..] }]
export function simulate(layerId) {
  const A = analyze(layerId); const out = [];
  for (const c of A.net) {
    const its = c.items.map(item);
    const srcs = its.filter(i => symbol(i.type).source);
    const res = { comp: c, title: (srcs[0] ? symbol(srcs[0].type).name : 'Teilnetz ohne Quelle') + ' · ' + [...c.floors].join(', '), rows: [], warn: [] };
    res.rows.push(['Leitungslänge', len(c), 'm'], ['Anschlüsse / Geräte', its.length - srcs.length + c.heats.length, 'Stk']);
    if (!srcs.length) res.warn.push('Keine Quelle im Netz – Simulation nur eingeschränkt.');
    const fn = SIM[layerId]; if (fn) fn(c, its, srcs, res, A);
    out.push(res);
  }
  return { A, out };
}

const SIM = {
  strom(c, its, srcs, res, A) {
    const g = S.p.heat.simul ?? 0.6; let P = 0, worst = null;
    const lts = lineTypesIn(c); const cs = Math.min(...lts.map(t => t.cs || 1.5), 99);
    for (const it of its) {
      if (symbol(it.type).source) continue;
      const p = par(it, 'power'); P += p;
      const L = A.dist[A.itemNode.get(it.id)];
      if (!isFinite(L) || !p) continue;
      const three = p > 4600; // Drehstrom ab 4,6 kW (z. B. Herd)
      const I = three ? p / (Math.sqrt(3) * 400) : p / 230;
      const du = three ? Math.sqrt(3) * L * I / (56 * cs) / 400 * 100 : 2 * L * I / (56 * cs) / 230 * 100;
      if (!worst || du > worst.du) worst = { du, it, L, I };
    }
    const fuse = srcs[0] ? par(srcs[0], 'fuse', 35) : null;
    const I = g * P / (Math.sqrt(3) * 400);
    res.rows.push(['Anschlussleistung Σ', P / 1000, 'kW'], ['Gleichzeitigkeit', g, ''], ['Bemessungsleistung', g * P / 1000, 'kW'], ['Strom je Außenleiter (3~)', I, 'A']);
    if (fuse) res.rows.push(['Absicherung Verteiler', fuse, 'A', I <= fuse ? 'ok' : 'warn']);
    if (worst) res.rows.push([`Spannungsfall ungünstigster Verbraucher (${symbol(worst.it.type).name}, ${worst.L.toFixed(1)} m, ${cs} mm²)`, worst.du, '%', worst.du <= 3 ? 'ok' : 'warn']);
    if (worst && worst.du > 3) res.warn.push('Spannungsfall über 3 % – größeren Querschnitt oder kürzere Leitung wählen.');
    if (fuse && I > fuse) res.warn.push('Bemessungsstrom über der Absicherung des Verteilers.');
  },
  wasser(c, its, srcs, res, A) {
    // Spitzendurchfluss nach DIN 1988-300 (Wohngebäude): VS = 1,48 · ΣVR^0,19 − 0,94
    const VR = its.filter(i => !symbol(i.type).source).reduce((s, i) => s + par(i, 'flow'), 0);
    const VS = VR <= 0.2 ? VR : 1.48 * VR ** 0.19 - 0.94;
    res.rows.push(['Summe Berechnungsdurchfluss ΣVR', VR, 'l/s'], ['Spitzendurchfluss VS', VS, 'l/s']);
    // Hauptleitung (größter Ø) bei Spitzendurchfluss, kleinere Rohre als Einzelzuleitung (größte Entnahmestelle)
    const lts = lineTypesIn(c).filter(t => t.di).sort((a, b) => b.di - a.di); const vrMax = Math.max(0, ...its.filter(i => !symbol(i.type).source).map(i => par(i, 'flow')));
    lts.forEach((t, i) => { const q = i === 0 ? VS : Math.min(VS, vrMax), v = velocity(q, t.di); res.rows.push([`Fließgeschwindigkeit ${t.name} (${i === 0 ? 'Hauptleitung bei VS' : 'Einzelzuleitung'})`, v, 'm/s', v <= 2 ? 'ok' : 'warn']); if (v > 2) res.warn.push(`${t.name}: über 2 m/s – größeren Ø wählen.`); });
    let far = 0; for (const it of its) { const L = A.dist[A.itemNode.get(it.id)]; if (isFinite(L)) far = Math.max(far, L); }
    if (srcs.length) res.rows.push(['Längster Fließweg', far, 'm']);
    if (srcs[0]) res.rows.push(['Versorgungsdruck', par(srcs[0], 'p', 4), 'bar']);
  },
  abwasser(c, its, srcs, res) {
    const DU = its.filter(i => !symbol(i.type).source).reduce((s, i) => s + par(i, 'du', DU_DEF[i.type] ?? 0.5), 0);
    const Qww = 0.5 * Math.sqrt(DU); // K = 0,5 Wohnungen
    res.rows.push(['Summe Anschlusswerte ΣDU', DU, 'l/s'], ['Schmutzwasserabfluss Qww (K = 0,5)', Qww, 'l/s']);
  },
  heizung(c, its, srcs, res, A) {
    const gen = srcs.filter(i => i.type === 'erzeuger');
    const vl = gen[0] ? par(gen[0], 'vl', S.p.heat.vl) : S.p.heat.vl, rl = gen[0] ? par(gen[0], 'rl', S.p.heat.rl) : S.p.heat.rl;
    let Phk = 0; for (const it of its) if (it.type === 'heizkoerper') Phk += par(it, 'power', 1200);
    let Pfbh = 0, pipe = 0; for (const id of c.heats) { const hz = S.p.heats.find(h => h.id === id); const st = fbhStats(hz, { vl, rl, manifold: item(hz.manifold) }); Pfbh += st.P; pipe += st.pipe; }
    const Pgen = gen.reduce((s, i) => s + 1000 * par(i, 'power', 12), 0);
    const dT = Math.max(1, vl - rl), Q = (Phk + Pfbh) / (1.163 * dT); // l/h
    res.rows.push(['Vorlauf / Rücklauf', `${vl} / ${rl}`, '°C'], ['Leistung Heizkörper', Phk / 1000, 'kW'], ['Leistung Fußbodenheizung', Pfbh / 1000, 'kW'], ['Rohrlänge Fußbodenheizung', pipe, 'm']);
    const hlTot = heatLoad().total, need = hlTot || Phk + Pfbh;
    res.rows.push(['Wärmeerzeuger', Pgen / 1000, 'kW', Pgen >= need ? 'ok' : 'warn'], ['Volumenstrom (installierte Leistung)', Q / 1000, 'm³/h']);
    const pumps = its.filter(i => i.type === 'pumpe');
    if (pumps.length) { const pf = pumps.reduce((s, p) => Math.max(s, par(p, 'flow', 1.5)), 0); res.rows.push(['Pumpe max. Volumenstrom', pf, 'm³/h', pf >= Q / 1000 ? 'ok' : 'warn']); if (pf < Q / 1000) res.warn.push('Pumpe zu klein für den Volumenstrom.'); }
    else if (srcs.length) res.warn.push('Keine Umwälzpumpe im Netz (ggf. im Wärmeerzeuger integriert).');
    const big = lineTypesIn(c).filter(t => t.di).sort((a, b) => b.di - a.di)[0];
    if (big) { const v = velocity(Q / 3600, big.di); res.rows.push([`Fließgeschwindigkeit Hauptleitung ${big.name}`, v, 'm/s', v <= 1 ? 'ok' : 'warn']); if (v > 1) res.warn.push('Hauptleitung über 1 m/s – Geräusche möglich, größeren Ø wählen.'); }
    if (hlTot) res.rows.push(['Heizlast Gebäude (alle beheizten Räume)', hlTot / 1000, 'kW', Pgen >= hlTot ? 'ok' : 'warn']);
    if (Pgen && Pgen < need) res.warn.push(hlTot ? 'Wärmeerzeuger kleiner als die Heizlast.' : 'Wärmeerzeuger kleiner als die installierte Heizleistung.');
  },
  lueftung(c, its, srcs, res) {
    const zu = its.filter(i => i.type === 'zuluft').reduce((s, i) => s + par(i, 'flow', 30), 0), ab = its.filter(i => i.type === 'abluft').reduce((s, i) => s + par(i, 'flow', 40), 0);
    const dev = srcs.reduce((s, i) => s + par(i, 'flow', 250), 0);
    const bal = Math.max(zu, ab) ? Math.abs(zu - ab) / Math.max(zu, ab) * 100 : 0;
    res.rows.push(['Zuluft Σ', zu, 'm³/h'], ['Abluft Σ', ab, 'm³/h'], ['Disbalance', bal, '%', bal <= 10 ? 'ok' : 'warn'], ['Gerät Nennvolumenstrom', dev, 'm³/h', dev >= Math.max(zu, ab) ? 'ok' : 'warn']);
    if (bal > 10) res.warn.push('Zu- und Abluft weichen mehr als 10 % ab.');
  },
  daten(c, its, srcs, res) { res.rows.push(['Netzwerkdosen', its.filter(i => i.type === 'lan').length, 'Stk']); },
};
const DU_DEF = { waschtisch: 0.5, wc: 2.0, dusche: 0.6, wanne: 0.8, spuele: 0.8, wm: 0.8, bodenablauf: 0.8 };
