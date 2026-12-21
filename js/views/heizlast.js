// Heizlast je Raum mit Einstellungen (Temperaturen, U-Werte) und Deckung durch Heizkörper/FBH
import { h, num } from '../core/util.js';
import { S, commit } from '../core/store.js';
import { view, numIn, btn, showInPlan, copy, kpi } from './common.js';
import { heatLoad } from '../calc/heizlast.js';

const SET = [['te', 'Norm-Außentemperatur', '°C'], ['tiWohn', 'Raumtemperatur Wohnen', '°C'], ['tiBad', 'Raumtemperatur Bad', '°C'], ['tiNeben', 'Nebenräume', '°C'], ['n', 'Luftwechsel', '1/h'], ['uExt', 'U Außenwand (Vorgabe)', 'W/m²K'], ['uFloor', 'U Boden gegen Erdreich', 'W/m²K'], ['uRoof', 'U Dach / oberste Decke', 'W/m²K'], ['bUnheated', 'Faktor zu unbeheizt', ''], ['vl', 'Vorlauf (Vorgabe)', '°C'], ['rl', 'Rücklauf (Vorgabe)', '°C']];

export function createHeatLoad(root) {
  let open = null;
  const vw = view(root, el => {
    const H = S.p.heat, R = heatLoad();
    el.append(h('div', { class: 'kpis' }, kpi('Heizlast Gebäude', num(R.total / 1000, 1) + ' kW', num(R.rooms.reduce((s, x) => s + x.A, 0), 0) + ' m² beheizt'), kpi('Installiert (HK + FBH)', num(R.inst / 1000, 1) + ' kW', R.total ? num(R.inst / R.total * 100, 0) + ' % Deckung' : ''), kpi('Wärmeerzeuger', num(R.gen / 1000, 1) + ' kW', R.gen >= R.total ? 'ausreichend' : 'zu klein')));
    el.append(h('details', { class: 'rp' }, h('summary', { text: 'Einstellungen (Temperaturen, U-Werte)' }),
      h('div', { class: 'grid2' }, ...SET.map(([k, l, u]) => h('label', { class: 'f' }, h('span', { text: l + (u ? ` (${u})` : '') }), numIn(H[k], v => commit(l, () => H[k] = v ?? 0)))))));
    el.append(h('p', { class: 'muted', text: 'Vereinfachtes Verfahren nach DIN EN 12831: Außenwand erkannt, wenn hinter der Raumkante kein beheizter Raum liegt; U-Wert aus dem Wandtyp der nächsten Wand, Fenster und Außentüren mit eigenem U-Wert. Ersetzt keine Heizlastberechnung durch Fachplaner.' }));
    const t = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ...['Raum', 'θi °C', 'A m²', 'Φ Trans. W', 'Φ Lüft. W', 'Heizlast W', 'W/m²', 'installiert W', 'Deckung', ''].map((x, i) => h('th', { class: i ? 'r' : '', text: x })))));
    const tb = h('tbody'); t.append(tb);
    for (const x of R.rooms) {
      const cov = x.phi ? x.inst / x.phi * 100 : 0, r = x.room;
      tb.append(h('tr', { class: open === r.id ? 'on' : '' }, h('td', {}, h('button', { class: 'linkb', onclick: () => { open = open === r.id ? null : r.id; vw.update(); }, text: (open === r.id ? '▾ ' : '▸ ') + `${r.nr || ''} ${r.name} (${r.floor})` })),
        h('td', { class: 'r' }, numIn(x.ti, v => commit('Raumtemperatur', () => { if (v == null) delete r.ti; else r.ti = v; }), { w: '4em', d: 0 })),
        ...[x.A, x.phiT, x.phiV, x.phi, x.phi / x.A, x.inst].map((v, i) => h('td', { class: 'r' + (i === 3 ? ' b' : ''), text: num(v, i === 0 ? 2 : 0) })),
        h('td', { class: 'r ' + (cov >= 100 ? 'ok' : 'warn'), text: num(cov, 0) + ' %' }), h('td', {}, btn('⌖', () => showInPlan('rooms', r.id), 'ghost'))));
      if (open === r.id) for (const p of x.parts) tb.append(h('tr', { class: 'sub' }, h('td', { text: '   ' + p.name }), h('td', {}), h('td', { class: 'r', text: num(p.A) }), h('td', { class: 'r', text: num(p.phi, 0) }), h('td', { colspan: 6, class: 'muted', text: `U ${num(p.U)} W/m²K · Faktor ${num(p.b)}` })));
    }
    el.append(h('div', { class: 'scroll' }, t));
    el.append(h('div', { class: 'row' }, btn('Als CSV kopieren', () => copy([['Raum', 'Geschoss', 'θi', 'A', 'Φ_T', 'Φ_V', 'Φ_HL', 'installiert'], ...R.rooms.map(x => [`${x.room.nr} ${x.room.name}`, x.room.floor, x.ti, num(x.A), num(x.phiT, 0), num(x.phiV, 0), num(x.phi, 0), num(x.inst, 0)])]))));
  });
  return vw;
}
