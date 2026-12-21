// Start, Seitenmenü (Gliederung) und Panel-Registrierung
import { h, esc, num } from './core/util.js';
import { S, on, setProject, localLoad, connectDb, doUndo, doRedo, canUndo, canRedo, select, find, toast, roomGeoArea, emit } from './core/store.js';
import { LAYERS, layer } from './data/stammdaten.js';
import { buildSample } from './data/beispiel.js';
import { buildMusterhaus } from './data/musterhaus.js';
import { initWM, registerPanel, openPanel, focusPanel, restoreLayout, arrange, resetLayout } from './core/wm.js';
import { createPlan } from './plan/plan.js';
import * as V_eigenschaften from './views/eigenschaften.js';
import * as V_flaechen from './views/flaechen.js';
import * as V_stueckliste from './views/stueckliste.js';
import * as V_katalog from './views/katalog.js';
import * as V_aufgaben from './views/aufgaben.js';
import * as V_zeitplan from './views/zeitplan.js';
import * as V_ressourcen from './views/ressourcen.js';
import * as V_kosten from './views/kosten.js';
import * as V_raumblatt from './views/raumblatt.js';
import * as V_geschosse from './views/geschosse.js';
import * as V_uebersicht from './views/uebersicht.js';
import * as V_daten from './views/daten.js';
import * as V_netz from './views/netz.js';
import * as V_heizlast from './views/heizlast.js';
import { showInPlan } from './views/common.js';
import { F, saveFile, openFile } from './core/datei.js';
import { C as CLOUD } from './core/cloud.js';
const P = { ...V_eigenschaften, ...V_flaechen, ...V_stueckliste, ...V_katalog, ...V_aufgaben, ...V_zeitplan, ...V_ressourcen, ...V_kosten, ...V_raumblatt, ...V_geschosse, ...V_uebersicht, ...V_daten, ...V_netz, ...V_heizlast, showInPlan };

const fl = id => S.p?.floors.find(f => f.id === id);
registerPanel('plan', { title: p => `Grundriss ${p.floor || 'EG'}${p.layer && p.layer !== 'arch' ? ' · ' + layer(p.layer).short : ''}`, key: p => (p.floor || 'EG') + ':' + (p.layer || 'arch'), size: [900, 620], create: createPlan });
registerPanel('props', { title: () => 'Eigenschaften', size: [380, 560], create: P.createProps });
registerPanel('areas', { title: () => 'Flächenberechnung', size: [820, 600], create: P.createAreas });
registerPanel('bom', { title: () => 'Stückliste', size: [980, 600], create: P.createBom });
registerPanel('catalog', { title: () => 'Materialkatalog', size: [900, 580], create: P.createCatalog });
registerPanel('tasks', { title: () => 'Aufgaben', size: [900, 560], create: P.createTasks });
registerPanel('gantt', { title: () => 'Zeitplan', size: [980, 460], create: P.createGantt });
registerPanel('resources', { title: () => 'Ressourcen', size: [820, 420], create: P.createResources });
registerPanel('costs', { title: () => 'Kosten', size: [760, 600], create: P.createCosts });
registerPanel('room', { title: p => { const r = find('rooms', p.id); return r ? `Raum ${r.nr || ''} ${r.name}` : 'Raum'; }, key: p => p.id, size: [460, 560], create: P.createRoom });
registerPanel('floors', { title: () => 'Geschosse & Projekt', size: [900, 520], create: P.createFloors });
registerPanel('overview', { title: () => 'Übersicht', size: [760, 560], create: P.createOverview });
registerPanel('net', { title: () => 'Netzprüfung & Simulation', size: [760, 620], create: P.createNet });
registerPanel('heatload', { title: () => 'Heizlast', size: [900, 620], create: P.createHeatLoad });
registerPanel('data', { title: () => 'Daten & Export', size: [620, 560], create: P.createData });

