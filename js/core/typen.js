// Eigene Bauteil-Typen („weitere …“): Leitungen/Kabel, Symbole, Wandtypen, sowie Beschriftungs-Dialog
import { uid, num } from './util.js';
import { S, commit, toast, wallType, roomGeoArea, floor, find, select } from './store.js';
import { dialog } from './dialog.js';
import { LAYERS, layer, lineType, MATERIALS, CABLE_LAYERS, symbol, lineTypesFor as lineTypesForLayer, symbolsFor as allSymbolsForLayer } from '../data/stammdaten.js';

export const NEW = '__neu'; // Wert der Option „weitere …“ in Auswahllisten

// Leitungstyp anlegen oder bearbeiten. Gibt die Typ-ID zurück (oder null)
export async function lineTypeDialog(layerId, base = null) {
  const own = base && S.p.customLines.some(t => t.id === base.id);
  const cable = CABLE_LAYERS.includes(layerId);
  const r = await dialog(own ? 'Leitungstyp bearbeiten' : 'Neuer Leitungstyp – ' + layer(layerId).short, [
    { k: 'name', label: 'Bezeichnung', value: base ? (own ? base.name : base.name + ' (Kopie)') : '', ph: cable ? 'z. B. NYM-J 3×2,5' : 'z. B. Kupferrohr 18×1' },
    { k: 'material', label: 'Material', value: base?.material || '', list: MATERIALS },
    ...(cable ? [
      { k: 'cores', label: 'Adern', unit: 'Stk', type: 'num', value: base?.cores ?? 3 },
      { k: 'cs', label: 'Querschnitt je Ader', unit: 'mm²', type: 'num', value: base?.cs ?? 1.5 },
      { k: 'da', label: 'Außen-Ø', unit: 'mm', type: 'num', value: base?.da ?? null },
    ] : [
      { k: 'di', label: 'Ø innen', unit: 'mm', type: 'num', value: base?.di ?? null },
      { k: 'da', label: 'Ø außen', unit: 'mm', type: 'num', value: base?.da ?? null },
      { k: 'ins', label: 'Dämmstärke', unit: 'mm', type: 'num', value: base?.ins ?? 0 },
      { k: 'lambda', label: 'λ Dämmung', unit: 'W/mK', type: 'num', value: base?.lambda ?? 0.035 },
    ]),
  ], { note: 'Der Typ wird im Projekt gespeichert und steht danach in allen Auswahllisten dieser Ebene.' });
  if (!r) return null;
  if (!r.name.trim()) { toast('Bitte eine Bezeichnung eingeben'); return null; }
  if (own) { commit('Leitungstyp ändern', () => Object.assign(base, r)); return base.id; }
  const t = { id: uid('lt'), layer: layerId, ...r };
  commit('Leitungstyp anlegen', P => P.customLines.push(t)); return t.id;
}

export async function symbolDialog(layerId, base = null) {
  const own = base && S.p.customSymbols.some(t => t.id === base.id);
  const r = await dialog(own ? 'Symbol bearbeiten' : 'Neues Symbol', [
    { k: 'name', label: 'Bezeichnung', value: base ? (own ? base.name : base.name + ' (Kopie)') : '', ph: 'z. B. Wallbox' },
    { k: 'glyph', label: 'Kürzel im Symbol', value: base?.glyph || '', ph: 'max. 3 Zeichen' },
    { k: 'layer', label: 'Ebene', type: 'select', opts: LAYERS.map(l => [l.id, l.short]), value: base?.layer || layerId },
    { k: 'shape', label: 'Form', type: 'select', opts: [['circle', 'Kreis'], ['rect', 'Rechteck'], ['lamp', 'Leuchte'], ['window', 'Fenster'], ['door', 'Tür']], value: base?.shape || 'circle' },
    { k: 'w', label: 'Breite (Rechteck)', unit: 'm', type: 'num', value: base?.w ?? 0.6 },
    { k: 'd', label: 'Tiefe (Rechteck)', unit: 'm', type: 'num', value: base?.d ?? 0.4 },
    { k: 'source', label: 'Erzeuger / Einspeisung (Quelle im Netz)', type: 'check', value: !!base?.source },
    { k: 'params', label: 'Kennwerte (je Zeile: Name; Einheit; Vorgabe)', type: 'textarea', rows: 4, value: (base?.params || []).map(p => `${p.label}; ${p.unit}; ${p.def ?? ''}`).join('\n'), ph: 'Leistung; kW; 11\nAbsicherung; A; 16' },
  ]);
  if (!r) return null;
  if (!r.name.trim()) { toast('Bitte eine Bezeichnung eingeben'); return null; }
  const params = r.params.split('\n').map(l => l.split(';').map(x => x.trim())).filter(a => a[0]).map(([label, unit = '', def = '']) => ({ k: keyOf(label), label, unit, def: def === '' ? null : +def.replace(',', '.') }));
  const t = { name: r.name, glyph: (r.glyph || r.name.slice(0, 2)).slice(0, 3).toUpperCase(), layer: r.layer, shape: r.shape, w: r.w || 0.6, d: r.d || 0.4, source: r.source, params };
  if (own) { commit('Symbol ändern', () => Object.assign(base, t)); return base.id; }
  const s = { id: uid('sy'), ...t };
  commit('Symbol anlegen', P => P.customSymbols.push(s)); return s.id;
}
const keyOf = label => { const k = label.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '_').replace(/^_|_$/g, ''); return { leistung: 'power', nennleistung: 'power', durchfluss: 'flow', volumenstrom: 'flow' }[k] || k || 'p'; };

