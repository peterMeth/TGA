// Beispielprojekt: Katalog, Ressourcen, Aufgaben und Installationen; Geometrie aus data/geometrie.json
import { uid, labelPoint, bbox } from '../core/util.js';
import { SYMBOLS } from './stammdaten.js';

// Beispielpreise (Richtwerte, brutto), zum Anpassen
export function catalog() {
  const c = (id, name, layer, unit, price, link = {}) => ({ id, name, layer, unit, price, supplier: '', ...link });
  return [
    c('k_sd', 'Schuko-Steckdose UP inkl. Rahmen', 'strom', 'Stk', 14.9, { symbol: 'steckdose' }),
    c('k_sd2', 'Doppelsteckdose UP inkl. Rahmen', 'strom', 'Stk', 24.5, { symbol: 'steckdose2' }),
    c('k_s', 'Aus-/Wechselschalter UP', 'strom', 'Stk', 12.9, { symbol: 'schalter' }),
    c('k_ws', 'Wechselschalter UP', 'strom', 'Stk', 13.9, { symbol: 'wechsel' }),
    c('k_l', 'Deckenauslass mit Leuchte', 'strom', 'Stk', 45, { symbol: 'leuchte' }),
    c('k_wl', 'Wandleuchte außen/innen', 'strom', 'Stk', 39, { symbol: 'wandleuchte' }),
    c('k_herd', 'Herdanschlussdose', 'strom', 'Stk', 9.5, { symbol: 'herd' }),
    c('k_uv', 'Unterverteilung 3-reihig bestückt', 'strom', 'Stk', 420, { symbol: 'uv' }),
    c('k_rm', 'Rauchwarnmelder 10 J.', 'strom', 'Stk', 24, { symbol: 'rauchmelder' }),
    c('k_nym3', 'NYM-J 3×1,5 mm²', 'strom', 'm', 1.15, { line: 'nym3' }),
    c('k_nym5', 'NYM-J 5×2,5 mm²', 'strom', 'm', 2.9, { line: 'nym5' }),
    c('k_lan', 'Netzwerkdose Cat.6A 2-fach', 'daten', 'Stk', 29, { symbol: 'lan' }),
    c('k_tv', 'Antennendose', 'daten', 'Stk', 18, { symbol: 'tv' }),
    c('k_ap', 'WLAN-Accesspoint PoE', 'daten', 'Stk', 119, { symbol: 'wlan' }),
    c('k_cat7', 'Cat.7 Verlegekabel', 'daten', 'm', 0.95, { line: 'cat7' }),
    c('k_kw', 'Eckventil / Zapfstelle KW', 'wasser', 'Stk', 18, { symbol: 'kw' }),
    c('k_ww', 'Eckventil / Zapfstelle WW', 'wasser', 'Stk', 18, { symbol: 'ww' }),
    c('k_wt', 'Waschtisch 60 cm inkl. Armatur', 'wasser', 'Stk', 260, { symbol: 'waschtisch' }),
    c('k_wc', 'Wand-WC inkl. Vorwandelement', 'wasser', 'Stk', 480, { symbol: 'wc' }),
    c('k_du', 'Dusche bodengleich inkl. Armatur', 'wasser', 'Stk', 950, { symbol: 'dusche' }),
    c('k_bw', 'Badewanne 170×75 inkl. Armatur', 'wasser', 'Stk', 690, { symbol: 'wanne' }),
    c('k_sp', 'Spüle-Anschluss inkl. Armatur', 'wasser', 'Stk', 190, { symbol: 'spuele' }),
    c('k_wm', 'Waschmaschinen-Anschluss', 'wasser', 'Stk', 35, { symbol: 'wm' }),
    c('k_ha', 'Hauswasserstation mit Filter', 'wasser', 'Stk', 340, { symbol: 'hausanschluss' }),
    c('k_mv16', 'Mehrschichtverbundrohr 16 mm', 'wasser', 'm', 3.4, { line: 'mv16' }),
    c('k_mv20', 'Mehrschichtverbundrohr 20 mm', 'wasser', 'm', 4.6, { line: 'mv20' }),
    c('k_ht50', 'HT-Rohr DN 50', 'abwasser', 'm', 4.2, { line: 'ht50' }),
    c('k_ht110', 'HT-Rohr DN 110', 'abwasser', 'm', 8.9, { line: 'ht110' }),
    c('k_fr', 'Fallrohr-Anschluss', 'abwasser', 'Stk', 45, { symbol: 'fallrohr' }),
    c('k_ba', 'Bodenablauf', 'abwasser', 'Stk', 85, { symbol: 'bodenablauf' }),
    c('k_hk', 'Kompaktheizkörper Typ 22, 600×1000', 'heizung', 'Stk', 210, { symbol: 'heizkoerper' }),
    c('k_fbh', 'FBH-Verteiler 6 Kreise', 'heizung', 'Stk', 390, { symbol: 'fbh' }),
    c('k_we', 'Wärmeerzeuger (Platzhalter)', 'heizung', 'Stk', 9500, { symbol: 'erzeuger' }),
    c('k_rt', 'Raumthermostat', 'heizung', 'Stk', 55, { symbol: 'rtr' }),
    c('k_ofen', 'Kachelofen / Kaminofen', 'heizung', 'Stk', 3800, { symbol: 'ofen' }),
    c('k_hz16', 'Heizungsrohr 16 mm VL/RL', 'heizung', 'm', 3.9, { line: 'hz16' }),
    c('k_fbhrohr', 'FBH-Rohr 16×2', 'heizung', 'm', 1.1, { line: 'fbhrohr' }),
    c('k_zu', 'Zuluftventil', 'lueftung', 'Stk', 22, { symbol: 'zuluft' }),
    c('k_ab', 'Abluftventil', 'lueftung', 'Stk', 22, { symbol: 'abluft' }),
    c('k_lg', 'Lüftungsgerät dezentral', 'lueftung', 'Stk', 690, { symbol: 'lueftungsgeraet' }),
    c('k_kanal', 'Lüftungskanal DN 75', 'lueftung', 'm', 6.5, { line: 'kanal' }),
    c('k_fliese', 'Bodenfliese 60×60 inkl. Kleber', 'ausbau', 'm²', 48),
    c('k_vinyl', 'Vinyl-Klickboden inkl. Trittschall', 'ausbau', 'm²', 36),
    c('k_estrich', 'Zementestrich 6 cm', 'ausbau', 'm²', 24),
    c('k_farbe', 'Wandfarbe (Dispersion)', 'ausbau', 'l', 6.5),
    c('k_gk', 'Gipskarton-Ständerwand', 'arch', 'm²', 42),
  ];
}

