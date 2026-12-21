// Zentraler Zustand, Undo/Redo, Berechnungen und Speicherung
import { clone, area, safeExpr, polyLen, endDate, nextWorkday, debounce, uid, inside, centroid } from './util.js';
import { symbol, lineType, bindProject, WALL_TYPES } from '../data/stammdaten.js';
import { fbhStats } from '../calc/fbh.js';

const listeners = new Set();
export const S = { p: null, sel: null, hover: null, saveState: 'lokal', saveNote: '' };
bindProject(() => S.p);
let undo = [], redo = [];
export const on = fn => { listeners.add(fn); return () => listeners.delete(fn); };
let REV = 0;
export const rev = () => REV;
export function emit(what = 'all') { if (what !== 'sel' && what !== 'save') REV++; for (const fn of [...listeners]) try { fn(what); } catch (e) { console.error(e); } }

export function setProject(p, { keepUndo = false } = {}) {
  migrate(p);
  S.p = p; if (!keepUndo) { undo = []; redo = []; }
  emit('all');
}
function migrate(p) {
  for (const k of ['rooms', 'walls', 'stairs', 'zones', 'items', 'lines', 'catalog', 'bom', 'tasks', 'resources']) p[k] ||= [];
  p.meta ||= {}; p.floors ||= [];
  p.taskForLayer ||= {};
  p.customSymbols ||= []; p.customLines ||= []; p.heats ||= [];
  p.heat ||= { te: -12, vl: 35, rl: 28, n: 0.5, uFloor: 0.35, uRoof: 0.25, uExt: 0.28, bUnheated: 0.5, tiWohn: 20, tiBad: 24, tiNeben: 15, simul: 0.6 };
  p.wallTypes ||= clone(WALL_TYPES);
  // Niveauflächen gibt es nicht mehr (Niveau steht am Raum)
  p.zones = [];
  // Wände: Einzelsegmente a/b → Kurvenzug pts, Art (kind) → Wandtyp
  for (const w of p.walls) {
    if (w.a && w.b && !w.pts) { w.pts = [w.a, w.b]; delete w.a; delete w.b; }
    if (!w.type) { w.type = 'wt_' + (w.kind || 'neubau'); delete w.kind; }
    if (!p.wallTypes.some(t => t.id === w.type)) p.wallTypes.push({ id: w.type, name: w.type.replace(/^wt_/, ''), color: '#666666', t: 0.175, u: 0.3 });
  }
  for (const it of p.items) if (it.zRef == null && it.z != null) it.zRef = 'boden';
}
export const wallType = id => S.p.wallTypes.find(t => t.id === id) || { id, name: id, color: '#666', t: 0.175, u: 0 };
export const wallThick = w => w.t ?? wallType(w.type).t ?? 0.175;
// Änderung mit Undo-Schritt. fn verändert S.p direkt.
export function commit(label, fn, what = 'all') {
  undo.push({ label, snap: JSON.stringify(S.p) }); if (undo.length > 80) undo.shift(); redo = [];
  fn(S.p); emit(what); scheduleSave();
}
// Für Ziehen: einmal Snapshot, dann viele Live-Updates ohne neuen Undo-Schritt
let pendingDrag = null;
export function beginLive(label) { pendingDrag = { label, snap: JSON.stringify(S.p) }; }
export function live(fn, what = 'plan') { fn(S.p); emit(what); }
export function endLive(changed = true) { if (pendingDrag && changed) { undo.push(pendingDrag); redo = []; scheduleSave(); emit('all'); } pendingDrag = null; }
export const canUndo = () => undo.length > 0;
export const canRedo = () => redo.length > 0;
export function doUndo() { const u = undo.pop(); if (!u) return; redo.push({ label: u.label, snap: JSON.stringify(S.p) }); S.p = JSON.parse(u.snap); S.sel = null; emit('all'); scheduleSave(); toast('Rückgängig: ' + u.label); }
export function doRedo() { const r = redo.pop(); if (!r) return; undo.push({ label: r.label, snap: JSON.stringify(S.p) }); S.p = JSON.parse(r.snap); S.sel = null; emit('all'); scheduleSave(); toast('Wiederholt: ' + r.label); }
export function select(sel) { S.sel = sel; emit('sel'); }

export const find = (kind, id) => (S.p?.[kind] || []).find(o => o.id === id);
export const floor = id => S.p.floors.find(f => f.id === id);

