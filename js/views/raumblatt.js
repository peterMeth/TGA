// Raumblatt: alles zu einem Raum
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';
import { newTask } from './aufgaben.js';

export function createRoom(root, params) {
  return view(root, el => {
    const r = find('rooms', params.id); if (!r) { el.append(h('p', { class: 'muted', text: 'Raum nicht gefunden.' })); return; }
    const items = S.p.items.filter(i => i.room === r.id), lines = S.p.lines.filter(l => l.room === r.id);
    const tasks = S.p.tasks.filter(t => (t.rooms || []).includes(r.id));
    const bom = manualRows().filter(b => (b.rooms || []).includes(r.id));
    const by = {}; for (const i of items) { by[i.layer] ||= {}; const n = symbol(i.type).name; by[i.layer][n] = (by[i.layer][n] || 0) + 1; }
    const per = (() => { let p = 0; for (let i = 0; i < r.poly.length; i++) { const a = r.poly[i], b = r.poly[(i + 1) % r.poly.length]; p += Math.hypot(a[0] - b[0], a[1] - b[1]); } return p; })();
    const hgt = r.height ?? floor(r.floor)?.height ?? 2.5;
    el.append(h('div', { class: 'phead' }, h('h3', { text: `${r.nr} ${r.name}` }), btn('Im Plan zeigen', () => showInPlan('rooms', r.id), 'ghost'), btn('Bearbeiten', () => { select({ kind: 'rooms', id: r.id }); openPanel('props'); }, 'ghost')));
    el.append(h('div', { class: 'kpis' }, kpi('Bodenfläche', num(roomGeoArea(r)) + ' m²'), kpi('Angerechnet', num(roomCountArea(r), 3) + ' m²', CATEGORIES[r.category]), kpi('Umfang', num(per) + ' m'), kpi('Wandfläche (brutto)', num(per * hgt) + ' m²', 'Höhe ' + num(hgt) + ' m')));
    el.append(h('h3', { text: 'Installationen im Raum' }));
    if (!items.length) el.append(h('p', { class: 'muted', text: 'Keine Symbole in diesem Raum.' }));
    for (const [l, m] of Object.entries(by)) el.append(h('p', {}, lchip(l), ' ', h('b', { text: layer(l).short + ': ' }), Object.entries(m).map(([n, c]) => `${c}× ${n}`).join(', ')));
    el.append(h('h3', { text: `Aufgaben (${tasks.length})` }), tasks.length ? h('ul', { class: 'mlist' }, ...tasks.map(t => h('li', {}, lchip(t.layer), ' ', t.name, ' · ', STATUS[t.status]))) : h('p', { class: 'muted', text: 'Keine Aufgaben zugeordnet.' }),
      btn('+ Aufgabe für diesen Raum', () => newTask({ rooms: [r.id], name: 'Arbeiten ' + r.name }), 'ghost'));
    el.append(h('h3', { text: `Material mit Raumbezug (${bom.length})` }), bom.length ? h('ul', { class: 'mlist' }, ...bom.map(b => h('li', { text: `${b.name}: ${num(b.qty, 2)} ${b.unit} · ${eur(b.total)}` }))) : h('p', { class: 'muted', text: 'Keine raumbezogenen Positionen.' }));
    if (r.note) el.append(h('p', { class: 'muted', text: r.note }));
  });
}