export function resources() {
  return [
    { id: 'res_e', name: 'Elektrofachbetrieb', kind: 'Firma', rate: 68, contact: '' },
    { id: 'res_s', name: 'Sanitär / Heizung (SHK)', kind: 'Firma', rate: 72, contact: '' },
    { id: 'res_t', name: 'Trockenbau', kind: 'Firma', rate: 55, contact: '' },
    { id: 'res_z', name: 'Zimmerei / Dachdecker', kind: 'Firma', rate: 62, contact: '' },
    { id: 'res_ei', name: 'Eigenleistung', kind: 'Person', rate: 0, contact: '' },
  ];
}

// Aufgaben aus den Vermerken im Plan (Termine sind Beispielwerte)
function tasks(start) {
  const t = (id, name, layer, rooms, s, dur, deps, res, extra = {}) => ({ id, name, layer, rooms, start: s, duration: dur, deps, resources: res, status: 'geplant', progress: 0, cost: 0, note: '', ...extra });
  return [
    t('t1', 'Abbruch Zwischendach', 'arch', ['r1_23', 'r1_22'], start, 3, [], [{ res: 'res_z', hours: 24 }], { note: 'Vermerk im Plan: „Abbruch Zwischendach“' }),
    t('t2', 'Abbruch Bestandsdächer, Umbau zur Dachterrasse', 'arch', ['r2_08', 'r2_15'], null, 10, ['t1'], [{ res: 'res_z', hours: 120 }]),
    t('t3', 'Carport neu (für Wohnwagen)', 'arch', ['r1_23'], null, 5, ['t1'], [{ res: 'res_z', hours: 60 }]),
    t('t4', 'Überdachung Terrasse neu', 'arch', ['r1_21'], null, 4, ['t1'], [{ res: 'res_z', hours: 40 }]),
    t('t5', 'Ausbau Loggia zu Wohnraum (Kochen/Essen DG)', 'arch', ['r2_13'], null, 8, ['t2'], [{ res: 'res_t', hours: 64 }]),
    t('t6', 'Nutzungsänderung Gewerbe zu Wohnen: Gesellschaftsraum', 'ausbau', ['r1_20'], null, 6, [], [{ res: 'res_t', hours: 40 }, { res: 'res_ei', hours: 20 }]),
    t('t7', 'Elektroinstallation DG (WE 2)', 'strom', ['r2_13', 'r2_14', 'r2_07'], null, 6, ['t5'], [{ res: 'res_e', hours: 80 }]),
    t('t8', 'Sanitärinstallation Bad 2 DG', 'wasser', ['r2_11'], null, 5, ['t5'], [{ res: 'res_s', hours: 48 }]),
    t('t9', 'Heizkörper und Leitungen DG', 'heizung', ['r2_13', 'r2_14', 'r2_10', 'r2_09', 'r2_01'], null, 4, ['t8'], [{ res: 'res_s', hours: 36 }]),
    t('t10', 'Estrich und Bodenbeläge DG', 'ausbau', ['r2_13', 'r2_14'], null, 7, ['t7', 't9'], [{ res: 'res_ei', hours: 60 }]),
  ];
}

