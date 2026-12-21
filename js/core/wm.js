// Andock-Fenster-Manager: Fenster teilen sich den Arbeitsbereich lückenlos (Teilungen mit Trennbalken).
// Tabs lassen sich per Ziehen als Tab einfügen oder links/rechts/oben/unten an ein anderes Fenster andocken.
import { h, uid, clamp } from './util.js';

const types = {};
export const registerPanel = (type, def) => { types[type] = def; };
const W = { root: null, panels: {}, inst: {}, el: null, focus: null, max: null };
const LSK = 'hausplaner.dock.v1';

export function initWM(el) {
  W.el = el;
  new ResizeObserver(() => { const n = el.clientWidth < 760; if (n !== W.narrow) { W.narrow = n; render(); } }).observe(el);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && W.drag) endDrag(true); });
}

// ---------- Baum-Hilfen ----------
const isG = n => n?.t === 'g';
function walk(n, fn, parent = null) { if (!n) return; fn(n, parent); if (n.t === 's') n.kids.forEach(k => walk(k, fn, n)); }
function groups() { const a = []; walk(W.root, n => isG(n) && a.push(n)); return a; }
const groupOf = pid => groups().find(g => g.tabs.includes(pid));
function parentOf(node) { let p = null; walk(W.root, (n, par) => { if (n === node) p = par; }); return p; }
function replace(node, nw) { const p = parentOf(node); if (!p) W.root = nw; else p.kids[p.kids.indexOf(node)] = nw; }
function removeNode(node) {
  const p = parentOf(node);
  if (!p) { W.root = null; return; }
  const i = p.kids.indexOf(node); const s = p.sizes.splice(i, 1)[0]; p.kids.splice(i, 1);
  if (p.kids.length) { const j = Math.min(i, p.kids.length - 1); p.sizes[j] += s; }
  if (p.kids.length === 1) replace(p, p.kids[0]);
  normalize();
}
function normalize() { walk(W.root, n => { if (n.t !== 's') return; const t = n.sizes.reduce((a, b) => a + b, 0) || 1; n.sizes = n.sizes.map(x => x / t); }); 
  // gleiche Richtung verschachtelt -> zusammenfassen
  walk(W.root, n => { if (n.t !== 's') return; for (let i = 0; i < n.kids.length; i++) { const k = n.kids[i]; if (k.t === 's' && k.dir === n.dir) { const s = n.sizes[i]; n.kids.splice(i, 1, ...k.kids); n.sizes.splice(i, 1, ...k.sizes.map(x => x * s)); i--; } } }); }
// neue Gruppe neben target einfügen; side: left|right|top|bottom
function dock(target, g, side, frac = 0.5) {
  const dir = side === 'left' || side === 'right' ? 'h' : 'v', before = side === 'left' || side === 'top';
  if (!target) { W.root = g; return; }
  const p = parentOf(target);
  if (p && p.dir === dir && target !== W.root) {
    const i = p.kids.indexOf(target); const s = p.sizes[i];
    p.sizes[i] = s * (1 - frac); p.kids.splice(before ? i : i + 1, 0, g); p.sizes.splice(before ? i : i + 1, 0, s * frac);
  } else replace(target, { t: 's', dir, kids: before ? [g, target] : [target, g], sizes: before ? [frac, 1 - frac] : [1 - frac, frac] });
  normalize();
}
const newGroup = tabs => ({ t: 'g', id: uid('g'), tabs, active: tabs[0] });

