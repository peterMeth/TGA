// Eigene Bauteil-Typen („weitere …“): Leitungen/Kabel, Symbole, Wandtypen, sowie Beschriftungs-Dialog
import { uid, num } from './util.js';
import { S, commit, toast, wallType, roomGeoArea, floor } from './store.js';
import { dialog } from './dialog.js';
import { LAYERS, layer, lineType, MATERIALS, CABLE_LAYERS, symbol } from '../data/stammdaten.js';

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