// ---------- Flächen ----------
export function roomGeoArea(r) { return r.poly?.length > 2 ? area(r.poly) : 0; }
export function roomPartsArea(r) {
  if (!r.parts?.length) return null;
  let s = 0; for (const p of r.parts) { const v = safeExpr(p.expr); if (isNaN(v)) return NaN; s += Math.round(v * 1000 + 1e-6) / 1000; } return s;
}
// Anrechenbare Fläche: Teilflächen (enthalten Faktor bereits) oder Geometrie × Faktor
export function roomCountArea(r) {
  if (r.category === 'nutz') return 0;
  const pa = roomPartsArea(r);
  if (pa != null && !isNaN(pa)) return pa;
  return roomGeoArea(r) * (r.factor ?? 1);
}
export function roomFloorArea(r) { return roomGeoArea(r); } // Bodenfläche lt. Geometrie
export function areaTotals() {
  const t = { wohn: 0, zubehoer: 0, nutz: 0, geo: 0, byUnit: {}, byFloor: {} };
  for (const r of S.p.rooms) {
    const a = roomCountArea(r), g = roomGeoArea(r);
    if (r.category === 'nutz') t.nutz += g; else t[r.category] += a;
    t.geo += g;
    const u = r.unit || '–'; t.byUnit[u] ||= { wohn: 0, zubehoer: 0 }; if (r.category !== 'nutz') t.byUnit[u][r.category] += a;
    t.byFloor[r.floor] ||= { wohn: 0, zubehoer: 0, nutz: 0, geo: 0 }; t.byFloor[r.floor][r.category] += r.category === 'nutz' ? g : a; t.byFloor[r.floor].geo += g;
  }
  return t;
}
export function roomAt(floorId, pt) { return S.p.rooms.find(r => r.floor === floorId && r.poly?.length > 2 && inside(pt, r.poly)); }

// ---------- Stückliste ----------
const catBy = () => Object.fromEntries(S.p.catalog.map(c => [c.id, c]));
// Automatisch aus der Zeichnung: Symbole zählen, Leitungen messen
export function drawingRows() {
  const cats = catBy(); const rows = new Map();
  const bySym = {}, byLine = {};
  for (const c of S.p.catalog) { if (c.symbol) bySym[c.symbol] = c; if (c.line) byLine[c.line] = c; }
  const key = (src, id) => src + ':' + id;
  for (const it of S.p.items) {
    const c = it.catalogId ? cats[it.catalogId] : bySym[it.type];
    const k = key('sym', c ? c.id : it.type);
    const r = rows.get(k) || { key: k, auto: true, source: 'Symbol', catalogId: c?.id || null, name: c?.name || symbol(it.type).name, layer: c?.layer || it.layer, unit: c?.unit || 'Stk', qty: 0, price: c?.price ?? 0, refs: [], floors: new Set() };
    r.qty += 1; r.refs.push({ kind: 'items', id: it.id }); r.floors.add(it.floor); rows.set(k, r);
  }
  for (const ln of S.p.lines) {
    const c = ln.catalogId ? cats[ln.catalogId] : byLine[ln.type];
    const k = key('line', c ? c.id : ln.type);
    const lt = lineType(ln.layer, ln.type);
    const r = rows.get(k) || { key: k, auto: true, source: 'Leitung', catalogId: c?.id || null, name: c?.name || lt?.name || ln.type, layer: c?.layer || ln.layer, unit: c?.unit || 'm', qty: 0, price: c?.price ?? 0, refs: [], floors: new Set() };
    r.qty += polyLen(ln.pts) * (1 + (ln.reserve ?? 0.1)); r.refs.push({ kind: 'lines', id: ln.id }); r.floors.add(ln.floor); rows.set(k, r);
  }
  for (const hz of S.p.heats || []) {
    const lt = lineType('heizung', hz.pipe || 'fbhrohr'); const c = byLine[hz.pipe || 'fbhrohr'];
    const k = key('line', c ? c.id : hz.pipe || 'fbhrohr');
    const r = rows.get(k) || { key: k, auto: true, source: 'Leitung', catalogId: c?.id || null, name: c?.name || lt?.name || 'FBH-Rohr', layer: 'heizung', unit: c?.unit || 'm', qty: 0, price: c?.price ?? 0, refs: [], floors: new Set() };
    r.qty += fbhStats(hz, { manifold: find('items', hz.manifold) }).pipe * 1.05; r.refs.push({ kind: 'heats', id: hz.id }); r.floors.add(hz.floor); rows.set(k, r);
  }
  const over = S.p.autoOverrides || {};
  return [...rows.values()].map(r => { const o = over[r.key] || {}; return { ...r, floors: [...r.floors], taskId: o.taskId ?? S.p.taskForLayer[r.layer] ?? null, status: o.status || 'geplant', total: r.qty * r.price }; });
}
export function manualRowQty(b) {
  if (b.mode === 'rooms') { let s = 0; for (const id of b.rooms || []) { const r = find('rooms', id); if (r) s += roomGeoArea(r); } return s * (b.factor ?? 1); }
  if (b.mode === 'perimeter') { let s = 0; for (const id of b.rooms || []) { const r = find('rooms', id); if (r) { let p = 0; for (let i = 0; i < r.poly.length; i++) { const a = r.poly[i], c = r.poly[(i + 1) % r.poly.length]; p += Math.hypot(a[0] - c[0], a[1] - c[1]); } s += p; } } return s * (b.factor ?? 1); }
  if (b.mode === 'walls') { let s = 0; for (const id of b.rooms || []) { const r = find('rooms', id); if (r) { let p = 0; for (let i = 0; i < r.poly.length; i++) { const a = r.poly[i], c = r.poly[(i + 1) % r.poly.length]; p += Math.hypot(a[0] - c[0], a[1] - c[1]); } const h = r.height ?? floor(r.floor)?.height ?? 2.5; s += p * h; } } return s * (b.factor ?? 1); }
  return +b.qty || 0;
}
export function manualRows() {
  const cats = catBy();
  return S.p.bom.map(b => { const c = b.catalogId ? cats[b.catalogId] : null; const qty = manualRowQty(b); const price = b.price ?? c?.price ?? 0; return { ...b, auto: false, name: b.name || c?.name || '(ohne Bezeichnung)', unit: b.unit || c?.unit || 'Stk', layer: b.layer || c?.layer || 'ausbau', qty, price, total: qty * price }; });
}
export const allBomRows = () => [...drawingRows(), ...manualRows()];

