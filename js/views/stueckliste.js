// Stückliste: aus der Zeichnung gezählt/gemessen plus manuelle und raumbezogene Positionen
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createBom(root) {
  const st = { layer: '', task: '' };
  const vw = view(root, el => {
    const taskOpts = [['', '– keine –'], ...S.p.tasks.map(t => [t.id, t.name])];
    const filt = r => (!st.layer || r.layer === st.layer) && (!st.task || r.taskId === st.task);
    const auto = drawingRows().filter(filt), man = manualRows().filter(filt);
    const sum = [...auto, ...man].reduce((s, r) => s + r.total, 0);
    el.append(h('div', { class: 'row' },
      h('label', {}, 'Gewerk ', selIn([['', 'alle'], ...layerOpts()], st.layer, v => { st.layer = v; vw.update(); })),
      h('label', {}, 'Aufgabe ', selIn([['', 'alle'], ...S.p.tasks.map(t => [t.id, t.name])], st.task, v => { st.task = v; vw.update(); })),
      h('span', { class: 'grow' }), h('b', { class: 'big', text: eur(sum) }),
      btn('+ Position', () => { commit('Position', P => P.bom.push({ id: uid('b'), catalogId: null, name: 'Neue Position', layer: st.layer || 'ausbau', unit: 'Stk', mode: 'manual', rooms: [], factor: 1, qty: 1, price: 0, taskId: st.task || null, status: 'geplant', note: '' })); }),
      btn('CSV kopieren', () => copy([['Quelle', 'Gewerk', 'Bezeichnung', 'Menge', 'Einheit', 'EP €', 'GP €', 'Aufgabe', 'Status'], ...[...auto, ...man].map(r => [r.auto ? 'Zeichnung' : 'Manuell', layer(r.layer).short, r.name, num(r.qty, 2), r.unit, num(r.price), num(r.total), S.p.tasks.find(t => t.id === r.taskId)?.name || '', BOM_STATUS[r.status] || ''])]), 'ghost')));
    // Aus der Zeichnung
    const ov = S.p.autoOverrides ||= {};
    el.append(h('h3', { text: `Aus der Zeichnung (${auto.length}) · ${eur(auto.reduce((s, r) => s + r.total, 0))}` }), h('p', { class: 'muted', text: 'Symbole werden gezählt, Leitungen gemessen (inkl. Zuschlag). Preise kommen aus dem Materialkatalog.' }));
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['', 'Bezeichnung', 'Quelle', 'Menge', 'EP', 'GP', 'Aufgabe', 'Status', ''].map((x, i) => h('th', { class: [3, 4, 5].includes(i) ? 'r' : '', text: x })))),
      h('tbody', {}, ...auto.map(r => h('tr', {}, h('td', {}, lchip(r.layer)), h('td', { text: r.name }), h('td', { class: 'muted', text: `${r.source} · ${r.floors.join(', ')}` }), h('td', { class: 'r', text: `${num(r.qty, r.unit === 'Stk' ? 0 : 1)} ${r.unit}` }),
        h('td', { class: 'r' }, r.catalogId ? numIn(r.price, v => commit('Preis', P => { const c = P.catalog.find(c => c.id === r.catalogId); if (c) c.price = v || 0; }), { w: '6em' }) : h('span', { class: 'warn', text: 'kein Artikel' })),
        h('td', { class: 'r', text: eur(r.total) }),
        h('td', {}, selIn(taskOpts, r.taskId || '', v => commit('Aufgabe zuordnen', () => { ov[r.key] = { ...(ov[r.key] || {}), taskId: v || null }; }))),
        h('td', {}, selIn(Object.entries(BOM_STATUS), r.status, v => commit('Status', () => { ov[r.key] = { ...(ov[r.key] || {}), status: v }; }))),
        h('td', {}, h('button', { class: 'ib', title: 'Im Plan zeigen', 'aria-label': 'Im Plan zeigen', onclick: () => { const ref = r.refs[0]; showInPlan(ref.kind, ref.id); }, text: '⌖' }))))))));
    // Manuell
    el.append(h('h3', { text: `Manuelle und raumbezogene Positionen (${man.length}) · ${eur(man.reduce((s, r) => s + r.total, 0))}` }));
    const catOpts = [['', '– frei –'], ...S.p.catalog.map(c => [c.id, `${c.name} (${eur(c.price)}/${c.unit})`])];
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['', 'Artikel / Bezeichnung', 'Mengenermittlung', 'Menge', 'EP', 'GP', 'Aufgabe', 'Status', ''].map((x, i) => h('th', { class: [3, 4, 5].includes(i) ? 'r' : '', text: x })))),
      h('tbody', {}, ...man.map(r => { const b = S.p.bom.find(x => x.id === r.id); return h('tr', {},
        h('td', {}, lchip(r.layer)),
        h('td', {}, selIn(catOpts, b.catalogId || '', v => commit('Artikel', () => { b.catalogId = v || null; const c = S.p.catalog.find(c => c.id === v); if (c) { b.layer = c.layer; b.unit = c.unit; b.price = null; } })), b.catalogId ? null : inp(b.name, v => commit('Bezeichnung', () => b.name = v), { ph: 'Bezeichnung' }), b.note ? h('small', { class: 'muted', text: b.note }) : null),
        h('td', {}, selIn([['manual', 'Menge eingeben'], ['rooms', 'Bodenfläche Räume'], ['perimeter', 'Umfang Räume'], ['walls', 'Wandfläche Räume']], b.mode, v => commit('Mengenermittlung', () => b.mode = v)),
          b.mode !== 'manual' ? roomPicker(b) : null, b.mode !== 'manual' ? h('label', { class: 'mini' }, '× ', numIn(b.factor ?? 1, v => commit('Faktor', () => b.factor = v ?? 1), { w: '4em' })) : null),
        h('td', { class: 'r' }, b.mode === 'manual' ? numIn(b.qty, v => commit('Menge', () => b.qty = v || 0), { w: '5em' }) : h('span', { text: num(r.qty, 2) }), ' ', b.catalogId ? r.unit : inp(b.unit, v => commit('Einheit', () => b.unit = v), { w: '3.5em' })),
        h('td', { class: 'r' }, numIn(r.price, v => commit('Preis', () => b.price = v), { w: '6em' })),
        h('td', { class: 'r', text: eur(r.total) }),
        h('td', {}, selIn(taskOpts, b.taskId || '', v => commit('Aufgabe zuordnen', () => b.taskId = v || null))),
        h('td', {}, selIn(Object.entries(BOM_STATUS), b.status, v => commit('Status', () => b.status = v))),
        h('td', {}, h('button', { class: 'ib', 'aria-label': 'Position löschen', onclick: () => commit('Position löschen', P => P.bom = P.bom.filter(x => x.id !== b.id)), text: '×' }))); })))));
  });
  return vw;
}
function roomPicker(b) {
  const d = h('details', { class: 'rp' }, h('summary', { text: (b.rooms || []).length ? (b.rooms || []).map(id => find('rooms', id)?.nr || '?').join(', ') : 'Räume wählen' }));
  const box = h('div', { class: 'rpbox' });
  for (const f of S.p.floors) { box.append(h('b', { text: f.id })); for (const r of S.p.rooms.filter(r => r.floor === f.id)) box.append(h('label', {}, h('input', { type: 'checkbox', checked: b.rooms?.includes(r.id) ? 'checked' : null, onchange: e => commit('Räume', () => { b.rooms ||= []; if (e.target.checked) b.rooms.push(r.id); else b.rooms = b.rooms.filter(x => x !== r.id); }) }), `${r.nr} ${r.name}`)); }
  d.append(box); return d;
}
