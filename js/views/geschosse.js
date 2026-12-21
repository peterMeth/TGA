// Geschosse, Planvorlagen und Projektdaten
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { deleteFloor, deleteWallType, deleteLineType, deleteSymbol, wallTypeDialog, lineTypeDialog, symbolDialog } from '../core/typen.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';


export function createFloors(root) {
  let dragIdx = null;
  const move = (from, to) => { if (from === to || from == null) return; commit('Reihenfolge Geschosse', P => { const [f] = P.floors.splice(from, 1); P.floors.splice(to, 0, f); }); };
  return view(root, el => {
    el.append(h('p', { class: 'muted', text: 'Reihenfolge per Ziehen am Griff ⠿ (oder ↑ ↓) ändern – sie gilt für die Geschoss-Knöpfe im Plan und „Geschoss darunter einblenden“. Niveau = Höhe des Fertigfußbodens (FFB) relativ zum EG.' }));
    const rows = S.p.floors.map((f, i) => {
      f.underlay ||= { src: '', x: 0, y: 0, w: 20, h: 20, opacity: 0.5, visible: false }; const u = f.underlay;
      const tr = h('tr', {
        draggable: 'true',
        ondragstart: e => { dragIdx = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', f.id); },
        ondragover: e => { if (dragIdx == null) return; e.preventDefault(); tr.classList.add('dragover'); },
        ondragleave: () => tr.classList.remove('dragover'),
        ondrop: e => { e.preventDefault(); tr.classList.remove('dragover'); const fr = dragIdx; dragIdx = null; move(fr, i); },
        ondragend: () => { dragIdx = null; },
      },
        h('td', { class: 'nowrap' }, h('span', { class: 'grip', title: 'Ziehen zum Umsortieren', text: '⠿' }), h('button', { class: 'ib', 'aria-label': 'nach oben', disabled: i ? null : 'disabled', onclick: () => move(i, i - 1), text: '↑' }), h('button', { class: 'ib', 'aria-label': 'nach unten', disabled: i < S.p.floors.length - 1 ? null : 'disabled', onclick: () => move(i, i + 1), text: '↓' })),
        h('td', { text: f.id }), h('td', {}, inp(f.name, v => commit('Geschoss', () => f.name = v))), h('td', {}, numIn(f.level, v => commit('Niveau', () => f.level = v || 0), { w: '5em' })), h('td', {}, numIn(f.height, v => commit('Höhe', () => f.height = v || 2.5), { w: '5em' })),
        h('td', { class: 'r', text: S.p.rooms.filter(r => r.floor === f.id).length }),
        h('td', {}, h('button', { class: 'ib', title: 'Geschoss löschen', 'aria-label': 'Geschoss ' + f.name + ' löschen', disabled: S.p.floors.length > 1 ? null : 'disabled', onclick: () => deleteFloor(f), text: '×' })));
      return tr;
    });
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['', 'Kürzel', 'Name', 'Niveau FFB (m)', 'Geschosshöhe (m)', 'Räume', ''].map(x => h('th', { text: x })))), h('tbody', {}, ...rows))));
    el.append(h('div', { class: 'row' }, btn('+ Geschoss', () => { const id = 'OG' + (S.p.floors.filter(f => f.id.startsWith('OG')).length + 1); commit('Geschoss', P => P.floors.push({ id, name: 'Obergeschoss', level: (P.floors.at(-1)?.level || 0) + 2.8, height: 2.5, underlay: { src: '', x: 0, y: 0, w: 20, h: 20, opacity: 0.5, visible: false } })); })));

    // Planvorlagen (Ebene „Planvorlage“ im Grundriss)
    el.append(h('h3', { text: 'Planvorlagen (Bild je Geschoss)' }),
      h('p', { class: 'muted', text: 'Pfad relativ zur HTML-Datei (z. B. plaene/EG.png) oder vollständige Adresse. „Bild laden …“ bettet das Bild ins Projekt ein (gut für die Offline-Datei, große Bilder füllen aber den Browserspeicher). Lage in Metern: x, y = linke obere Ecke, Breite/Höhe = Ausdehnung im Plan.' }));
    el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl stack' }, h('thead', {}, h('tr', {}, ...['Geschoss', 'Bildpfad', '', 'x', 'y', 'Breite', 'Höhe', 'Deckkraft', 'sichtbar'].map(x => h('th', { text: x })))),
      h('tbody', {}, ...S.p.floors.map(f => {
        const u = f.underlay; const emb = /^data:/.test(u.src || '');
        const file = h('input', { type: 'file', accept: 'image/*', hidden: 'hidden', onchange: e => loadImg(f, e.target.files[0]) });
        return h('tr', {},
          h('td', { text: f.id }),
          h('td', {}, emb ? h('span', { class: 'ro', text: `eingebettet (${Math.round(u.src.length * 0.75 / 1024)} KB)` }) : inp(u.src, v => commit('Bildpfad', () => { u.src = v.trim(); if (u.src) u.visible = true; }), { w: '16em', ph: 'z. B. plaene/EG.png', label: 'Bildpfad ' + f.id })),
          h('td', {}, file, btn('Bild laden …', () => file.click(), 'ghost'), emb ? btn('Pfad statt Bild', () => commit('Bildpfad', () => u.src = ''), 'ghost') : null),
          ...['x', 'y', 'w', 'h'].map(k => h('td', {}, numIn(u[k], v => commit('Vorlage', () => u[k] = v || 0), { w: '5em', d: 3 }))),
          h('td', {}, numIn((u.opacity ?? 0.5) * 100, v => commit('Deckkraft', () => u.opacity = Math.max(0, Math.min(100, v ?? 50)) / 100), { w: '4em', d: 0 }), ' %'),
          h('td', {}, h('input', { type: 'checkbox', 'aria-label': 'Vorlage sichtbar', checked: u.visible !== false ? 'checked' : null, onchange: e => commit('Vorlage', () => u.visible = e.target.checked) })));
      })))));

    // Bauteil-Typen verwalten
    el.append(h('h3', { text: 'Bauteil-Typen' }), h('p', { class: 'muted', text: 'Eigene Typen bearbeiten oder löschen. Beim Löschen eines verwendeten Typs wählst du einen Ersatz. Mitgelieferte Leitungs- und Symboltypen sind fest; „weitere …“ in den Auswahllisten legt neue an.' }));
    const tbl = (head, rows) => h('div', { class: 'scroll' }, h('table', { class: 'tbl compact' }, h('thead', {}, h('tr', {}, ...head.map(x => h('th', { text: x })))), h('tbody', {}, ...rows)));
    const acts = (edit, del) => h('td', { class: 'nowrap' }, btn('Bearbeiten', edit, 'ghost'), ' ', btn('Löschen', del, 'ghost danger'));
    el.append(h('h4', { text: 'Wandtypen' }), tbl(['', 'Bezeichnung', 'Dicke (m)', 'U (W/m²K)', 'Wände', ''], S.p.wallTypes.map(t => h('tr', {},
      h('td', {}, h('span', { class: 'lchip', style: { background: t.color } })), h('td', { text: t.name }), h('td', { class: 'r', text: num(t.t, 3) }), h('td', { class: 'r', text: num(t.u) }), h('td', { class: 'r', text: S.p.walls.filter(w => w.type === t.id).length }),
      acts(() => wallTypeDialog(t), () => deleteWallType(t))))),
      h('div', { class: 'row' }, btn('+ Wandtyp', () => wallTypeDialog(), 'ghost')));
    el.append(h('h4', { text: 'Eigene Leitungstypen' }), S.p.customLines.length ? tbl(['Ebene', 'Bezeichnung', 'Material', 'Verwendet', ''], S.p.customLines.map(t => h('tr', {},
      h('td', {}, lchip(t.layer), ' ', layer(t.layer).short), h('td', { text: t.name }), h('td', { text: t.material || '–' }), h('td', { class: 'r', text: S.p.lines.filter(l => l.type === t.id).length + (S.p.heats || []).filter(z => z.pipe === t.id).length }),
      acts(() => lineTypeDialog(t.layer, t), () => deleteLineType(t))))) : h('p', { class: 'muted', text: 'Keine eigenen Leitungstypen.' }));
    el.append(h('h4', { text: 'Eigene Symbole' }), S.p.customSymbols.length ? tbl(['Ebene', 'Bezeichnung', 'Kürzel', 'Gesetzt', ''], S.p.customSymbols.map(t => h('tr', {},
      h('td', {}, lchip(t.layer), ' ', layer(t.layer).short), h('td', { text: t.name }), h('td', { text: t.glyph }), h('td', { class: 'r', text: S.p.items.filter(i => i.type === t.id).length }),
      acts(() => symbolDialog(t.layer, t), () => deleteSymbol(t))))) : h('p', { class: 'muted', text: 'Keine eigenen Symbole.' }));
    el.append(h('h3', { text: 'Projekt' }), h('div', { class: 'grid2' }, ...[['name', 'Projektname', S.p], ['address', 'Adresse', S.p.meta], ['client', 'Bauherr', S.p.meta], ['architect', 'Planer', S.p.meta], ['planNo', 'Plan-Nr.', S.p.meta]].map(([k, l, o]) => h('label', { class: 'f' }, h('span', { text: l }), inp(o[k], v => commit(l, () => o[k] = v))))),
      h('p', { class: 'muted', text: S.p.meta.note || '' }));
  });
}
// Bild einlesen und einbetten; Seitenverhältnis wird aus dem Bild übernommen
function loadImg(f, file) {
  if (!file) return;
  if (file.size > 3e6) toast('Hinweis: Bild ist ' + Math.round(file.size / 1e6) + ' MB groß – der Browserspeicher reicht evtl. nicht. Besser verkleinern oder Pfad verwenden.');
  const rd = new FileReader();
  rd.onload = () => { const img = new Image(); img.onload = () => commit('Planvorlage laden', () => { const u = f.underlay; u.src = rd.result; u.visible = true; u.h = +(u.w * img.naturalHeight / img.naturalWidth).toFixed(3); }); img.src = rd.result; };
  rd.readAsDataURL(file);
}
