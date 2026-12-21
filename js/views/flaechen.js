// Flächenberechnung nach WoFlV
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createAreas(root) {
  return view(root, el => {
    const t = areaTotals();
    el.append(h('div', { class: 'kpis' },
      kpi('Wohnfläche', num(t.wohn, 3) + ' m²', 'nach WoFlV'), kpi('Zubehörfläche', num(t.zubehoer, 3) + ' m²'), kpi('Summe', num(t.wohn + t.zubehoer, 3) + ' m²', 'Wohn- + Zubehörfläche'), kpi('Nicht angerechnet', num(t.nutz) + ' m²', 'Treppenhäuser, Keller, Öllager')));
    const units = Object.entries(t.byUnit).filter(([u]) => u !== '–');
    if (units.length) el.append(h('div', { class: 'bars' }, h('b', { text: 'Wohnfläche je Wohneinheit' }), ...units.map(([u, a]) => h('div', { class: 'hbar' }, h('span', { text: u }), h('i', { style: { width: (a.wohn / Math.max(1, t.wohn) * 100) + '%' } }), h('em', { text: num(a.wohn, 2) + ' m²' })))));
    const ctrl = h('div', { class: 'row' }, h('span', { class: 'muted', text: 'Teilflächen sind die Formeln der Wohnflächenberechnung; ohne Teilflächen zählt die gezeichnete Fläche × Faktor.' }), btn('Als CSV kopieren', () => copyCsv()));
    el.append(ctrl);
    for (const f of S.p.floors) {
      const rooms = S.p.rooms.filter(r => r.floor === f.id).sort((a, b) => (a.nr || '').localeCompare(b.nr || '', 'de', { numeric: true }));
      if (!rooms.length) continue;
      const tb = h('tbody');
      for (const r of rooms) {
        const pa = roomPartsArea(r), g = roomGeoArea(r), c = roomCountArea(r);
        const diff = pa != null && !isNaN(pa) && r.factor === 1 && Math.abs(pa - g) / Math.max(pa, 1) > 0.12;
        tb.append(h('tr', { class: S.sel?.id === r.id ? 'on' : '' },
          h('td', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); showInPlan('rooms', r.id); } }, r.nr || '–')),
          h('td', {}, inp(r.name, v => commit('Raumname', () => r.name = v))),
          h('td', {}, selIn(Object.entries(CATEGORIES).map(([k, v]) => [k, v.split(' ')[0]]), r.category, v => commit('Kategorie', () => r.category = v))),
          h('td', {}, inp(r.unit, v => commit('Wohneinheit', () => r.unit = v), { w: '5em' })),
          h('td', { class: 'expr', title: (r.parts || []).map(p => p.expr).join(' + ') }, (r.parts || []).map(p => p.expr).join(' + ') || '–'),
          h('td', { class: 'r' + (diff ? ' warn' : ''), title: diff ? 'Gezeichnete Fläche weicht über 12 % von den Teilflächen ab' : '' }, num(g)),
          h('td', { class: 'r' }, r.category === 'nutz' ? '–' : num(c, 3)),
          h('td', {}, h('button', { class: 'ib', title: 'Raumblatt', 'aria-label': 'Raumblatt öffnen', onclick: () => openRoom(r.id), text: '›' }))));
      }
      const fs = t.byFloor[f.id] || {};
      el.append(h('h3', { text: `${f.name} · ${num(fs.wohn || 0, 3)} m² Wohnfläche · ${num(fs.zubehoer || 0, 3)} m² Zubehör` }),
        h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['Nr', 'Raum', 'Kategorie', 'WE', 'Teilflächen (WoFlV)', 'Geometrie m²', 'Angerechnet m²', ''].map((x, i) => h('th', { class: i === 5 || i === 6 ? 'r' : '', text: x })))), tb)));
    }
  });
  function copyCsv() {
    const rows = [['Nr', 'Raum', 'Geschoss', 'Kategorie', 'WE', 'Teilflächen', 'Geometrie m²', 'Angerechnet m²']];
    for (const r of S.p.rooms) rows.push([r.nr, r.name, r.floor, CATEGORIES[r.category], r.unit, (r.parts || []).map(p => p.expr).join(' + '), num(roomGeoArea(r), 3), num(roomCountArea(r), 3)]);
    copy(rows);
  }
}
