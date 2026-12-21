// Netzprüfung und Simulation je Gewerk
import { h, num } from '../core/util.js';
import { S } from '../core/store.js';
import { layer } from '../data/stammdaten.js';
import { view, btn, lchip, showInPlan } from './common.js';
import { NET_LAYERS, SRC_NAME } from '../calc/netz.js';
import { simulate } from '../calc/simulation.js';

export function createNet(root, params = {}) {
  let cur = params.layer || 'heizung';
  const vw = view(root, el => {
    el.append(h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Gewerk' }, ...NET_LAYERS.map(id => h('button', { class: id === cur ? 'on' : '', role: 'tab', 'aria-selected': id === cur ? 'true' : 'false', onclick: () => { cur = id; vw.update(); } }, lchip(id), ' ', layer(id).short))));
    const { A, out } = simulate(cur);
    const nIt = S.p.items.filter(i => i.layer === cur).length, nLn = S.p.lines.filter(l => l.layer === cur).length;
    el.append(h('p', { class: 'muted', text: `Leitungen gelten als verbunden, wenn ein Leitungsende höchstens 10 cm von einem anderen Leitungspunkt oder einer Leitung entfernt ist oder in einem Symbol endet. Gleiche Lage in einem anderen Geschoss = Steigleitung. Quelle: ${SRC_NAME[cur]}.` }));
    // Prüfung
    const iss = A.issues;
    el.append(h('h3', { text: `Netzprüfung · ${nLn} Leitungen, ${nIt} Symbole, ${A.net.length} Teilnetz${A.net.length === 1 ? '' : 'e'}` }));
    if (!nIt && !nLn) el.append(h('p', { class: 'muted', text: 'In diesem Gewerk ist noch nichts gezeichnet.' }));
    else if (!iss.length) el.append(h('p', { class: 'ok', text: '✓ Alle Leitungen sind durchgehend verbunden, alle Symbole angeschlossen.' }));
    else el.append(h('table', { class: 'tbl compact' }, h('thead', {}, h('tr', {}, ...['Befund', 'Geschoss', 'Lage', ''].map(t => h('th', { text: t })))),
      h('tbody', {}, ...iss.map(x => h('tr', {}, h('td', { class: 'warn', text: x.msg }), h('td', { text: x.floor || '' }), h('td', { text: x.p ? `x ${num(x.p[0])} · y ${num(x.p[1])}` : '' }), h('td', {}, btn('zeigen', () => showInPlan(x.ref.kind, x.ref.id), 'ghost')))))));
    // Simulation
    el.append(h('h3', { text: 'Simulation (stationär, Näherung)' }));
    if (!out.length) el.append(h('p', { class: 'muted', text: 'Kein Teilnetz mit Leitungen vorhanden.' }));
    for (const r of out) {
      el.append(h('div', { class: 'simc' }, h('h4', { text: r.title }),
        h('table', { class: 'tbl compact' }, h('tbody', {}, ...r.rows.map(([k, v, u, st]) => h('tr', {}, h('td', { text: k }), h('td', { class: 'r b ' + (st || ''), text: typeof v === 'number' ? num(v, Math.abs(v) >= 100 ? 0 : 2) : v }), h('td', { text: u + (st === 'ok' ? ' ✓' : st === 'warn' ? ' !' : '') }))))),
        ...r.warn.map(w => h('p', { class: 'warn', text: '! ' + w }))));
    }
    el.append(h('p', { class: 'muted', text: 'Formeln: Spannungsfall ΔU = 2·L·I/(κ·A) (κ = 56), Trinkwasser-Spitzendurchfluss nach DIN 1988-300, Abwasser Qww = K·√ΣDU, Heizung V = Φ/(1,163·ΔT), FBH-Leistung q = K_H·Δθ_H (EN 1264, max. 100 W/m²). Kennwerte der Symbole in den Eigenschaften anpassen.' }));
  });
  return vw;
}