export async function wallTypeDialog(base = null) {
  const r = await dialog(base ? 'Wandtyp bearbeiten' : 'Neuer Wandtyp', [
    { k: 'name', label: 'Bezeichnung', value: base?.name || '', ph: 'z. B. Außenwand Poroton 36,5' },
    { k: 'color', label: 'Farbe', type: 'color', value: base?.color || '#777777' },
    { k: 't', label: 'Dicke', unit: 'm', type: 'num', value: base?.t ?? 0.24 },
    { k: 'u', label: 'U-Wert', unit: 'W/m²K', type: 'num', value: base?.u ?? 0.28 },
    { k: 'ext', label: 'Außenbauteil (für Heizlast)', type: 'check', value: base ? base.ext ?? base.u > 0 : true },
    { k: 'layers', label: 'Aufbau / Material', type: 'textarea', rows: 2, value: base?.layers || '' },
  ], { note: base ? 'Änderungen gelten für alle Wände dieses Typs.' : '' });
  if (!r) return null;
  if (!r.name.trim()) { toast('Bitte eine Bezeichnung eingeben'); return null; }
  if (base) { commit('Wandtyp ändern', () => Object.assign(base, r)); return base.id; }
  const t = { id: uid('wt'), ...r };
  commit('Wandtyp anlegen', P => P.wallTypes.push(t)); return t.id;
}

// ---------- Beschriftung ----------
export const LABEL_KEYS = [['nr', 'Nummer'], ['name', 'Bezeichnung'], ['area', 'Fläche'], ['level', 'Niveau'], ['height', 'Raumhöhe']];
export const LABEL_DEFAULT = { nr: true, name: true, area: true, level: true, height: false };
export const labelShow = r => r.labelShow || S.p.labelDefault || LABEL_DEFAULT;

export async function labelDialog(kind, ob) {
  if (kind === 'rooms') {
    const sh = labelShow(ob);
    const r = await dialog('Beschriftung – ' + (ob.nr ? ob.nr + ' ' : '') + ob.name, [
      { k: 'nr', label: 'Nummer', value: ob.nr },
      { k: 'name', label: 'Bezeichnung', value: ob.name },
      { k: 'area', label: 'Fläche (aus Geometrie)', type: 'info', value: num(roomGeoArea(ob)) + ' m²' },
      { k: 'level', label: 'Niveau rel. FFB', unit: 'm', type: 'num', value: ob.level || 0 },
      { k: 'height', label: 'Raumhöhe', unit: 'm', type: 'num', value: ob.height, ph: String(num(floor(ob.floor)?.height || 2.5)) },
      { type: 'head', label: 'Im Plan anzeigen' },
      ...LABEL_KEYS.map(([k, n]) => ({ k: 'show_' + k, label: n, type: 'check', value: sh[k] })),
      { k: 'all', label: 'Anzeige-Auswahl für alle Räume übernehmen', type: 'check', value: false },
    ]);
    if (!r) return;
    const show = Object.fromEntries(LABEL_KEYS.map(([k]) => [k, r['show_' + k]]));
    commit('Beschriftung', P => {
      ob.nr = r.nr; ob.name = r.name; ob.level = r.level || 0; ob.height = r.height;
      if (r.all) { P.labelDefault = show; for (const x of P.rooms) delete x.labelShow; }
      else ob.labelShow = show;
    });
    return;
  }
  const r = await dialog('Beschriftung', [
    { k: 'label', label: 'Text', value: ob.label || ob.name || '', ph: kind === 'items' ? symbol(ob.type).name : '' },
    { k: 'showLabel', label: 'Text im Plan anzeigen', type: 'check', value: ob.showLabel ?? !!ob.label },
    { k: 'all', label: 'Anzeige für alle Elemente dieser Art übernehmen', type: 'check', value: false },
  ]);
  if (!r) return;
  commit('Beschriftung', P => {
    if (kind === 'stairs') ob.name = r.label; else ob.label = r.label;
    ob.showLabel = r.showLabel;
    if (r.all) for (const x of P[kind]) if (kind !== 'items' || x.layer === ob.layer) x.showLabel = r.showLabel;
  });
}
export { wallType, lineType };