// ---------- Öffentliche API ----------
export function restoreLayout() {
  try {
    const s = JSON.parse(localStorage.getItem(LSK) || 'null'); if (!s?.root) return false;
    for (const [id, p] of Object.entries(s.panels)) if (types[p.type]) W.panels[id] = p;
    W.root = s.root; W.focus = s.focus;
    for (const g of groups()) { g.tabs = g.tabs.filter(t => W.panels[t]); if (!g.tabs.includes(g.active)) g.active = g.tabs[0]; }
    for (const g of groups()) if (!g.tabs.length) removeNode(g);
    if (!W.root) return false;
    render(); return true;
  } catch (e) { console.warn("Layout nicht wiederhergestellt", e); W.root = null; W.panels = {}; return false; }
}
// Ansicht (Fensteraufteilung samt Plan-Ausschnitt) für die Projektdatei
export const getLayout = () => JSON.parse(JSON.stringify({ root: W.root, panels: W.panels, focus: W.focus }));
export function applyLayout(s) {
  if (!s?.root) return false;
  for (const pid of Object.keys(W.panels)) { W.inst[pid]?.destroy?.(); W.inst[pid]?.el?.remove(); }
  W.root = null; W.panels = {}; W.inst = {}; W.max = null;
  try { localStorage.setItem(LSK, JSON.stringify(s)); } catch { }
  return restoreLayout();
}
function save() { try { localStorage.setItem(LSK, JSON.stringify({ root: W.root, panels: W.panels, focus: W.focus })); } catch { } window.dispatchEvent(new Event('hp:layout')); }

// opt: into (pid) -> als Tab dazu; dock: {pid|null, side, frac} -> daneben andocken; background
export function openPanel(type, params = {}, opt = {}) {
  const key = types[type]?.key?.(params) ?? type;
  if (!opt.forceNew) for (const [pid, p] of Object.entries(W.panels)) if (p.type === type && (types[type]?.key?.(p.params) ?? type) === key) {
    if (opt.update) { p.params = { ...p.params, ...params }; W.inst[pid]?.setParams?.(p.params); }
    focusPanel(pid); return pid;
  }
  const pid = uid('p'); W.panels[pid] = { type, params };
  let g = opt.into ? groupOf(opt.into) : null;
  if (g) { g.tabs.push(pid); if (!opt.background) g.active = pid; }
  else if (opt.dock || !W.root) { const t = opt.dock?.pid ? groupOf(opt.dock.pid) : W.root; g = newGroup([pid]); dock(t, g, opt.dock?.side || 'right', opt.dock?.frac ?? 0.4); }
  else {
    // Standard: als Tab in das zuletzt benutzte passende Fenster (Pläne zu Plänen, Listen zu Listen)
    const isPlan = type === 'plan'; const gs = groups();
    g = gs.find(x => x.id === W.focus && x.tabs.some(t => (W.panels[t].type === 'plan') === isPlan)) || gs.find(x => x.tabs.some(t => (W.panels[t].type === 'plan') === isPlan));
    if (g) { g.tabs.push(pid); g.active = pid; }
    else { g = newGroup([pid]); dock(W.root, g, isPlan ? 'left' : 'right', isPlan ? 0.6 : 0.4); }
  }
  if (!opt.background) W.focus = g.id;
  render(); return pid;
}
export function focusPanel(pid) { const g = groupOf(pid); if (!g) return; g.active = pid; W.focus = g.id; if (W.max && W.max !== g.id) W.max = null; render(); }
export function closePanel(pid) {
  const g = groupOf(pid); if (!g) return;
  g.tabs = g.tabs.filter(t => t !== pid); if (g.active === pid) g.active = g.tabs[g.tabs.length - 1];
  if (!g.tabs.length) { removeNode(g); if (W.max === g.id) W.max = null; }
  W.inst[pid]?.destroy?.(); W.inst[pid]?.el?.remove(); delete W.inst[pid]; delete W.panels[pid];
  render();
}
export const panelsOf = type => Object.entries(W.panels).filter(([, p]) => p.type === type).map(([id]) => id);
export const instance = pid => W.inst[pid];
export function broadcast() { }
export function arrange(mode) {
  const all = groups().flatMap(g => g.tabs); if (!all.length) return;
  W.max = null;
  if (mode === 'tabs') W.root = newGroup(all);
  else {
    const gs = mode === 'split' ? all.map(p => newGroup([p])) : groups();
    const cols = Math.ceil(Math.sqrt(gs.length)), rows = [];
    for (let i = 0; i < gs.length; i += cols) rows.push(gs.slice(i, i + cols));
    const row = r => r.length === 1 ? r[0] : { t: 's', dir: 'h', kids: r, sizes: r.map(() => 1 / r.length) };
    W.root = rows.length === 1 ? row(rows[0]) : { t: 's', dir: 'v', kids: rows.map(row), sizes: rows.map(() => 1 / rows.length) };
  }
  render();
}
export function resetLayout(defaultFn) { for (const pid of Object.keys(W.panels)) { W.inst[pid]?.destroy?.(); W.inst[pid]?.el?.remove(); } W.root = null; W.panels = {}; W.inst = {}; W.max = null; defaultFn?.(); render(); }

