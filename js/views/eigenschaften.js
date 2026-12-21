// Eigenschaften der Auswahl im Grundriss (Raum, Symbol, Leitung, Treppe, Wand)
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, symbol, symbolsFor, lineTypesFor, lineType, CATEGORIES, CABLE_LAYERS } from '../data/stammdaten.js';
import { wallType, wallThick } from '../core/store.js';
import { fbhStats, FBH_PATTERNS, FBH_SPACINGS } from '../calc/fbh.js';
import { NEW, lineTypeDialog, symbolDialog, wallTypeDialog, labelDialog, deleteWallType } from '../core/typen.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';
import { newTask } from './aufgaben.js';

export function createProps(root) {
  return view(root, el => {
    const sel = S.sel; const ob = sel && find(sel.kind, sel.id);
    if (!ob) { el.append(h('p', { class: 'muted', text: 'Nichts ausgewählt. Im Grundriss ein Element anklicken.' })); return; }
    const F = (label, ctrl, note) => h('label', { class: 'f' }, h('span', { text: label }), ctrl, note ? h('small', { text: note }) : null);
    const set = (k, label) => v => commit(label || 'Ändern', () => { ob[k] = v; });
    const head = (t) => el.append(h('div', { class: 'phead' }, h('h3', { text: t }), btn('Im Plan zeigen', () => showInPlan(sel.kind, sel.id), 'ghost'), btn('Löschen', () => { commit('Löschen', P => { P[sel.kind] = P[sel.kind].filter(o => o.id !== sel.id); }); select(null); }, 'ghost danger')));
    const flSel = () => F('Geschoss', selIn(S.p.floors.map(f => [f.id, f.name]), ob.floor, set('floor', 'Geschoss')));
    // Auswahlliste mit „weitere …“
    const typeSel = (list, cur, onSet, make) => selIn([...list.map(t => [t.id, t.name]), [NEW, 'weitere …']], cur, async val => { if (val === NEW) { const id = await make(); if (id) onSet(id); else select(S.sel); } else onSet(val); });
    const zFields = () => [F('Z (m)', numIn(ob.z ?? 0, v => commit('Höhe Z', () => ob.z = v ?? 0))), F('Bezug Z', selIn([['boden', 'ab Boden (FFB)'], ['decke', 'unter Decke']], ob.zRef || 'boden', set('zRef', 'Bezug Z')))];
    const zAbs = () => { const f = floor(ob.floor); const hh = f?.height ?? 2.5; return (f?.level || 0) + ((ob.zRef === 'decke') ? hh - (ob.z || 0) : (ob.z || 0)); };
    if (sel.kind === 'rooms') {
      head('Raum');
      const pa = roomPartsArea(ob);
      el.append(h('div', { class: 'grid2' },
        F('Nummer', inp(ob.nr, set('nr', 'Raumnummer'))), F('Bezeichnung', inp(ob.name, set('name', 'Raumname'))),
        flSel(), F('Kategorie', selIn(Object.entries(CATEGORIES), ob.category, set('category', 'Kategorie'))),
        F('Wohneinheit', inp(ob.unit, set('unit', 'Wohneinheit'), { ph: 'z. B. WE 1' })), F('Faktor WoFlV', numIn(ob.factor ?? 1, v => commit('Faktor', () => ob.factor = v ?? 1)), 'nur ohne Teilflächen'),
        F('Niveau (m, rel. FFB)', numIn(ob.level || 0, v => commit('Niveau', () => ob.level = v || 0)), 'für Stufen / Absätze'), F('Raumhöhe (m)', numIn(ob.height, v => commit('Raumhöhe', () => ob.height = v), { ph: String(num(floor(ob.floor)?.height || 2.5)) })),
      ));
      el.append(h('div', { class: 'kv' },
        h('div', {}, h('span', { text: 'Fläche lt. Geometrie' }), h('b', { text: num(roomGeoArea(ob)) + ' m²' })),
        h('div', {}, h('span', { text: 'Teilflächen (Formel)' }), h('b', { text: pa == null ? '–' : isNaN(pa) ? 'Fehler' : num(pa, 3) + ' m²' })),
        h('div', {}, h('span', { text: 'Angerechnet' }), h('b', { text: num(roomCountArea(ob), 3) + ' m²' })),
        ob.planArea ? h('div', {}, h('span', { text: 'Fläche lt. Plan' }), h('b', { text: num(ob.planArea) + ' m²' })) : null));
      el.append(partsEditor(ob));
      el.append(F('Notiz', h('textarea', { rows: 2, onchange: e => commit('Notiz', () => ob.note = e.target.value) }, ob.note || '')));
      el.append(h('div', { class: 'row' }, btn('Raumblatt öffnen', () => openRoom(ob.id)), btn('Beschriftung …', () => labelDialog('rooms', ob), 'ghost'), btn('Aufgabe für diesen Raum', () => { const t = newTask({ rooms: [ob.id], name: 'Arbeiten ' + ob.name }); openPanel('tasks'); toast('Aufgabe angelegt: ' + t.name); })));
    } else if (sel.kind === 'items') {
      const sy = symbol(ob.type); head(sy.name);
      el.append(h('div', { class: 'grid2' },
        F('Ebene', h('span', { class: 'ro' }, lchip(ob.layer), layer(ob.layer).short)),
        F('Symbol', typeSel(symbolsFor(ob.layer), ob.type, v => commit('Symboltyp', () => ob.type = v), () => symbolDialog(ob.layer))),
        F('Artikel (Katalog)', selIn([['', '– automatisch –'], ...S.p.catalog.filter(c => c.layer === ob.layer).map(c => [c.id, c.name])], ob.catalogId || '', v => commit('Artikel', () => ob.catalogId = v || null))),
        F('Beschriftung', inp(ob.label, v => commit('Beschriftung', () => { ob.label = v; ob.showLabel ??= !!v; }))),
        F('X (m)', numIn(ob.x, v => commit('Position', () => ob.x = v || 0), { d: 3 })), F('Y (m)', numIn(ob.y, v => commit('Position', () => ob.y = v || 0), { d: 3 })),
        F('Drehung (°)', numIn(ob.rot || 0, v => commit('Drehung', () => ob.rot = v || 0), { d: 0 })), flSel(),
        ...zFields(), F('Z absolut (m, rel. ±0 EG)', h('span', { class: 'ro', text: num(zAbs()) })),
        F('Raum', h('span', { class: 'ro', text: roomName(ob.room) }))));
      el.append(paramsBox(ob, sy));
      el.append(h('div', { class: 'row' }, btn(S.p.customSymbols.includes(sy) ? 'Symboltyp bearbeiten …' : 'Als eigenen Typ kopieren …', async () => { const id = await symbolDialog(ob.layer, sy); if (id && id !== ob.type) commit('Symboltyp', () => ob.type = id); }, 'ghost'), btn('Beschriftung …', () => labelDialog('items', ob), 'ghost')));
    } else if (sel.kind === 'lines') {
      head('Leitung');
      el.append(h('div', { class: 'grid2' },
        F('Ebene', h('span', { class: 'ro' }, lchip(ob.layer), layer(ob.layer).short)),
        F('Typ', typeSel(lineTypesFor(ob.layer), ob.type, v => commit('Leitungstyp', () => ob.type = v), () => lineTypeDialog(ob.layer))),
        F('Artikel (Katalog)', selIn([['', '– automatisch –'], ...S.p.catalog.filter(c => c.layer === ob.layer).map(c => [c.id, c.name])], ob.catalogId || '', v => commit('Artikel', () => ob.catalogId = v || null))),
        F('Zuschlag Verschnitt', numIn((ob.reserve ?? 0.1) * 100, v => commit('Zuschlag', () => ob.reserve = (v || 0) / 100), { d: 0 }), '%'),
        F('Länge (Plan)', h('span', { class: 'ro', text: num(lenOf(ob.pts)) + ' m' })), flSel(), ...zFields(),
        F('Beschriftung', inp(ob.label, v => commit('Beschriftung', () => { ob.label = v; ob.showLabel ??= !!v; })))));
      const lt = lineType(ob.layer, ob.type);
      if (lt) {
        const cable = CABLE_LAYERS.includes(ob.layer);
        el.append(h('div', { class: 'kv' }, h('div', {}, h('span', { text: 'Material' }), h('b', { text: lt.material || '–' })),
          ...(cable ? [['Adern', lt.cores, ''], ['Querschnitt', lt.cs, ' mm²'], ['Außen-Ø', lt.da, ' mm']] : [['Ø innen', lt.di, ' mm'], ['Ø außen', lt.da, ' mm'], ['Dämmung', lt.ins, ' mm']])
            .map(([l, v, u]) => h('div', {}, h('span', { text: l }), h('b', { text: v == null ? '–' : num(v, v % 1 ? 1 : 0) + u })))));
        el.append(h('div', { class: 'row' }, btn(S.p.customLines.includes(lt) ? 'Leitungstyp bearbeiten …' : 'Als eigenen Typ kopieren …', async () => { const id = await lineTypeDialog(ob.layer, lt); if (id && id !== ob.type) commit('Leitungstyp', () => ob.type = id); }, 'ghost')));
      }
    } else if (sel.kind === 'stairs') {
      head('Treppe / Stufen');
      const n = ob.steps || 1, stg = Math.abs(ob.rise || 0) / n, auftritt = (ob.dir === 'e' || ob.dir === 'w' ? ob.w : ob.l) / Math.max(1, n - 1);
      el.append(h('div', { class: 'grid2' },
        F('Bezeichnung', inp(ob.name, set('name', 'Bezeichnung'))), flSel(),
        F('Anzahl Steigungen', numIn(ob.steps, v => commit('Steigungen', () => ob.steps = Math.max(1, Math.round(v || 1))), { d: 0 })),
        F('Höhenunterschied (m)', numIn(ob.rise, v => commit('Höhe', () => ob.rise = v || 0)), 'positiv = hinauf'),
        F('Laufrichtung', selIn([['n', 'nach oben ↑'], ['s', 'nach unten ↓'], ['e', 'nach rechts →'], ['w', 'nach links ←']], ob.dir, set('dir', 'Laufrichtung'))),
        F('Führt zu Geschoss', selIn([['', '– (Stufen im Geschoss)'], ...S.p.floors.map(f => [f.id, f.name])], ob.toFloor || '', v => commit('Ziel', () => ob.toFloor = v || null))),
        F('Breite (m)', numIn(ob.w, v => commit('Maß', () => ob.w = v || 0.8))), F('Länge (m)', numIn(ob.l, v => commit('Maß', () => ob.l = v || 0.8))),
        F('X (m)', numIn(ob.x, v => commit('Position', () => ob.x = v || 0), { d: 3 })), F('Y (m)', numIn(ob.y, v => commit('Position', () => ob.y = v || 0), { d: 3 }))));
      const ok = stg > 0 && 2 * stg + auftritt >= 0.59 && 2 * stg + auftritt <= 0.65;
      el.append(h('div', { class: 'kv' }, h('div', {}, h('span', { text: 'Steigung' }), h('b', { text: num(stg * 100, 1) + ' cm' })), h('div', {}, h('span', { text: 'Auftritt (ca.)' }), h('b', { text: num(auftritt * 100, 1) + ' cm' })),
        h('div', {}, h('span', { text: 'Schrittmaß 2s+a' }), h('b', { class: ok ? 'ok' : 'warn', text: num((2 * stg + auftritt) * 100, 1) + ' cm' + (ok ? ' ✓' : ' (Ziel 59–65)') }))));
    } else if (sel.kind === 'heats') {
      head('Fußbodenheizung');
      const mans = S.p.items.filter(i => i.floor === ob.floor && i.type === 'fbh');
      const man = find('items', ob.manifold), H = S.p.heat;
      const st = fbhStats(ob, { vl: H.vl, rl: H.rl, ti: H.tiWohn, manifold: man });
      el.append(h('div', { class: 'grid2' },
        F('Verlegemuster', selIn(Object.entries(FBH_PATTERNS), ob.pattern || 'meander', set('pattern', 'Verlegemuster'))),
        F('Verlegeabstand VA', selIn(FBH_SPACINGS.map(x => [x, num(x * 100, 0) + ' cm']), ob.spacing || 0.15, v => commit('Verlegeabstand', () => ob.spacing = +v))),
        F('Randabstand (m)', numIn(ob.edge ?? 0.1, v => commit('Randabstand', () => ob.edge = v ?? 0.1))),
        F('Ausrichtung', selIn([['auto', 'automatisch (lange Seite)'], ['h', 'waagerecht'], ['v', 'senkrecht']], ob.dir || 'auto', set('dir', 'Ausrichtung'))),
        F('Rohrtyp', typeSel(lineTypesFor('heizung'), ob.pipe || 'fbhrohr', v => commit('Rohrtyp', () => ob.pipe = v), () => lineTypeDialog('heizung'))),
        F('Verteiler (Anschluss)', selIn([['', '– keiner –'], ...mans.map(i => [i.id, (i.label || symbol(i.type).name) + ` (x ${num(i.x, 1)}, y ${num(i.y, 1)})`])], ob.manifold || '', v => commit('Verteiler', () => ob.manifold = v || null)), mans.length ? 'Anbindeleitung VL + RL wird mitgerechnet' : 'Kein FBH-Verteiler im Geschoss – Symbol auf Ebene Heizung setzen'),
        F('Anschlusspunkt', h('span', { class: 'ro', text: ob.conn ? `x ${num(ob.conn[0])} · y ${num(ob.conn[1])}` : '–' }), 'Rechtsklick auf die Fläche → „Anschluss hierher setzen“'), flSel()));
      el.append(h('div', { class: 'kv' },
        ...[['Fläche', num(st.A) + ' m²'], ['Netto (ohne Randzone)', num(st.net) + ' m²'], ['Rohrlänge ≈ A/VA + Anbindung', num(st.pipe, 0) + ' m' + (st.anb ? ` (davon ${num(st.anb, 1)} m Anbindung)` : '')], ['Heizkreise (≤ 100 m)', String(st.circuits)],
          ['Heizmittelübertemperatur', num(st.dT, 1) + ' K (VL ' + H.vl + ' / RL ' + H.rl + ' °C)'], ['Wärmestromdichte', num(st.q, 0) + ' W/m²' + (st.limited ? ' (begrenzt)' : '')], ['Leistung', num(st.P, 0) + ' W']].map(([k, v]) => h('div', {}, h('span', { text: k }), h('b', { text: v })))));
      if (st.circuits > 1) el.append(h('p', { class: 'warn', text: `Rohrlänge über 100 m: auf ${st.circuits} Heizkreise aufteilen (Fläche teilen).` }));
    } else if (sel.kind === 'walls') {
      head('Wand');
      const T = wallType(ob.type);
      el.append(h('div', { class: 'grid2' },
        F('Wandtyp', typeSel(S.p.wallTypes, ob.type, v => commit('Wandtyp', () => ob.type = v), () => wallTypeDialog())),
        ob.pts ? F('Dicke (m)', numIn(ob.t, v => commit('Wanddicke', () => { if (v == null) delete ob.t; else ob.t = v; }), { d: 3, ph: num(T.t, 3) + ' (Typ)' }), 'leer = Dicke des Typs') : F('Form', h('span', { class: 'ro', text: 'Umriss aus Planvorlage' })),
        flSel(), ob.pts ? F('Länge', h('span', { class: 'ro', text: num(lenOf(ob.pts)) + ' m' })) : null,
        F('Wandhöhe (m)', numIn(ob.h, v => commit('Wandhöhe', () => ob.h = v), { ph: num(floor(ob.floor)?.height ?? 2.5) })), F('Außenwand (Heizlast)', selIn([['', 'wie Typ'], ['1', 'ja'], ['0', 'nein']], ob.ext == null ? '' : ob.ext ? '1' : '0', v => commit('Außenwand', () => { if (v === '') delete ob.ext; else ob.ext = v === '1'; })))));
      // Typ-Eigenschaften: wirken auf alle Wände dieses Typs
      const n = S.p.walls.filter(w => w.type === ob.type).length;
      el.append(h('div', { class: 'sub' }, h('b', { text: 'Wandtyp „' + T.name + '“' }), h('small', { class: 'muted', text: ` · ${n} Wände` })));
      el.append(h('div', { class: 'grid2' },
        F('Farbe', h('input', { type: 'color', value: T.color, onchange: e => commit('Wandfarbe', () => T.color = e.target.value) }), 'gilt für alle Wände dieses Typs'),
        F('U-Wert (W/m²K)', numIn(T.u, v => commit('U-Wert', () => T.u = v ?? 0), { d: 2 })),
        F('Dicke Typ (m)', numIn(T.t, v => commit('Dicke Typ', () => T.t = v || 0.1), { d: 3 })), F('Bezeichnung', inp(T.name, v => commit('Wandtyp', () => T.name = v)))));
      el.append(h('div', { class: 'row' },
        btn('Typ allen Wänden im Geschoss zuweisen', () => { if (confirm(`Allen Wänden im ${floor(ob.floor)?.name || ob.floor} den Typ „${T.name}“ zuweisen?`)) commit('Typ zuweisen', P => { for (const w of P.walls) if (w.floor === ob.floor) w.type = T.id; }); }, 'ghost'),
        btn('… allen Wänden', () => { if (confirm(`Allen ${S.p.walls.length} Wänden den Typ „${T.name}“ zuweisen?`)) commit('Typ zuweisen', P => { for (const w of P.walls) w.type = T.id; }); }, 'ghost'),
        btn('Wandtyp bearbeiten …', () => wallTypeDialog(T), 'ghost'), btn('Wandtyp löschen …', () => deleteWallType(T), 'ghost danger')));
    }
  });
}
// Kennwerte eines Symbols (Leistung, Durchfluss, U-Wert …)
function paramsBox(ob, sy) {
  const ps = sy.params || []; if (!ps.length) return h('div');
  const F = (label, ctrl) => h('label', { class: 'f' }, h('span', { text: label }), ctrl);
  return h('div', {}, h('div', { class: 'sub' }, h('b', { text: 'Kennwerte' })), h('div', { class: 'grid2' },
    ...ps.map(p => F(p.label + (p.unit ? ` (${p.unit})` : ''), numIn(ob.params?.[p.k] ?? p.def, v => commit(p.label, () => { (ob.params ||= {})[p.k] = v; }), { d: p.unit === 'W' || p.unit === 'Stk' || p.unit === 'l' ? 0 : 2 })))));
}
const lenOf = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
function partsEditor(r) {
  const t = h('table', { class: 'tbl compact' }, h('thead', {}, h('tr', {}, h('th', { text: 'Teilfläche' }), h('th', { text: 'Abmessungen / Formel' }), h('th', { class: 'r', text: 'm²' }), h('th', {}))));
  const tb = h('tbody'); t.append(tb);
  (r.parts || []).forEach((p, i) => {
    const v = safeExpr(p.expr);
    tb.append(h('tr', {}, h('td', {}, inp(p.label, x => commit('Teilfläche', () => p.label = x), { w: '7em' })), h('td', {}, inp(p.expr, x => commit('Teilfläche', () => p.expr = x), { ph: 'z. B. 4,98*4,00 oder 0,25*(3*2)' })),
      h('td', { class: 'r' + (isNaN(v) ? ' warn' : ''), text: isNaN(v) ? 'Fehler' : num(v, 3) }), h('td', {}, h('button', { class: 'ib', 'aria-label': 'Teilfläche löschen', onclick: () => commit('Teilfläche löschen', () => r.parts.splice(i, 1)), text: '×' }))));
  });
  return h('div', { class: 'parts' }, h('div', { class: 'sub' }, h('b', { text: 'Teilflächen nach WoFlV' }), btn('+ Teilfläche', () => commit('Teilfläche', () => (r.parts ||= []).push({ label: 'Teil ' + ((r.parts?.length || 0) + 1), expr: '' })), 'ghost'),
    btn('aus Geometrie', () => commit('Teilfläche', () => (r.parts ||= []).push({ label: 'Geometrie', expr: (r.factor && r.factor !== 1 ? r.factor + '*' : '') + roomGeoArea(r).toFixed(3) })), 'ghost')), t);
}
