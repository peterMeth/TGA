// Materialkatalog mit Preisen und Symbol-/Leitungsbezug
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { symbolsFor, lineTypesFor, LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createCatalog(root) {
  return view(root, el => {
    el.append(h('div', { class: 'row' }, h('span', { class: 'muted grow', text: 'Artikel mit Symbol- oder Leitungsbezug werden aus der Zeichnung automatisch gezählt. Preise sind Beispielwerte.' }),
      btn('+ Artikel', () => commit('Artikel', P => P.catalog.push({ id: uid('k'), name: 'Neuer Artikel', layer: 'ausbau', unit: 'Stk', price: 0, supplier: '' })))));
    const symOpts = l => [['', '–'], ...symbolsFor(l).map(s => [s.id, s.name])], lineOpts = l => [['', '–'], ...lineTypesFor(l).map(s => [s.id, s.name])];
    for (const L of LAYERS) {
      const items = S.p.catalog.filter(c => c.layer === L.id); if (!items.length) continue;
      el.append(h('h3', {}, lchip(L.id), ' ', L.name));
      el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['Bezeichnung', 'Gewerk', 'Einheit', 'Preis €', 'Symbol', 'Leitung', 'Lieferant', ''].map(x => h('th', { text: x })))),
        h('tbody', {}, ...items.map(c => h('tr', {}, h('td', {}, inp(c.name, v => commit('Artikel', () => c.name = v))), h('td', {}, selIn(layerOpts(), c.layer, v => commit('Gewerk', () => c.layer = v))), h('td', {}, inp(c.unit, v => commit('Einheit', () => c.unit = v), { w: '4em' })),
          h('td', {}, numIn(c.price, v => commit('Preis', () => c.price = v || 0), { w: '6em' })), h('td', {}, selIn(symOpts(c.layer), c.symbol || '', v => commit('Symbolbezug', () => c.symbol = v || undefined))), h('td', {}, selIn(lineOpts(c.layer), c.line || '', v => commit('Leitungsbezug', () => c.line = v || undefined))),
          h('td', {}, inp(c.supplier, v => commit('Lieferant', () => c.supplier = v), { w: '8em' })), h('td', {}, h('button', { class: 'ib', 'aria-label': 'Artikel löschen', onclick: () => commit('Artikel löschen', P => P.catalog = P.catalog.filter(x => x.id !== c.id)), text: '×' }))))))));
    }
  });
}