// ---------- Darstellung ----------
function ensureInst(pid) {
  if (W.inst[pid]) return W.inst[pid];
  const p = W.panels[pid], def = types[p.type];
  const el = h('div', { class: 'pbody', 'data-pid': pid });
  const api = { pid, setTitle: () => render(), close: () => closePanel(pid), params: p.params, setParams: np => { p.params = { ...p.params, ...np }; save(); renderTabsOnly(); } };
  const inst = def.create(el, p.params, api) || {}; inst.el = el; W.inst[pid] = inst; return inst;
}
const titleOf = pid => { const p = W.panels[pid]; return types[p.type]?.title?.(p.params) || p.type; };
function renderTabsOnly() { for (const g of groups()) { const el = W.el.querySelector(`.win[data-gid="${g.id}"] .tabs`); if (el) fillTabs(el, g); } }
function fillTabs(el, g) {
  el.textContent = '';
  for (const pid of g.tabs) el.append(h('div', { class: 'tab' + (pid === g.active ? ' on' : ''), role: 'tab', 'aria-selected': pid === g.active ? 'true' : 'false', tabindex: 0, 'data-pid': pid, title: titleOf(pid) },
    h('span', { class: 'tt', text: titleOf(pid) }), h('button', { class: 'tx', 'aria-label': 'Tab schließen', 'data-close': pid, text: '×' })));
}
export function render() {
  if (!W.el) return;
  // Panels vor dem Neuaufbau einsammeln, damit ihr Zustand erhalten bleibt
  const park = document.createDocumentFragment();
  for (const i of Object.values(W.inst)) if (i.el) park.append(i.el);
  W.el.textContent = '';
  W.el.classList.toggle('empty', !W.root);
  if (W.root) {
    let node = W.root;
    if (W.max || W.narrow) { const g = groups().find(x => x.id === (W.max || W.focus)) || groups()[0]; node = g; }
    W.el.append(build(node));
  }
  save();
  for (const g of groups()) { const i = W.inst[g.active]; if (i && i.el.isConnected) i.shown?.(); }
}
function build(n) {
  if (n.t === 's') {
    const el = h('div', { class: 'split ' + n.dir });
    n.kids.forEach((k, i) => {
      if (i) el.append(splitter(n, i));
      const c = build(k); c.style.flex = `${n.sizes[i]} 1 0`; el.append(c);
    });
    return el;
  }
  const g = n;
  const el = h('section', { class: 'win' + (g.id === W.focus ? ' front' : '') + (W.max === g.id ? ' max' : ''), 'data-gid': g.id },
    h('div', { class: 'bar' }, h('div', { class: 'tabs', role: 'tablist' }), h('div', { class: 'wbtns' },
      h('button', { class: 'ib', title: W.max === g.id ? 'Wiederherstellen' : 'Maximieren', 'aria-label': 'Maximieren', 'data-act': 'max', html: '<svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' }),
      h('button', { class: 'ib', title: 'Fenster schließen', 'aria-label': 'Schließen', 'data-act': 'close', html: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6"/></svg>' }))),
    h('div', { class: 'wbody' }));
  fillTabs(el.querySelector('.tabs'), g);
  const body = el.querySelector('.wbody');
  for (const pid of g.tabs) { const inst = ensureInst(pid); inst.el.hidden = pid !== g.active; body.append(inst.el); if (pid === g.active && inst.stale) { inst.stale = false; inst.update?.('all'); } }
  bindGroup(el, g);
  return el;
}
function splitter(n, i) {
  const s = h('div', { class: 'splitter ' + n.dir, role: 'separator', 'aria-orientation': n.dir === 'h' ? 'vertical' : 'horizontal', tabindex: 0, title: 'Ziehen ändert die Größe, Doppelklick verteilt gleichmäßig' });
  s.addEventListener('pointerdown', e => {
    e.preventDefault(); s.setPointerCapture(e.pointerId); s.classList.add('on');
    const box = s.parentNode.getBoundingClientRect(), total = n.dir === 'h' ? box.width : box.height;
    const a = s.previousElementSibling, b = s.nextElementSibling, sum = n.sizes[i - 1] + n.sizes[i];
    const ra = a.getBoundingClientRect(), start = n.dir === 'h' ? ra.left : ra.top, pairPx = (n.dir === 'h' ? ra.width + b.getBoundingClientRect().width : ra.height + b.getBoundingClientRect().height);
    const mv = ev => { const pos = (n.dir === 'h' ? ev.clientX : ev.clientY) - start; const f = clamp(pos / pairPx, 0.08, 0.92); n.sizes[i - 1] = sum * f; n.sizes[i] = sum * (1 - f); a.style.flex = `${n.sizes[i - 1]} 1 0`; b.style.flex = `${n.sizes[i]} 1 0`; };
    const up = () => { s.removeEventListener('pointermove', mv); s.removeEventListener('pointerup', up); s.classList.remove('on'); save(); };
    s.addEventListener('pointermove', mv); s.addEventListener('pointerup', up);
  });
  s.addEventListener('dblclick', () => { const sum = n.sizes[i - 1] + n.sizes[i]; n.sizes[i - 1] = n.sizes[i] = sum / 2; render(); });
  s.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return; e.preventDefault(); const st = 0.03 * d; if (n.sizes[i - 1] + st > 0.05 && n.sizes[i] - st > 0.05) { n.sizes[i - 1] += st; n.sizes[i] -= st; render(); W.el.querySelectorAll('.splitter')[0]?.focus(); } });
  return s;
}
function bindGroup(el, g) {
  el.addEventListener('pointerdown', () => { if (W.focus !== g.id) { W.focus = g.id; W.el.querySelectorAll('.win.front').forEach(x => x.classList.remove('front')); el.classList.add('front'); save(); } }, true);
  el.querySelector('.wbtns').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'max') { W.max = W.max === g.id ? null : g.id; W.focus = g.id; render(); }
    if (b.dataset.act === 'close') for (const pid of [...g.tabs]) closePanel(pid);
  });
  const bar = el.querySelector('.bar');
  bar.addEventListener('dblclick', e => { if (e.target.closest('.wbtns,.tx')) return; W.max = W.max === g.id ? null : g.id; render(); });
  bar.addEventListener('click', e => { const x = e.target.closest('.tx'); if (x) { e.stopPropagation(); closePanel(x.dataset.close); } });
  bar.addEventListener('keydown', e => { const t = e.target.closest('.tab'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); focusPanel(t.dataset.pid); } });
  bar.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.wbtns,.tx')) return;
    const tab = e.target.closest('.tab');
    if (tab && g.active !== tab.dataset.pid) { g.active = tab.dataset.pid; W.focus = g.id; for (const pid of g.tabs) W.inst[pid].el.hidden = pid !== g.active; const i = W.inst[g.active]; if (i?.stale) { i.stale = false; i.update?.('all'); } i?.shown?.(); renderTabsOnly(); save(); }
    W.drag = { g, pid: tab?.dataset.pid || null, x: e.clientX, y: e.clientY, moved: false, bar };
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove', dragMove);
  bar.addEventListener('pointerup', () => endDrag(false));
  bar.addEventListener('pointercancel', () => endDrag(true));
}