// ---------- Planung ----------
export function schedule() {
  // Startdaten aus Abhängigkeiten (Ende-Anfang) ableiten; feste Starts bleiben
  const T = Object.fromEntries(S.p.tasks.map(t => [t.id, t]));
  const memo = {};
  const calc = (t, stack = new Set()) => {
    if (memo[t.id]) return memo[t.id];
    if (stack.has(t.id)) return { start: t.start, end: endDate(t.start || today_(), t.duration) };
    stack.add(t.id);
    let s = t.start || null;
    for (const d of t.deps || []) { const dt = T[d]; if (!dt) continue; const ns = nextWorkday(calc(dt, stack).end); if (!s || ns > s) s = ns; }
    s ||= S.p.meta.start || today_();
    const r = { start: s, end: endDate(s, t.duration || 1) }; memo[t.id] = r; return r;
  };
  const out = {}; for (const t of S.p.tasks) out[t.id] = calc(t); return out;
}
function today_() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function taskCosts() {
  const res = Object.fromEntries(S.p.resources.map(r => [r.id, r]));
  const rows = allBomRows(); const out = {};
  for (const t of S.p.tasks) {
    const labor = (t.resources || []).reduce((s, a) => s + (+a.hours || 0) * (+res[a.res]?.rate || 0), 0);
    const mat = rows.filter(r => r.taskId === t.id).reduce((s, r) => s + r.total, 0);
    out[t.id] = { labor, mat, extra: +t.cost || 0, total: labor + mat + (+t.cost || 0) };
  }
  return out;
}
export function costSummary() {
  const rows = allBomRows(); const tc = taskCosts();
  const byLayer = {};
  for (const r of rows) { byLayer[r.layer] ||= { mat: 0, labor: 0 }; byLayer[r.layer].mat += r.total; }
  for (const t of S.p.tasks) { const c = tc[t.id]; byLayer[t.layer] ||= { mat: 0, labor: 0 }; byLayer[t.layer].labor += c.labor + c.extra; }
  const mat = rows.reduce((s, r) => s + r.total, 0), labor = Object.values(tc).reduce((s, c) => s + c.labor + c.extra, 0);
  return { byLayer, mat, labor, total: mat + labor, budget: +S.p.meta.budget || 0 };
}