const ICON = {
  plan: '<path d="M2 2h12v12H2zM2 8h6V2M8 11h6" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  list: '<path d="M5 4h9M5 8h9M5 12h9M2 4h1M2 8h1M2 12h1" stroke="currentColor" stroke-width="1.6"/>',
  area: '<path d="M2 14V2l12 12z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  cal: '<rect x="2" y="3" width="12" height="11" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 6h12M5 1v4M11 1v4" stroke="currentColor" stroke-width="1.4"/>',
  euro: '<path d="M12 4a5 5 0 1 0 0 8M3 7h7M3 9h7" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  home: '<path d="M2 8l6-6 6 6v6H2z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  dot: '<circle cx="8" cy="8" r="4"/>',
  gear: '<circle cx="8" cy="8" r="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1v3M8 12v3M1 8h3M12 8h3M3 3l2 2M11 11l2 2M3 13l2-2M11 5l2-2" stroke="currentColor" stroke-width="1.4"/>',
};
const ic = (k, color) => `<svg viewBox="0 0 16 16" fill="${color || 'currentColor'}" aria-hidden="true">${ICON[k]}</svg>`;

let lastFloor = 'EG'; const openSec = new Set(['p', 'z', 'a', 'b', 'pl']); let roomFilter = '';
function sidebar() {
  const nav = document.getElementById('nav'); if (!S.p) return;
  const sec = (id, title, items) => h('section', { class: 'ns' + (openSec.has(id) ? ' open' : '') },
    h('button', { class: 'nsh', 'aria-expanded': openSec.has(id) ? 'true' : 'false', onclick: () => { openSec.has(id) ? openSec.delete(id) : openSec.add(id); sidebar(); } }, h('span', { text: title }), h('i', { text: openSec.has(id) ? '–' : '+' })),
    openSec.has(id) ? h('div', { class: 'nsb' }, ...items) : null);
  const item = (label, iconHtml, fn, sub, cls = '') => h('button', { class: 'ni ' + cls, onclick: fn }, h('span', { class: 'nic', html: iconHtml }), h('span', { class: 'nl', text: label }), sub ? h('small', { text: sub }) : null);
  const fArea = f => S.p.rooms.filter(r => r.floor === f.id).reduce((s, r) => s + roomGeoArea(r), 0);
  const roomsEl = [h('input', { type: 'search', class: 'rf', placeholder: 'Raum suchen …', 'aria-label': 'Räume filtern', value: roomFilter, oninput: e => { roomFilter = e.target.value; const x = e.target.selectionStart; sidebar(); const n = document.querySelector('#nav .rf'); n.focus(); n.setSelectionRange(x, x); } })];
  for (const f of S.p.floors) {
    const rs = S.p.rooms.filter(r => r.floor === f.id && (!roomFilter || `${r.nr} ${r.name}`.toLowerCase().includes(roomFilter.toLowerCase()))).sort((a, b) => (a.nr || '').localeCompare(b.nr || '', 'de', { numeric: true }));
    if (!rs.length) continue;
    roomsEl.push(h('div', { class: 'ng', text: f.name }));
    for (const r of rs) roomsEl.push(h('button', { class: 'ni room' + (S.sel?.kind === 'rooms' && S.sel.id === r.id ? ' on' : ''), onclick: () => { P.showInPlan('rooms', r.id); }, ondblclick: () => openPanel('room', { id: r.id }, { update: true }), title: 'Klick: im Plan zeigen · Doppelklick: Raumblatt' }, h('span', { class: 'nnr', text: r.nr || '' }), h('span', { class: 'nl', text: r.name }), h('small', { text: num(roomGeoArea(r), 1) })));
  }
  nav.textContent = '';
  nav.append(
    sec('p', 'Projekt', [item('Übersicht', ic('home'), () => openPanel('overview')), item('Geschosse & Projektdaten', ic('gear'), () => openPanel('floors'))]),
    sec('z', 'Zeichnung', [...S.p.floors.map(f => item(`Grundriss ${f.name}`, ic('plan'), () => { lastFloor = f.id; openPanel('plan', { floor: f.id }); }, num(fArea(f), 0) + ' m²')),
      h('div', { class: 'ng', text: 'Gewerke' }), ...LAYERS.filter(l => l.id !== 'arch').map(l => item(l.name, ic('dot', l.color), () => openPanel('plan', { floor: lastFloor, layer: l.id }), S.p.items.filter(i => i.layer === l.id).length + S.p.lines.filter(i => i.layer === l.id).length || ''))]),
    sec('r', 'Räume', roomsEl),
    sec('a', 'Auswertung', [item('Flächenberechnung', ic('area'), () => openPanel('areas')), item('Stückliste', ic('list'), () => openPanel('bom')), item('Materialkatalog', ic('list'), () => openPanel('catalog')), item('Kosten', ic('euro'), () => openPanel('costs'))]),
    sec('b', 'Berechnung', [item('Netzprüfung & Simulation', ic('gear'), () => openPanel('net')), item('Heizlast', ic('area'), () => openPanel('heatload'))]),
    sec('pl', 'Projektplanung', [item('Aufgaben', ic('list'), () => openPanel('tasks'), S.p.tasks.filter(t => t.status !== 'fertig').length + ' offen'), item('Zeitplan', ic('cal'), () => openPanel('gantt')), item('Ressourcen', ic('list'), () => openPanel('resources'))]),
    sec('w', 'Werkzeuge', [item('Eigenschaften der Auswahl', ic('gear'), () => openPanel('props')), item('Daten & Export', ic('gear'), () => openPanel('data'))]),
  );
}