// ---------- Ziehen & Andocken ----------
let hint, ghost;
function dragMove(e) {
  const d = W.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
  if (!d.moved) { d.moved = true; ghost = h('div', { class: 'dragghost', text: d.pid ? titleOf(d.pid) : d.g.tabs.map(titleOf).join(', ') }); document.body.append(ghost); }
  ghost.style.left = e.clientX + 12 + 'px'; ghost.style.top = e.clientY + 8 + 'px';
  const ws = W.el.getBoundingClientRect();
  d.drop = null;
  // Außenrand des Arbeitsbereichs: am ganzen Layout andocken
  const ex = 16, overBar = document.elementsFromPoint(e.clientX, e.clientY).some(x => x.classList?.contains('bar'));
  if (!overBar) { if (e.clientX - ws.left < ex) d.drop = { root: true, side: 'left' }; else if (ws.right - e.clientX < ex) d.drop = { root: true, side: 'right' }; else if (e.clientY - ws.top < ex) d.drop = { root: true, side: 'top' }; else if (ws.bottom - e.clientY < ex) d.drop = { root: true, side: 'bottom' }; }
  if (!d.drop) {
    const t = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains('win'));
    const tg = t && groups().find(x => x.id === t.dataset.gid);
    if (tg) {
      const r = t.getBoundingClientRect(), br = t.querySelector('.bar').getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      let side = 'center';
      if (e.clientY > br.bottom) { const m = Math.min(fx, 1 - fx, fy, 1 - fy); if (m < 0.25) side = m === fx ? 'left' : m === 1 - fx ? 'right' : m === fy ? 'top' : 'bottom'; }
      const self = tg === d.g && (!d.pid || d.g.tabs.length === 1);
      if (!(self && side !== 'center') && !(tg === d.g && !d.pid)) d.drop = { g: tg, side, el: t };
      if (tg === d.g && d.pid && side === 'center') {
        // Umsortieren innerhalb der Tableiste
        const tabs = [...t.querySelectorAll('.tab')]; const over = tabs.find(x => { const b = x.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right; });
        d.drop = { g: tg, side: 'center', el: t, before: over?.dataset.pid };
      }
    }
  }
  showHint(d.drop, ws);
}
function showHint(dr, ws) {
  hint ||= h('div', { class: 'drophint' }); if (!hint.isConnected) document.body.append(hint);
  if (!dr) { hint.style.display = 'none'; return; }
  const r = dr.root ? ws : dr.el.getBoundingClientRect();
  let [x, y, w, hh] = [r.left, r.top, r.width, r.height];
  const f = dr.root ? 0.3 : 0.5;
  if (dr.side === 'left') w *= f; else if (dr.side === 'right') { x += w * (1 - f); w *= f; } else if (dr.side === 'top') hh *= f; else if (dr.side === 'bottom') { y += hh * (1 - f); hh *= f; }
  Object.assign(hint.style, { display: 'grid', left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' });
  hint.textContent = dr.side === 'center' ? 'Als Tab einfügen' : 'Hier andocken';
}
function endDrag(cancel) {
  const d = W.drag; W.drag = null; ghost?.remove(); ghost = null; if (hint) hint.style.display = 'none';
  if (!d || !d.moved || cancel || !d.drop) return;
  const dr = d.drop, moving = d.pid ? [d.pid] : [...d.g.tabs];
  if (dr.g === d.g && dr.side === 'center') { // Umsortieren
    if (d.pid && dr.before && dr.before !== d.pid) { const a = d.g.tabs; a.splice(a.indexOf(d.pid), 1); a.splice(a.indexOf(dr.before), 0, d.pid); }
    render(); return;
  }
  // aus Quelle entfernen
  d.g.tabs = d.g.tabs.filter(t => !moving.includes(t));
  if (d.g.active && !d.g.tabs.includes(d.g.active)) d.g.active = d.g.tabs[0];
  const target = dr.root ? null : dr.g;
  if (!d.g.tabs.length) { if (W.max === d.g.id) W.max = null; removeNode(d.g); }
  if (dr.side === 'center' && target) { target.tabs.push(...moving); target.active = moving[0]; W.focus = target.id; }
  else { const ng = newGroup(moving); dock(dr.root ? W.root : target, ng, dr.side, dr.root ? 0.3 : 0.5); W.focus = ng.id; }
  render();
}