// Beispiel-Installationen, damit Stückliste und Kosten etwas zeigen
function sampleItems(rooms) {
  const R = Object.fromEntries(rooms.map(r => [r.nr, r]));
  const items = [], lines = [];
  const at = (nr, fx, fy) => { const b = bbox(R[nr].poly); return [+(b.x + b.w * fx).toFixed(3), +(b.y + b.h * fy).toFixed(3)]; };
  const add = (sym, nr, fx, fy, rot = 0) => { const s = SYMBOLS.find(x => x.id === sym); const [x, y] = at(nr, fx, fy); items.push({ id: uid('i'), floor: R[nr].floor, layer: s.layer, type: sym, x, y, rot, room: R[nr].id, label: '', params: Object.fromEntries((s.params || []).map(q => [q.k, q.def])), z: s.shape === 'lamp' ? 0 : 0.3, zRef: s.shape === 'lamp' ? 'decke' : 'boden' }); };
  // DG Kochen/Essen und Wohnen
  add('steckdose2', '2.13', 0.08, 0.15); add('steckdose2', '2.13', 0.08, 0.55); add('herd', '2.13', 0.08, 0.35); add('leuchte', '2.13', 0.5, 0.5); add('schalter', '2.13', 0.92, 0.95);
  add('spuele', '2.13', 0.06, 0.75, 90); add('heizkoerper', '2.13', 0.97, 0.4, 90);
  add('steckdose2', '2.14', 0.1, 0.9); add('steckdose2', '2.14', 0.9, 0.5); add('steckdose', '2.14', 0.5, 0.05); add('leuchte', '2.14', 0.5, 0.45); add('lan', '2.14', 0.1, 0.8); add('tv', '2.14', 0.9, 0.6);
  add('heizkoerper', '2.14', 0.97, 0.3, 90); add('heizkoerper', '2.14', 0.3, 0.03);
  add('waschtisch', '2.11', 0.2, 0.15); add('wc', '2.11', 0.45, 0.12); add('wanne', '2.11', 0.72, 0.15); add('heizkoerper', '2.11', 0.1, 0.9);
  add('steckdose', '2.10', 0.1, 0.5); add('steckdose2', '2.10', 0.9, 0.2); add('leuchte', '2.10', 0.5, 0.5); add('heizkoerper', '2.10', 0.97, 0.5, 90);
  add('rauchmelder', '2.10', 0.5, 0.3); add('rauchmelder', '2.09', 0.5, 0.3); add('rauchmelder', '2.01', 0.5, 0.3); add('rauchmelder', '2.04', 0.5, 0.5);
  add('uv', '2.04', 0.85, 0.1);
  // EG Gesellschaftsraum
  add('steckdose2', '1.20', 0.05, 0.5, 90); add('steckdose2', '1.20', 0.95, 0.5, 90); add('leuchte', '1.20', 0.3, 0.5); add('leuchte', '1.20', 0.7, 0.5); add('heizkoerper', '1.20', 0.5, 0.97);
  // Leitungen (Beispiel)
  const p = (nr, fx, fy) => at(nr, fx, fy);
  lines.push({ id: uid('l'), floor: 'DG', layer: 'strom', type: 'nym3', pts: [p('2.04', 0.85, 0.1), p('2.04', 0.85, 0.6), p('2.13', 0.1, 0.9), p('2.13', 0.08, 0.15)] });
  lines.push({ id: uid('l'), floor: 'DG', layer: 'strom', type: 'nym3', pts: [p('2.13', 0.08, 0.15), p('2.14', 0.1, 0.95), p('2.14', 0.1, 0.8)] });
  lines.push({ id: uid('l'), floor: 'DG', layer: 'heizung', type: 'hz16', pts: [p('2.11', 0.1, 0.9), p('2.13', 0.9, 0.98), p('2.13', 0.97, 0.4), p('2.14', 0.97, 0.98), p('2.14', 0.97, 0.3)] });
  lines.push({ id: uid('l'), floor: 'DG', layer: 'wasser', type: 'mv16', pts: [p('2.11', 0.2, 0.05), p('2.11', 0.05, 0.05), p('2.13', 0.06, 0.98), p('2.13', 0.06, 0.75)] });
  return { items, lines };
}

