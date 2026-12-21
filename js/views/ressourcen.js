// Ressourcen (Firmen, Personen, Geräte) mit Stundensätzen
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createResources(root) {
  return view(root, el => {
    const hours = {}; for (const t of S.p.tasks) for (const a of t.resources || []) hours[a.res] = (hours[a.res] || 0) + (+a.hours || 0);
    el.append(h('div', { class: 'row' }, h('span', { class: 'grow muted', text: 'Stundensätze sind Beispielwerte. Zuordnung zu Aufgaben im Aufgaben-Fenster.' }), btn('+ Ressource', () => commit('Ressource', P => P.resources.push({ id: uid('res'), name: 'Neue Ressource', kind: 'Firma', rate: 60, contact: '' })))));
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['Name', 'Art', '€/h', 'Kontakt', 'Stunden geplant', 'Kosten', 'Aufgaben', ''].map((x, i) => h('th', { class: i === 4 || i === 5 ? 'r' : '', text: x })))),
      h('tbody', {}, ...S.p.resources.map(r => h('tr', {}, h('td', {}, inp(r.name, v => commit('Name', () => r.name = v))), h('td', {}, selIn([['Firma', 'Firma'], ['Person', 'Person'], ['Gerät', 'Gerät']], r.kind, v => commit('Art', () => r.kind = v))),
        h('td', {}, numIn(r.rate, v => commit('Satz', () => r.rate = v || 0), { w: '5em' })), h('td', {}, inp(r.contact, v => commit('Kontakt', () => r.contact = v))),
        h('td', { class: 'r', text: num(hours[r.id] || 0, 0) + ' h' }), h('td', { class: 'r', text: eur((hours[r.id] || 0) * (r.rate || 0)) }),
        h('td', { class: 'muted', text: S.p.tasks.filter(t => (t.resources || []).some(a => a.res === r.id)).map(t => t.name).join(', ') }),
        h('td', {}, h('button', { class: 'ib', 'aria-label': 'Ressource löschen', onclick: () => commit('Ressource löschen', P => { P.resources = P.resources.filter(x => x.id !== r.id); for (const t of P.tasks) t.resources = (t.resources || []).filter(a => a.res !== r.id); }), text: '×' }))))))));
  });
}