// ---------- Löschen (mit Ersatz für alle Elemente, die den Typ verwenden) ----------
export async function deleteWallType(t) {
  if (S.p.wallTypes.length < 2) { toast('Der letzte Wandtyp kann nicht gelöscht werden'); return false; }
  const n = S.p.walls.filter(w => w.type === t.id).length;
  const others = S.p.wallTypes.filter(x => x !== t);
  const r = await dialog('Wandtyp „' + t.name + '“ löschen', n ? [{ k: 'to', label: `${n} Wände bekommen den Typ`, type: 'select', opts: others.map(x => [x.id, x.name]), value: others[0].id }] : [], { ok: 'Löschen', note: n ? '' : 'Der Typ wird von keiner Wand verwendet.' });
  if (!r) return false;
  commit('Wandtyp löschen', P => { for (const w of P.walls) if (w.type === t.id) w.type = r.to; P.wallTypes = P.wallTypes.filter(x => x.id !== t.id); });
  return true;
}
export async function deleteLineType(t) {
  const users = S.p.lines.filter(l => l.type === t.id), heats = (S.p.heats || []).filter(z => z.pipe === t.id);
  const others = lineTypesForLayer(t.layer).filter(x => x.id !== t.id);
  const n = users.length + heats.length;
  if (n && !others.length) { toast('Wird noch verwendet und es gibt keinen anderen Leitungstyp dieser Ebene'); return false; }
  const r = await dialog('Leitungstyp „' + t.name + '“ löschen', n ? [{ k: 'to', label: `${n} Leitungen/Flächen bekommen den Typ`, type: 'select', opts: others.map(x => [x.id, x.name]), value: others[0].id }] : [], { ok: 'Löschen', note: n ? '' : 'Der Typ wird nicht verwendet.' });
  if (!r) return false;
  commit('Leitungstyp löschen', P => { for (const l of P.lines) if (l.type === t.id) l.type = r.to; for (const z of P.heats || []) if (z.pipe === t.id) z.pipe = r.to; P.customLines = P.customLines.filter(x => x.id !== t.id); for (const c of P.catalog) if (c.line === t.id) delete c.line; });
  return true;
}
export async function deleteSymbol(t) {
  const n = S.p.items.filter(i => i.type === t.id).length;
  const others = allSymbolsForLayer(t.layer).filter(x => x.id !== t.id);
  const r = await dialog('Symbol „' + t.name + '“ löschen', n ? [{ k: 'to', label: `${n} gesetzte Symbole`, type: 'select', opts: [['__del', 'mit löschen'], ...others.map(x => [x.id, 'ersetzen durch ' + x.name])], value: others[0]?.id || '__del' }] : [], { ok: 'Löschen', note: n ? '' : 'Das Symbol ist im Plan nicht gesetzt.' });
  if (!r) return false;
  commit('Symbol löschen', P => { if (r.to === '__del') P.items = P.items.filter(i => i.type !== t.id); else for (const i of P.items) if (i.type === t.id) i.type = r.to; P.customSymbols = P.customSymbols.filter(x => x.id !== t.id); for (const c of P.catalog) if (c.symbol === t.id) delete c.symbol; });
  return true;
}
const KINDS = ['rooms', 'walls', 'stairs', 'items', 'lines', 'heats'];
export async function deleteFloor(f) {
  if (S.p.floors.length < 2) { toast('Das letzte Geschoss kann nicht gelöscht werden'); return false; }
  const n = KINDS.reduce((s, k) => s + (S.p[k] || []).filter(o => o.floor === f.id).length, 0);
  const r = await dialog('Geschoss „' + f.name + '“ löschen', [], { ok: 'Löschen', note: n ? `Dabei werden auch ${n} Elemente dieses Geschosses gelöscht (Räume, Wände, Treppen, Symbole, Leitungen, Heizflächen). Rückgängig mit Strg+Z.` : 'Das Geschoss ist leer.' });
  if (!r) return false;
  commit('Geschoss löschen', P => {
    const gone = new Set(P.rooms.filter(x => x.floor === f.id).map(x => x.id));
    for (const k of KINDS) P[k] = (P[k] || []).filter(o => o.floor !== f.id);
    for (const t of P.tasks) t.rooms = (t.rooms || []).filter(id => !gone.has(id));
    for (const b of P.bom) b.rooms = (b.rooms || []).filter(id => !gone.has(id));
    for (const s of P.stairs) if (s.toFloor === f.id) s.toFloor = null;
    P.floors = P.floors.filter(x => x.id !== f.id);
  });
  if (S.sel && !find(S.sel.kind, S.sel.id)) select(null);
  return true;
}
