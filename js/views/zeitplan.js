// Zeitplan (Balkenplan) mit Abhängigkeiten, Ziehen verschiebt Termine
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createGantt(root) {
  const st = { dayW: 22 };
  const vw = view(root, el => {
    const sch = schedule(); const T = S.p.tasks;
    if (!T.length) { el.append(h('p', { class: 'muted', text: 'Noch keine Aufgaben.' })); return; }
    let min = Object.values(sch).reduce((m, d) => d.start < m ? d.start : m, '9999'), max = Object.values(sch).reduce((m, d) => d.end > m ? d.end : m, '0000');
    min = addDays(min, -2); max = addDays(max, 5);
    const days = dayDiff(min, max) + 1, W = st.dayW;
    el.append(h('div', { class: 'row' }, h('b', { text: `${fmtDate(addDays(min, 2))} – ${fmtDate(addDays(max, -5))}` }), h('span', { class: 'muted', text: '· Balken ziehen verschiebt den Start, rechten Rand ziehen ändert die Dauer' }), h('span', { class: 'grow' }),
      btn('−', () => { st.dayW = Math.max(6, st.dayW - 4); vw.update(); }, 'ghost'), btn('+', () => { st.dayW = Math.min(48, st.dayW + 4); vw.update(); }, 'ghost')));
    const head = h('div', { class: 'gh', style: { width: days * W + 'px' } });
    for (let i = 0; i < days; i++) { const ds = addDays(min, i), d = parseDate(ds); const we = d.getDay() === 0 || d.getDay() === 6; head.append(h('div', { class: 'gd' + (we ? ' we' : '') + (ds === today() ? ' td' : ''), style: { left: i * W + 'px', width: W + 'px' }, text: W >= 18 || d.getDate() === 1 || d.getDay() === 1 ? String(d.getDate()) : '' })); if (d.getDate() === 1 || i === 0) head.append(h('div', { class: 'gm', style: { left: i * W + 'px' }, text: d.toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }) })); }
    const body = h('div', { class: 'gb', style: { width: days * W + 'px', height: T.length * 32 + 'px' } });
    for (let i = 0; i < days; i++) { const d = parseDate(addDays(min, i)); if (d.getDay() === 0 || d.getDay() === 6) body.append(h('div', { class: 'gwe', style: { left: i * W + 'px', width: W + 'px' } })); }
    const tdI = dayDiff(min, today()); if (tdI >= 0 && tdI < days) body.append(h('div', { class: 'gtoday', style: { left: tdI * W + W / 2 + 'px' } }));
    const pos = {};
    T.forEach((t, i) => { const d = sch[t.id]; const x = dayDiff(min, d.start) * W, w = (dayDiff(d.start, d.end) + 1) * W; pos[t.id] = { x, w, y: i * 32 + 16 }; });
    let arrows = '';
    T.forEach(t => (t.deps || []).forEach(dp => { const a = pos[dp], b = pos[t.id]; if (!a || !b) return; const x1 = a.x + a.w, x2 = b.x; arrows += `<path d="M${x1} ${a.y}H${x1 + 6}V${b.y}H${x2 - 2}" /><path d="M${x2 - 6} ${b.y - 4}L${x2} ${b.y}L${x2 - 6} ${b.y + 4}" />`; }));
    body.insertAdjacentHTML('beforeend', `<svg class="garr" width="${days * W}" height="${T.length * 32}">${arrows}</svg>`);
    T.forEach((t, i) => {
      const p = pos[t.id]; const L = layer(t.layer);
      const bar = h('div', { class: 'gbar st-' + t.status, style: { left: p.x + 'px', top: i * 32 + 6 + 'px', width: p.w - 2 + 'px', '--c': L.color }, title: `${t.name}\n${fmtDate(sch[t.id].start)} – ${fmtDate(sch[t.id].end)}` },
        h('i', { style: { width: (t.progress || 0) + '%' } }), h('span', { text: t.name }), h('b', { class: 'grz' }));
      bar.addEventListener('pointerdown', e => {
        e.preventDefault(); bar.setPointerCapture(e.pointerId); const rz = e.target.classList.contains('grz'); const x0 = e.clientX; let dd = 0;
        const mv = ev => { dd = Math.round((ev.clientX - x0) / W); if (rz) bar.style.width = Math.max(W, p.w + dd * W) - 2 + 'px'; else bar.style.left = p.x + dd * W + 'px'; };
        const upf = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', upf); if (!dd) { openPanel('tasks'); return; } if (rz) commit('Dauer', () => t.duration = Math.max(1, (t.duration || 1) + Math.round(dd * 5 / 7))); else commit('Start verschieben', () => t.start = addDays(sch[t.id].start, dd)); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', upf);
      });
      body.append(bar);
    });
    const names = h('div', { class: 'gn' }, h('div', { class: 'gnh' }, 'Aufgabe'), ...T.map(t => h('div', { class: 'gnr', title: t.name }, lchip(t.layer), ' ', t.name)));
    el.append(h('div', { class: 'gantt' }, names, h('div', { class: 'gscroll' }, head, body)));
  });
  return vw;
}