// ---------- Speicherung ----------
const LS = 'hausplaner.projekt.v1';
let db = null, unsub = null, lastSaved = {}, saving = false, again = false;
const SECTIONS = { meta: ['version', 'id', 'name', 'meta', 'heat', 'floors', 'taskForLayer', 'autoOverrides', 'customSymbols', 'customLines', 'wallTypes', 'labelDefault'], geo: ['rooms', 'walls', 'stairs', 'zones'], inst: ['items', 'lines', 'heats'], bom: ['catalog', 'bom'], plan: ['tasks', 'resources'] };
const pick = (p, keys) => Object.fromEntries(keys.filter(k => p[k] !== undefined).map(k => [k, p[k]]));
function localSave() { try { localStorage.setItem(LS, JSON.stringify(S.p)); return true; } catch { return false; } }
export function localLoad() { try { const s = localStorage.getItem(LS); return s ? JSON.parse(s) : null; } catch { return null; } }
const docPath = (sec) => `projects/${S.p.id}/parts/${sec}`;
async function flush() {
  if (!S.p) return;
  const okLocal = localSave();
  if (!db) { S.saveState = okLocal ? 'lokal' : 'nicht gespeichert'; emit('save'); return; }
  if (saving) { again = true; return; }
  saving = true; S.saveState = 'speichert …'; emit('save');
  try {
    for (const [sec, keys] of Object.entries(SECTIONS)) {
      const body = pick(S.p, keys); const js = JSON.stringify(body);
      if (lastSaved[sec] === js) continue;
      if (js.length > 250000) throw { code: 'too_big', message: 'Abschnitt „' + sec + '“ ist zu groß (' + Math.round(js.length / 1024) + ' KB)' };
      await db.doc(docPath(sec)).set({ json: js, at: Date.now() });
      lastSaved[sec] = js;
    }
    await db.doc('projects/' + S.p.id).set({ name: S.p.name, at: Date.now() });
    S.saveState = 'gespeichert'; S.saveNote = '';
  } catch (e) { S.saveState = 'Fehler'; S.saveNote = e?.message || String(e); console.warn(e); }
  saving = false; emit('save');
  if (again) { again = false; flush(); }
}
export const scheduleSave = debounce(flush, 900);
export const saveNow = flush;

// db verbinden: lädt gespeicherten Stand (falls vorhanden) und hört auf Änderungen anderer Geräte
export async function connectDb(onLoaded) {
  try {
    const d = await window.claude?.use?.('db');
    if (!d) return false;
    db = d;
    const id = S.p.id;
    const timer = setTimeout(() => { if (S.saveState === 'verbinde …') { S.saveState = 'lokal'; S.saveNote = 'Online-Speicher antwortet nicht'; emit('save'); } }, 10000);
    S.saveState = 'verbinde …'; emit('save');
    let first = true;
    unsub = db.collection(`projects/${id}/parts`).onSnapshot(snap => {
      if (snap.metadata.fromCache && first) return;
      clearTimeout(timer);
      const remote = {}; for (const d of snap.docs) { const v = d.data(); if (v?.json) remote[d.id] = v.json; }
      if (first) {
        first = false;
        if (Object.keys(remote).length) {
          const merged = clone(S.p);
          for (const [sec, js] of Object.entries(remote)) { try { Object.assign(merged, JSON.parse(js)); lastSaved[sec] = js; } catch { } }
          setProject(merged); onLoaded?.('remote');
        } else { flush(); onLoaded?.('neu'); }
        S.saveState = 'gespeichert'; emit('save'); return;
      }
      if (snap.metadata.hasPendingWrites) return;
      // Änderungen von einem anderen Gerät übernehmen
      let changed = false; const merged = clone(S.p);
      for (const [sec, js] of Object.entries(remote)) { if (lastSaved[sec] !== js) { try { Object.assign(merged, JSON.parse(js)); lastSaved[sec] = js; changed = true; } catch { } } }
      if (changed && !pendingDrag) { S.p = merged; emit('all'); toast('Änderungen von einem anderen Gerät übernommen'); }
    }, err => { clearTimeout(timer); S.saveState = 'lokal'; S.saveNote = 'Online-Speicher nicht verfügbar (' + err.code + ')'; emit('save'); });
    return true;
  } catch (e) { console.warn(e); return false; }
}

// Kleine Rückmeldung
let toastEl;
export function toast(msg) {
  toastEl ||= Object.assign(document.createElement('div'), { className: 'toast', role: 'status' });
  document.body.append(toastEl); toastEl.textContent = msg; toastEl.classList.add('show');
  clearTimeout(toastEl._t); toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 2600);
}
export { uid };
