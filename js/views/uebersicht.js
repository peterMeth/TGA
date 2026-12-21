// Projektübersicht mit Kennzahlen
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createOverview(root) {
  return view(root, el => {
    const a = areaTotals(), c = costSummary(), sch = schedule();
    const ends = Object.values(sch).map(d => d.end).sort(), starts = Object.values(sch).map(d => d.start).sort();
    const doneH = S.p.tasks.reduce((s, t) => s + (t.duration || 1) * (t.progress || 0) / 100, 0), allH = S.p.tasks.reduce((s, t) => s + (t.duration || 1), 0);
    el.append(h('div', { class: 'ovh' }, h('h2', { text: S.p.name }), h('p', { class: 'muted', text: [S.p.meta.address, S.p.meta.planNo && 'Plan ' + S.p.meta.planNo, S.p.meta.planDate && fmtDate(S.p.meta.planDate)].filter(Boolean).join(' · ') })));
    el.append(h('div', { class: 'kpis' },
      kpi('Wohnfläche', num(a.wohn, 2) + ' m²', `${Object.keys(a.byUnit).filter(u => u !== '–').length} Wohneinheiten`), kpi('Zubehörfläche', num(a.zubehoer, 2) + ' m²'),
      kpi('Kosten geplant', eur(c.total), c.budget ? `von ${eur(c.budget)} Budget` : ''), kpi('Zeitraum', starts.length ? `${fmtDate(starts[0])} – ${fmtDate(ends.at(-1))}` : '–', `${S.p.tasks.length} Aufgaben, ${num(allH ? doneH / allH * 100 : 0, 0)} % erledigt`)));
    const go = (t, p, label, sub) => h('button', { class: 'tile', onclick: () => openPanel(t, p || {}) }, h('b', { text: label }), h('span', { text: sub }));
    el.append(h('div', { class: 'tiles' },
      ...S.p.floors.map(f => go('plan', { floor: f.id }, 'Grundriss ' + f.id, `${S.p.rooms.filter(r => r.floor === f.id).length} Räume · ${num(a.byFloor[f.id]?.geo || 0, 0)} m²`)),
      go('areas', null, 'Flächenberechnung', 'WoFlV, je Geschoss und WE'), go('bom', null, 'Stückliste', `${allBomRows().length} Positionen · ${eur(c.mat)}`), go('tasks', null, 'Aufgaben', `${S.p.tasks.filter(t => t.status !== 'fertig').length} offen`), go('gantt', null, 'Zeitplan', 'Balkenplan mit Abhängigkeiten'), go('costs', null, 'Kosten', 'je Gewerk und Aufgabe')));
    el.append(h('p', { class: 'muted small', text: 'Beispielprojekt: Räume und Flächen stammen aus Plan und Wohnflächenberechnung; Installationen, Preise, Stundensätze und Termine sind Beispielwerte zum Anpassen.' }));
  });
}
