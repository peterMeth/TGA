// Stammdaten: Gewerke-Ebenen, Symbole, Leitungstypen, Kategorien und Status

export const LAYERS = [
  { id: 'arch', name: 'Grundriss / Rohbau', short: 'Grundriss', color: '#1a1a1a' },
  { id: 'strom', name: 'Strom / Elektro', short: 'Strom', color: '#d18b00' },
  { id: 'daten', name: 'Daten / Netzwerk', short: 'Daten', color: '#7b3fbf' },
  { id: 'wasser', name: 'Trinkwasser', short: 'Wasser', color: '#1565c0' },
  { id: 'abwasser', name: 'Abwasser', short: 'Abwasser', color: '#6d4c41' },
  { id: 'heizung', name: 'Heizung', short: 'Heizung', color: '#e4002b' },
  { id: 'lueftung', name: 'Lüftung', short: 'Lüftung', color: '#00897b' },
  { id: 'ausbau', name: 'Ausbau (Boden, Wand, Decke)', short: 'Ausbau', color: '#5f6b7a' },
];
export const layer = id => LAYERS.find(l => l.id === id) || LAYERS[0];

// Symboltypen pro Gewerk. glyph: kurzes Kürzel im Kreis, shape: 'circle' | 'rect' (Breite w, Tiefe d in m)
const P_W = def => ({ k: 'power', label: 'Leistung', unit: 'W', def });
const P_Q = def => ({ k: 'flow', label: 'Berechnungsdurchfluss', unit: 'l/s', def });
const P_V = def => ({ k: 'flow', label: 'Volumenstrom', unit: 'm³/h', def });
const P_OPEN = (b, hh, u) => [{ k: 'b', label: 'Breite', unit: 'm', def: b }, { k: 'h', label: 'Höhe', unit: 'm', def: hh }, { k: 'u', label: 'U-Wert', unit: 'W/m²K', def: u }];
// params: zusätzliche Kennwerte (Leistung, Durchfluss …) – Werte liegen im Symbol unter it.params[k]
export const SYMBOLS = [
  { id: 'fenster', layer: 'arch', name: 'Fenster', glyph: 'F', shape: 'window', params: P_OPEN(1.01, 1.26, 1.1) },
  { id: 'tuer', layer: 'arch', name: 'Innentür', glyph: 'T', shape: 'door', params: P_OPEN(0.885, 2.01, 2.0) },
  { id: 'haustuer', layer: 'arch', name: 'Außentür', glyph: 'AT', shape: 'door', params: P_OPEN(1.01, 2.135, 1.3) },
  { id: 'steckdose', layer: 'strom', name: 'Steckdose', glyph: 'SD', params: [P_W(200)] },
  { id: 'steckdose2', layer: 'strom', name: 'Doppelsteckdose', glyph: 'SD2', params: [P_W(400)] },
  { id: 'schalter', layer: 'strom', name: 'Schalter', glyph: 'S' },
  { id: 'wechsel', layer: 'strom', name: 'Wechselschalter', glyph: 'WS' },
  { id: 'leuchte', layer: 'strom', name: 'Deckenleuchte', glyph: '✕', shape: 'lamp', params: [P_W(20)] },
  { id: 'wandleuchte', layer: 'strom', name: 'Wandleuchte', glyph: 'WL', params: [P_W(10)] },
  { id: 'herd', layer: 'strom', name: 'Herdanschluss 400 V', glyph: 'H', params: [P_W(11000)] },
  { id: 'uv', layer: 'strom', name: 'Unterverteilung', glyph: 'UV', shape: 'rect', w: 0.6, d: 0.2, source: true, params: [{ k: 'fuse', label: 'Absicherung', unit: 'A', def: 35 }, { k: 'circuits', label: 'Stromkreise', unit: 'Stk', def: 12 }] },
  { id: 'rauchmelder', layer: 'strom', name: 'Rauchwarnmelder', glyph: 'RM' },
  { id: 'netzschrank', layer: 'daten', name: 'Netzwerkverteiler / Router', glyph: 'NV', shape: 'rect', w: 0.5, d: 0.3, source: true },
  { id: 'lan', layer: 'daten', name: 'Netzwerkdose', glyph: 'LAN' },
  { id: 'tv', layer: 'daten', name: 'TV/SAT-Dose', glyph: 'TV' },
  { id: 'wlan', layer: 'daten', name: 'WLAN-Accesspoint', glyph: 'AP' },
  { id: 'kw', layer: 'wasser', name: 'Zapfstelle Kaltwasser', glyph: 'KW', params: [P_Q(0.15)] },
  { id: 'ww', layer: 'wasser', name: 'Zapfstelle Warmwasser', glyph: 'WW', params: [P_Q(0.15)] },
  { id: 'waschtisch', layer: 'wasser', name: 'Waschtisch', glyph: 'WT', shape: 'rect', w: 0.6, d: 0.45, params: [P_Q(0.07)] },
  { id: 'wc', layer: 'wasser', name: 'WC', glyph: 'WC', shape: 'rect', w: 0.38, d: 0.55, params: [P_Q(0.13)] },
  { id: 'dusche', layer: 'wasser', name: 'Dusche', glyph: 'DU', shape: 'rect', w: 0.9, d: 0.9, params: [P_Q(0.15)] },
  { id: 'wanne', layer: 'wasser', name: 'Badewanne', glyph: 'BW', shape: 'rect', w: 1.7, d: 0.75, params: [P_Q(0.15)] },
  { id: 'spuele', layer: 'wasser', name: 'Spüle', glyph: 'SP', shape: 'rect', w: 0.8, d: 0.5, params: [P_Q(0.07)] },
  { id: 'wm', layer: 'wasser', name: 'Waschmaschinenanschluss', glyph: 'WM', params: [P_Q(0.15)] },
  { id: 'hausanschluss', layer: 'wasser', name: 'Hausanschluss / Wasserzähler', glyph: 'HA', source: true, params: [{ k: 'p', label: 'Versorgungsdruck', unit: 'bar', def: 4 }, { k: 'dn', label: 'Anschluss', unit: 'DN', def: 25 }] },
  { id: 'fallrohr', layer: 'abwasser', name: 'Fallrohr / Grundleitung', glyph: 'FR', source: true },
  { id: 'bodenablauf', layer: 'abwasser', name: 'Bodenablauf', glyph: 'BA', params: [{ k: 'du', label: 'Anschlusswert DU', unit: 'l/s', def: 0.8 }] },
  { id: 'heizkoerper', layer: 'heizung', name: 'Heizkörper', glyph: 'HK', shape: 'rect', w: 1.0, d: 0.12, params: [{ k: 'power', label: 'Normleistung', unit: 'W', def: 1200 }, { k: 'type', label: 'Typ (10/11/21/22/33)', unit: '', def: 22 }] },
  { id: 'fbh', layer: 'heizung', name: 'FBH-Verteiler', glyph: 'FBH', shape: 'rect', w: 0.7, d: 0.15, params: [{ k: 'circuits', label: 'Heizkreise', unit: 'Stk', def: 6 }] },
  { id: 'erzeuger', layer: 'heizung', name: 'Wärmeerzeuger', glyph: 'WE', shape: 'rect', w: 0.8, d: 0.8, source: true, params: [{ k: 'power', label: 'Nennleistung', unit: 'kW', def: 12 }, { k: 'vl', label: 'Vorlauf', unit: '°C', def: 45 }, { k: 'rl', label: 'Rücklauf', unit: '°C', def: 35 }, { k: 'eff', label: 'Wirkungsgrad / COP', unit: '', def: 3.5 }] },
  { id: 'pumpe', layer: 'heizung', name: 'Umwälzpumpe', glyph: 'P', params: [{ k: 'head', label: 'Förderhöhe', unit: 'm', def: 6 }, { k: 'flow', label: 'Volumenstrom', unit: 'm³/h', def: 1.5 }, { k: 'power', label: 'el. Leistung', unit: 'W', def: 45 }] },
  { id: 'mischer', layer: 'heizung', name: 'Mischer / Ventil', glyph: 'M' },
  { id: 'speicher', layer: 'heizung', name: 'Pufferspeicher', glyph: 'PS', shape: 'rect', w: 0.8, d: 0.8, params: [{ k: 'vol', label: 'Volumen', unit: 'l', def: 300 }] },
  { id: 'rtr', layer: 'heizung', name: 'Raumthermostat', glyph: 'RT' },
  { id: 'ofen', layer: 'heizung', name: 'Ofen / Kamin', glyph: 'OF', shape: 'rect', w: 0.6, d: 0.6, params: [{ k: 'power', label: 'Nennleistung', unit: 'kW', def: 6 }] },
  { id: 'zuluft', layer: 'lueftung', name: 'Zuluftventil', glyph: 'ZU', params: [P_V(30)] },
  { id: 'abluft', layer: 'lueftung', name: 'Abluftventil', glyph: 'AB', params: [P_V(40)] },
  { id: 'lueftungsgeraet', layer: 'lueftung', name: 'Lüftungsgerät', glyph: 'LG', shape: 'rect', w: 0.7, d: 0.5, source: true, params: [P_V(250), { k: 'eff', label: 'Wärmerückgewinnung', unit: '%', def: 85 }] },
];
// Eigene Typen liegen im Projekt (customSymbols, customLines, wallTypes); store.js bindet das Projekt hier an
let proj = () => null;
export const bindProject = fn => { proj = fn; };
export const allSymbols = () => [...SYMBOLS, ...(proj()?.customSymbols || [])];
export const symbolsFor = layerId => allSymbols().filter(s => s.layer === layerId);
export const symbol = id => allSymbols().find(s => s.id === id) || { id, layer: 'arch', name: id, glyph: '?' };
// Leitungstypen: Rohre mit Material, Ø innen/außen und Dämmung (mm); Kabel mit Adern und Querschnitt (mm²)
export const LINE_TYPES = {
  strom: [{ id: 'nym3', name: 'NYM-J 3×1,5', material: 'Kupfer', cores: 3, cs: 1.5, da: 9 }, { id: 'nym32', name: 'NYM-J 3×2,5', material: 'Kupfer', cores: 3, cs: 2.5, da: 10 }, { id: 'nym5', name: 'NYM-J 5×2,5', material: 'Kupfer', cores: 5, cs: 2.5, da: 12 }],
  daten: [{ id: 'cat7', name: 'Cat.7 Verlegekabel', material: 'Kupfer', cores: 8, cs: 0.25, da: 8 }],
  wasser: [{ id: 'mv16', name: 'Mehrschichtverbundrohr 16 mm', material: 'Mehrschichtverbund (PE-RT/Al/PE-RT)', di: 12, da: 16, ins: 9 }, { id: 'mv20', name: 'Mehrschichtverbundrohr 20 mm', material: 'Mehrschichtverbund (PE-RT/Al/PE-RT)', di: 16, da: 20, ins: 9 }, { id: 'mv26', name: 'Mehrschichtverbundrohr 26 mm', material: 'Mehrschichtverbund (PE-RT/Al/PE-RT)', di: 20, da: 26, ins: 13 }],
  abwasser: [{ id: 'ht50', name: 'HT-Rohr DN 50', material: 'PP (HT)', di: 46.4, da: 50, ins: 0 }, { id: 'ht110', name: 'HT-Rohr DN 110', material: 'PP (HT)', di: 103.6, da: 110, ins: 0 }],
  heizung: [{ id: 'hz16', name: 'Heizungsrohr 16 mm (VL/RL)', material: 'Mehrschichtverbund', di: 12, da: 16, ins: 13 }, { id: 'hz20', name: 'Heizungsrohr 20 mm (VL/RL)', material: 'Mehrschichtverbund', di: 16, da: 20, ins: 13 }, { id: 'hz26', name: 'Heizungsrohr 26 mm (VL/RL)', material: 'Mehrschichtverbund', di: 20, da: 26, ins: 20 }, { id: 'cu22', name: 'Kupferrohr 22×1', material: 'Kupfer', di: 20, da: 22, ins: 20 }, { id: 'fbhrohr', name: 'FBH-Rohr 16×2', material: 'PE-Xa', di: 12, da: 16, ins: 0 }],
  lueftung: [{ id: 'kanal', name: 'Lüftungskanal DN 75', material: 'PE (flexibel)', di: 63, da: 75, ins: 0 }],
  arch: [], ausbau: [],
};
export const CABLE_LAYERS = ['strom', 'daten'];
export const lineTypesFor = layerId => [...(LINE_TYPES[layerId] || []), ...(proj()?.customLines || []).filter(t => t.layer === layerId)];
export const lineType = (layerId, id) => lineTypesFor(layerId).find(t => t.id === id) || Object.values(LINE_TYPES).flat().find(t => t.id === id) || (proj()?.customLines || []).find(t => t.id === id);
export const MATERIALS = ['Kupfer', 'Mehrschichtverbund', 'PE-Xa', 'PE-RT', 'Stahl (verzinkt)', 'Edelstahl', 'PP (HT)', 'PVC-U', 'PE (flexibel)', 'Aluminium', 'Kupfer (Kabel)', 'Lichtwellenleiter'];

