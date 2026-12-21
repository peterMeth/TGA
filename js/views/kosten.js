// Kostenübersicht je Gewerk und Aufgabe, Budget
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createCosts(root) {
  return view(root, el => {
    const c = costSummary();
    el.append(h('div', { class: 'kpis' }, kpi('Gesamtkosten', eur(c.total)), kpi('Material', eur(c.mat), 'aus Stückliste'), kpi('Arbeit', eur(c.labor), 'aus Aufgaben'),
      h('div', { class: 'kpi' }, h('span', { text: 'Budget' }), numIn(c.budget, v => commit('Budget', () => S.p.meta.budget = v || 0), { w: '9em' }), h('small', { class: c.total > c.budget ? 'warn' : 'ok', text: c.budget ? (c.total > c.budget ? 'überschritten um ' + eur(c.total - c.budget) : 'Rest ' + eur(c.budget - c.total)) : '' }))));
    const mx = Math.max(1, ...Object.values(c.byLayer).map(v => v.mat + v.labor));
    el.append(h('h3', { text: 'Kosten je Gewerk' }), h('div', { class: 'bars wide' }, ...LAYERS.filter(l => c.byLayer[l.id]).map(l => { const v = c.byLayer[l.id]; return h('div', { class: 'bar2' }, h('span', {}, lchip(l.id), ' ', l.short), h('div', { class: 'stackbar' }, h('i', { class: 'm', style: { width: v.mat / mx * 100 + '%', background: l.color } }), h('i', { class: 'a', style: { width: v.labor / mx * 100 + '%', background: l.color } })), h('em', { text: eur(v.mat + v.labor) })); })),
      h('p', { class: 'muted', text: 'Volle Fläche = Material, schraffiert = Arbeit.' }));
    if (c.budget) { const pct = Math.min(100, c.total / c.budget * 100); el.append(h('h3', { text: 'Budget' }), h('div', { class: 'budget' }, h('i', { class: c.total > c.budget ? 'over' : '', style: { width: pct + '%' } }), h('span', { text: num(c.total / c.budget * 100, 0) + ' % verplant' }))); }
    const tc = taskCosts();
    el.append(h('h3', { text: 'Kosten je Aufgabe' }), h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['Aufgabe', 'Gewerk', 'Arbeit', 'Material', 'Sonstiges', 'Summe'].map((x, i) => h('th', { class: i > 1 ? 'r' : '', text: x })))),
      h('tbody', {}, ...S.p.tasks.map(t => h('tr', {}, h('td', { text: t.name }), h('td', {}, lchip(t.layer), ' ', layer(t.layer).short), h('td', { class: 'r', text: eur(tc[t.id].labor) }), h('td', { class: 'r', text: eur(tc[t.id].mat) }), h('td', { class: 'r', text: eur(tc[t.id].extra) }), h('td', { class: 'r b', text: eur(tc[t.id].total) })))),
      h('tfoot', {}, h('tr', {}, h('td', { colspan: 5, text: 'Nicht zugeordnetes Material' }), h('td', { class: 'r', text: eur(allBomRows().filter(r => !r.taskId || !S.p.tasks.some(t => t.id === r.taskId)).reduce((s, r) => s + r.total, 0)) }))))));
  });
}
