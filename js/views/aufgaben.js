// Aufgaben mit Räumen, Abhängigkeiten, Ressourcen und Kosten
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function newTask(o = {}) {
  const t = { id: uid('t'), name: 'Neue Aufgabe', layer: 'ausbau', rooms: [], start: null, duration: 3, deps: [], resources: [], status: 'offen', progress: 0, cost: 0, note: '', ...o };
  commit('Aufgabe anlegen', P => P.tasks.push(t)); return t;
}
export function createTasks(root) {
  const open = new Set();
  const vw = view(root, el => {
    const sch = schedule(), tc = taskCosts();
    const done = S.p.tasks.filter(t => t.status === 'fertig').length;
    el.append(h('div', { class: 'row' }, h('b', { text: `${S.p.tasks.length} Aufgaben · ${done} fertig` }), h('span', { class: 'grow' }),
      h('label', {}, 'Projektstart ', h('input', { type: 'date', value: S.p.meta.start || '', onchange: e => commit('Projektstart', () => S.p.meta.start = e.target.value) })),
      btn('+ Aufgabe', () => newTask()), btn('Zeitplan', () => openPanel('gantt'), 'ghost')));
    const tb = h('tbody');
    for (const t of S.p.tasks) {
      const c = tc[t.id], d = sch[t.id];
      tb.append(h('tr', { class: 'st-' + t.status },
        h('td', {}, h('button', { class: 'ib', 'aria-expanded': open.has(t.id) ? 'true' : 'false', 'aria-label': 'Details', onclick: () => { open.has(t.id) ? open.delete(t.id) : open.add(t.id); vw.update(); }, text: open.has(t.id) ? '▾' : '▸' })),
        h('td', {}, inp(t.name, v => commit('Aufgabe', () => t.name = v))),
        h('td', {}, selIn(layerOpts(), t.layer, v => commit('Gewerk', () => t.layer = v))),
        h('td', {}, h('input', { type: 'date', value: d.start, title: t.start ? 'fester Start (Abhängigkeiten können später schieben)' : 'aus Abhängigkeiten', class: t.start ? '' : 'auto', onchange: e => commit('Start', () => t.start = e.target.value || null) })),
        h('td', {}, numIn(t.duration, v => commit('Dauer', () => t.duration = Math.max(1, Math.round(v || 1))), { d: 0, w: '3.5em' }), ' AT'),
        h('td', { class: 'muted', text: fmtDate(d.end) }),
        h('td', {}, selIn(Object.entries(STATUS), t.status, v => commit('Status', () => { t.status = v; if (v === 'fertig') t.progress = 100; }))),
        h('td', { class: 'r', text: eur(c.total) })));
      if (open.has(t.id)) tb.append(h('tr', { class: 'det' }, h('td', {}), h('td', { colspan: 7 }, taskDetail(t, c))));
    }
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['', 'Aufgabe', 'Gewerk', 'Start', 'Dauer', 'Ende', 'Status', 'Kosten'].map((x, i) => h('th', { class: i === 7 ? 'r' : '', text: x })))), tb)));
  });
  return vw;
}
function taskDetail(t, c) {
  const res = S.p.resources;
  const deps = h('div', { class: 'chips' }, ...S.p.tasks.filter(x => x.id !== t.id).map(x => h('label', { class: 'chip' + (t.deps?.includes(x.id) ? ' on' : '') }, h('input', { type: 'checkbox', checked: t.deps?.includes(x.id) ? 'checked' : null, onchange: e => commit('Abhängigkeit', () => { t.deps ||= []; if (e.target.checked) t.deps.push(x.id); else t.deps = t.deps.filter(d => d !== x.id); }) }), x.name)));
  const rooms = h('div', { class: 'chips' }, ...(t.rooms || []).map(id => h('span', { class: 'chip on' }, h('a', { href: '#', onclick: e => { e.preventDefault(); showInPlan('rooms', id); } }, roomName(id)), h('button', { class: 'ib', 'aria-label': 'Raum entfernen', onclick: () => commit('Raum entfernen', () => t.rooms = t.rooms.filter(r => r !== id)), text: '×' }))),
    selIn([['', '+ Raum'], ...S.p.rooms.filter(r => !(t.rooms || []).includes(r.id)).map(r => [r.id, `${r.floor} ${r.nr} ${r.name}`])], '', v => v && commit('Raum zuordnen', () => (t.rooms ||= []).push(v))));
  const rtab = h('table', { class: 'tbl compact' }, h('tbody', {}, ...(t.resources || []).map((a, i) => h('tr', {}, h('td', {}, selIn(res.map(r => [r.id, r.name]), a.res, v => commit('Ressource', () => a.res = v))), h('td', {}, numIn(a.hours, v => commit('Stunden', () => a.hours = v || 0), { d: 0, w: '4em' }), ' h'), h('td', { class: 'r', text: eur((+a.hours || 0) * (+res.find(r => r.id === a.res)?.rate || 0)) }), h('td', {}, h('button', { class: 'ib', 'aria-label': 'entfernen', onclick: () => commit('Ressource entfernen', () => t.resources.splice(i, 1)), text: '×' })))),
    h('tr', {}, h('td', { colspan: 4 }, btn('+ Ressource', () => commit('Ressource', () => (t.resources ||= []).push({ res: res[0]?.id, hours: 8 })), 'ghost')))));
  const mats = allBomRows().filter(r => r.taskId === t.id);
  return h('div', { class: 'tdet' },
    h('div', {}, h('b', { text: 'Räume' }), rooms),
    h('div', {}, h('b', { text: 'Abhängig von (Ende → Anfang)' }), deps),
    h('div', {}, h('b', { text: 'Ressourcen / Arbeitszeit' }), rtab),
    h('div', {}, h('b', { text: `Material aus Stückliste (${mats.length})` }), mats.length ? h('ul', { class: 'mlist' }, ...mats.map(r => h('li', { text: `${r.name}: ${num(r.qty, 1)} ${r.unit} · ${eur(r.total)}` }))) : h('p', { class: 'muted', text: 'In der Stückliste eine Aufgabe zuordnen.' })),
    h('div', { class: 'kv' }, h('div', {}, h('span', { text: 'Arbeit' }), h('b', { text: eur(c.labor) })), h('div', {}, h('span', { text: 'Material' }), h('b', { text: eur(c.mat) })), h('div', {}, h('span', { text: 'Sonstiges' }), numIn(t.cost, v => commit('Kosten', () => t.cost = v || 0), { w: '7em' })), h('div', {}, h('span', { text: 'Fortschritt %' }), numIn(t.progress, v => commit('Fortschritt', () => t.progress = Math.max(0, Math.min(100, v || 0))), { d: 0, w: '4em' }))),
    h('label', { class: 'f' }, h('span', { text: 'Notiz' }), h('textarea', { rows: 2, onchange: e => commit('Notiz', () => t.note = e.target.value) }, t.note || '')),
    h('div', { class: 'row' }, btn('Aufgabe löschen', () => commit('Aufgabe löschen', P => { P.tasks = P.tasks.filter(x => x.id !== t.id); for (const o of P.tasks) o.deps = (o.deps || []).filter(d => d !== t.id); for (const b of P.bom) if (b.taskId === t.id) b.taskId = null; }), 'ghost danger')));
}