function defaultLayout() {
  // Plan links, rechts oben Eigenschaften/Übersicht, rechts unten Auswertungen – alle aneinander angedockt
  const fls = S.p.floors.map(f => f.id), first = fls.includes('EG') ? 'EG' : fls[0];
  const a = openPanel('plan', { floor: first });
  for (const f of fls) if (f !== first) openPanel('plan', { floor: f }, { into: a, background: true });
  const b = openPanel('props', {}, { dock: { pid: a, side: 'right', frac: 0.37 } });
  openPanel('overview', {}, { into: b, background: true });
  const c = openPanel('areas', {}, { dock: { pid: b, side: 'bottom', frac: 0.5 } });
  openPanel('bom', {}, { into: c, background: true }); openPanel('tasks', {}, { into: c, background: true }); openPanel('gantt', {}, { into: c, background: true });
  focusPanel(a);
}

function header() {
  const st = document.getElementById('save');
  const parts = [F.name ? (F.dirty && !F.handle ? '● ' : '') + F.name + (F.handle ? (F.dirty ? ' (speichert …)' : ' ✓') : '') : S.saveState];
  if (CLOUD.state && CLOUD.state !== 'aus') parts.push('Supabase: ' + CLOUD.state);
  st.textContent = parts.join(' · '); st.dataset.s = CLOUD.state === 'Fehler' ? 'Fehler' : S.saveState; st.title = [S.saveNote, CLOUD.note].filter(Boolean).join(' · ') || 'Browser-Speicher: ' + S.saveState;
  document.getElementById('undo').disabled = !canUndo(); document.getElementById('redo').disabled = !canRedo();
  const t = document.getElementById('ptitle'); if (S.p) t.textContent = S.p.name;
}

async function boot() {
  initWM(document.getElementById('ws'));
  document.getElementById('fopen').onclick = openFile; document.getElementById('fsave').onclick = saveFile;
  document.getElementById('undo').onclick = doUndo; document.getElementById('redo').onclick = doRedo;
  document.getElementById('menu').onclick = () => document.body.classList.toggle('navopen');
  document.getElementById('lay').onchange = e => { const v = e.target.value; e.target.value = ''; if (v === 'reset') resetLayout(defaultLayout); else arrange(v); };
  window.addEventListener('keydown', e => {
    const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); openFile(); }
  });
  window.addEventListener('hp:open-props', () => openPanel('props'));
  window.addEventListener('hp:open', e => openPanel(e.detail));
  window.addEventListener('hp:reset-layout', () => resetLayout(defaultLayout));
  on(what => { header(); if (what !== 'save' && what !== 'plan') sidebar(); });
  let p = localLoad(), fromLocal = !!p;
  try { if (!p) { p = buildMusterhaus(); } }
  catch (e) { document.getElementById('ws').append(h('p', { class: 'err', text: 'Beispieldaten konnten nicht geladen werden: ' + e.message })); return; }
  setProject(p);
  if (!restoreLayout()) defaultLayout();
  document.getElementById('boot')?.remove();
  connectDb(src => { if (src === 'remote') toast('Gespeicherten Projektstand geladen'); });
  if (!fromLocal) setTimeout(() => toast('Musterhaus geladen – eigenes Projekt über „Neues Projekt“ oder „Öffnen“'), 600);
}
boot();
