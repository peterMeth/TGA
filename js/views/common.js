// Gemeinsame Bausteine der Fachansichten (Eingabefelder, Neu-Zeichnen, Kennzahlen)
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';

export function view(root, render, { cls } = {}) {
  root.classList.add('view'); if (cls) root.classList.add(cls);
  let pending = false;
  const run = () => { const sc = root.scrollTop, sl = root.scrollLeft; pending = false; root.textContent = ''; render(root); root.scrollTop = sc; root.scrollLeft = sl; };
  const off = on(what => { if (what === 'save' || what === 'plan') return; const a = document.activeElement; if (a && root.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { pending = true; return; } run(); });
  root.addEventListener('focusout', () => setTimeout(() => { if (pending && !root.contains(document.activeElement)) run(); }, 0));
  run();
  return { update: run, destroy: off };
}
export const inp = (val, set, o = {}) => h('input', { type: o.type || 'text', value: val ?? '', class: o.cls || '', style: o.w ? { width: o.w } : null, step: o.step, min: o.min, 'aria-label': o.label || '', placeholder: o.ph || '', onchange: e => set(o.type === 'number' ? parseNum(e.target.value) : e.target.value) });
export const numIn = (val, set, o = {}) => h('input', { type: 'text', inputmode: 'decimal', value: val == null || val === '' ? '' : num(val, o.d ?? 2), class: 'num ' + (o.cls || ''), style: o.w ? { width: o.w } : null, 'aria-label': o.label || '', placeholder: o.ph || '', onchange: e => set(e.target.value.trim() === '' ? null : parseNum(e.target.value)) });
export const selIn = (opts, val, set, o = {}) => h('select', { 'aria-label': o.label || '', onchange: e => set(e.target.value) }, ...opts.map(([v, n]) => h('option', { value: v, selected: String(v) === String(val ?? '') ? 'selected' : null }, n)));
export const layerOpts = () => LAYERS.map(l => [l.id, l.short]);
export const roomName = id => { const r = find('rooms', id); return r ? `${r.nr ? r.nr + ' ' : ''}${r.name}` : '–'; };
export const lchip = id => h('span', { class: 'lchip', style: { background: layer(id).color }, title: layer(id).name });
export const btn = (text, onclick, cls = '') => h('button', { class: 'btn ' + cls, onclick }, text);
export const openRoom = id => openPanel('room', { id }, { update: true });
export const showInPlan = (kind, id) => {
  const ob = find(kind, id); if (!ob) return; select({ kind, id });
  const pids = panelsOf('plan'); let pid = pids.find(p => instance(p)?.floor?.() === ob.floor) || pids[0];
  if (pid) focusPanel(pid); else pid = openPanel('plan', { floor: ob.floor });
  setTimeout(() => instance(pid)?.focusOn?.({ kind, id }), 30);
};

export function copy(rows) { const s = rows.map(r => r.map(c => /[;"\n]/.test(String(c ?? '')) ? '"' + String(c).replace(/"/g, '""') + '"' : c ?? '').join(';')).join('\n'); navigator.clipboard?.writeText(s).then(() => toast('In die Zwischenablage kopiert (für Excel einfügen)'), () => toast('Kopieren nicht möglich')); }
export const kpi = (l, v, s) => h('div', { class: 'kpi' }, h('span', { text: l }), h('b', { text: v }), s ? h('small', { text: s }) : null);