// Wandtypen (Farbe, Dicke, U-Wert) – Vorgabe, wird beim ersten Laden ins Projekt kopiert und ist dort editierbar
export const WALL_TYPES = [
  { id: 'wt_bestand', name: 'Bestand', color: '#4a4a4a', t: 0.30, u: 1.4, layers: 'Mauerwerk Bestand' },
  { id: 'wt_neubau', name: 'Neubau Mauerwerk', color: '#e4002b', t: 0.175, u: 0.24, layers: 'KS 17,5 + WDVS' },
  { id: 'wt_holz', name: 'Neubau Holz', color: '#d9a860', t: 0.20, u: 0.20, layers: 'Holzständer + Dämmung' },
  { id: 'wt_beton', name: 'Neubau Beton', color: '#2f9e44', t: 0.24, u: 0.30, layers: 'Stahlbeton + Perimeterdämmung' },
  { id: 'wt_abbruch', name: 'Abbruch', color: '#ffe066', t: 0.115, u: 0, layers: '' },
  { id: 'wt_innen', name: 'Innenwand leicht', color: '#8a8a8a', t: 0.10, u: 0, layers: 'Trockenbau' },
];

export const CATEGORIES = { wohn: 'Wohnfläche', zubehoer: 'Zubehörfläche', nutz: 'Nutz-/Nebenfläche (nicht angerechnet)' };
export const STATUS = { offen: 'Offen', geplant: 'Geplant', laeuft: 'In Arbeit', fertig: 'Fertig' };
export const BOM_STATUS = { geplant: 'Geplant', angefragt: 'Angefragt', bestellt: 'Bestellt', geliefert: 'Geliefert', verbaut: 'Verbaut' };