export async function buildSample() {
  let geo;
  if (window.__GEO) geo = JSON.parse(JSON.stringify(window.__GEO));
  else { const res = await fetch('data/geometrie.json'); if (!res.ok) throw new Error('Beispieldaten nicht gefunden'); geo = await res.json(); }
  const start = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const ul = (src) => ({ src, x: 0, y: 0, w: 25.4, h: 33.514, opacity: 0.55, visible: true });
  const { items, lines } = sampleItems(geo.rooms);
  const cat = catalog();
  const bom = [
    { id: 'b1', catalogId: 'k_fliese', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: ['r2_11', 'r1_17'], factor: 1.1, qty: 0, price: null, taskId: 't8', status: 'geplant', note: 'Bodenfläche +10 % Verschnitt' },
    { id: 'b2', catalogId: 'k_vinyl', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: ['r2_13', 'r2_14'], factor: 1.08, qty: 0, price: null, taskId: 't10', status: 'geplant', note: '' },
    { id: 'b3', catalogId: 'k_estrich', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: ['r2_13', 'r2_14'], factor: 1, qty: 0, price: null, taskId: 't10', status: 'geplant', note: '' },
    { id: 'b4', catalogId: 'k_gk', name: '', layer: 'arch', unit: 'm²', mode: 'manual', rooms: [], factor: 1, qty: 18, price: null, taskId: 't5', status: 'geplant', note: 'Abtrennung Loggia (Schätzung)' },
    { id: 'b5', catalogId: 'k_farbe', name: '', layer: 'ausbau', unit: 'l', mode: 'manual', rooms: [], factor: 1, qty: 40, price: null, taskId: 't6', status: 'geplant', note: '' },
  ];
  const tk = tasks(start);
  // Leitungsgebundenes Material standardmäßig der passenden Aufgabe zuordnen
  const taskFor = { strom: 't7', daten: 't7', wasser: 't8', abwasser: 't8', heizung: 't9', lueftung: 't7' };
  return {
    version: 1,
    id: 'methfessel-1282',
    name: 'Umbau und Sanierung Wohnhaus (Doppelhaus)',
    meta: {
      address: 'Im Strange 29/31, 37520 Osterode am Harz', client: 'Tatjana & Peter Methfessel',
      architect: 'Architekturbüro Dipl.-Ing. (FH) Dirk Schweidler', planNo: '1282-13 / 1282-14', planDate: '2022-10-27',
      note: 'Grundrisse 1:100 aus Plan 1282_13 übernommen, Teilflächen nach WoFlV aus Berechnung 1282_14 (24.10.2022). Geschosshöhen UG/DG und Stufenhöhen sind Annahmen.',
      budget: 120000,
    },
    floors: [
      { id: 'UG', name: 'Untergeschoss', level: -2.5, height: 2.3, underlay: ul('assets/plan_0.png') },
      { id: 'EG', name: 'Erdgeschoss', level: 0, height: 2.6, underlay: ul('assets/plan_1.png') },
      { id: 'DG', name: 'Dachgeschoss', level: 3.15, height: 2.45, underlay: ul('assets/plan_2.png') },
    ],
    rooms: geo.rooms.map(({ planArea, ...r }) => ({ ...r, planArea, height: null })),
    walls: geo.walls,
    stairs: geo.stairs,
    zones: [],
    items, lines,
    catalog: cat,
    bom,
    tasks: tk,
    resources: resources(),
    taskForLayer: taskFor,
  };
}
