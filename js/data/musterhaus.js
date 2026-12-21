// Musterhaus (Standard beim ersten Start): frei erfundenes, typisches Einfamilienhaus-Neubau,
// zwei Vollgeschosse, ca. 10 × 9 m Außenmaß, Wärmepumpe mit Fußbodenheizung.
// Kennwerte angelehnt an übliche Lehr-/Normbeispiele (DIN EN 12831 Beiblatt 1, GEG-Referenzgebäude):
// θe −12 °C, Wohnräume 20 °C, Bäder 24 °C; U-Werte Außenwand 0,24, Dach 0,20, Bodenplatte 0,30, Fenster 1,1, Haustür 1,3 W/m²K.
import { uid } from '../core/util.js';
import { symbol } from './stammdaten.js';
import { catalog, resources } from './beispiel.js';

const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const r3 = n => +n.toFixed(3);
const AW = 0.365, A = AW, X1 = 10 - AW, Y1 = 9 - AW; // Innenkanten Außenwand (Außenmaß 10,00 × 9,00 m)

function room(id, nr, name, floor, poly, extra = {}) {
  return { id, nr, name, floor, poly: poly.map(p => p.map(r3)), category: 'wohn', unit: '', factor: 1, parts: [], level: 0, note: '', height: null, ...extra };
}
// Teilfläche aus Rechteck-Maßen (wie in einer Wohnflächenberechnung)
const part = (w, l, f = 1) => ({ label: 'Teil 1', expr: (f !== 1 ? f + '*' : '') + `${r3(w)}*${r3(l)}` });

function rooms() {
  const E = [
    room('m_e01', '0.01', 'Wohnen / Essen', 'EG', R(A, A, 5.8, 5.2)),
    room('m_e02', '0.02', 'Küche', 'EG', R(5.915, A, X1, 3.6)),
    room('m_e03', '0.03', 'Diele', 'EG', R(7.715, 3.715, X1, Y1)),
    room('m_e04', '0.04', 'Arbeiten / Gast', 'EG', R(A, 5.315, 3.6, Y1)),
    room('m_e05', '0.05', 'Duschbad', 'EG', R(3.715, 5.315, 5.8, Y1)),
    room('m_e06', '0.06', 'HWR / Technik', 'EG', R(5.915, 3.715, 7.6, Y1)),
    room('m_e07', '0.07', 'Terrasse', 'EG', R(0, 9.0, 5.8, 12.0), { factor: 0.25, note: 'Terrasse zu 1/4 angerechnet (WoFlV)' }),
  ];
  const O = [
    room('m_o01', '1.01', 'Eltern', 'OG', R(A, A, 4.6, 4.2)),
    room('m_o02', '1.02', 'Kind 1', 'OG', R(4.715, A, X1, 4.2)),
    room('m_o03', '1.03', 'Kind 2', 'OG', R(A, 4.315, 3.6, Y1)),
    room('m_o04', '1.04', 'Bad', 'OG', R(3.715, 5.4, 7.6, Y1)),
    room('m_o05', '1.05', 'Flur', 'OG', [[3.715, 4.315], [X1, 4.315], [X1, Y1], [7.715, Y1], [7.715, 5.285], [3.715, 5.285]]),
  ];
  for (const r of [...E, ...O]) {
    const xs = r.poly.map(p => p[0]), ys = r.poly.map(p => p[1]);
    if (r.poly.length === 4) r.parts = [part(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), r.factor)];
  }
  O[4].parts = [{ label: 'Flur', expr: `${r3(X1 - 3.715)}*0.970` }, { label: 'Treppenauge', expr: `${r3(X1 - 7.715)}*${r3(Y1 - 5.285)}` }];
  O[4].note = 'Treppenöffnung > 3 m² wäre nach WoFlV abzuziehen – hier als Übung belassen';
  E[5].category = 'nutz';
  E[5].parts = [];
  return [...E, ...O];
}

function walls() {
  const c = AW / 2, out = [[c, c], [10 - c, c], [10 - c, 9 - c], [c, 9 - c], [c, c]];
  const w = [];
  for (const f of ['EG', 'OG']) w.push({ id: uid('w'), floor: f, pts: out.map(p => p.map(r3)), type: 'wt_aw' });
  // Innenwände (Mittellinien)
  const iw = (f, pts, type = 'wt_iw') => w.push({ id: uid('w'), floor: f, pts, type });
  iw('EG', [[5.8575, A], [5.8575, Y1]], 'wt_iwt');
  iw('EG', [[A, 5.2575], [5.8575, 5.2575]]);
  iw('EG', [[5.8575, 3.6575], [X1, 3.6575]]);
  iw('EG', [[3.6575, 5.2575], [3.6575, Y1]]);
  iw('EG', [[7.6575, 3.6575], [7.6575, Y1]]);
  iw('OG', [[A, 4.2575], [X1, 4.2575]], 'wt_iwt');
  iw('OG', [[4.6575, A], [4.6575, 4.2575]]);
  iw('OG', [[3.6575, 4.2575], [3.6575, Y1]]);
  iw('OG', [[3.6575, 5.3425], [7.6575, 5.3425], [7.6575, Y1]]);
  return w;
}

function installs() {
  const items = [], lines = [];
  const it = (floor, type, x, y, rot = 0, params = {}, label = '') => {
    const sy = symbol(type);
    const o = { id: uid('i'), floor, layer: sy.layer, type, x: r3(x), y: r3(y), rot, room: null, label, params: { ...Object.fromEntries((sy.params || []).map(q => [q.k, q.def])), ...params } };
    if (sy.layer !== 'arch') { o.z = sy.shape === 'lamp' ? 0 : 0.3; o.zRef = sy.shape === 'lamp' ? 'decke' : 'boden'; }
    items.push(o); return o;
  };
  const ln = (floor, layer, type, pts) => { const l = { id: uid('l'), floor, layer, type, pts: pts.map(p => p.map(r3)), reserve: 0.1, z: 0, zRef: 'boden' }; lines.push(l); return l; };
  const c = AW / 2;
  // Fenster und Türen (auf der Mittellinie der Außenwand)
  for (const f of ['EG', 'OG']) {
    it(f, 'fenster', 2.0, c, 0, f === 'EG' ? { b: 2.01, h: 2.26 } : {}); it(f, 'fenster', 7.6, c, 0);
    it(f, 'fenster', c, 2.6, 90); it(f, 'fenster', 2.0, 9 - c, 0); it(f, 'fenster', 4.8, 9 - c, 0, { b: 0.76, h: 1.01 });
  }
  it('EG', 'fenster', 3.6, c, 0, { b: 2.01, h: 2.26 }); it('EG', 'haustuer', 10 - c, 6.2, 90); it('EG', 'fenster', 10 - c, 1.9, 90);
  it('OG', 'fenster', 10 - c, 2.0, 90); it('OG', 'fenster', 10 - c, 6.8, 90, { b: 0.76, h: 1.01 });
  for (const [f, x, y, rot] of [['EG', 5.8575, 6.8, 90], ['EG', 7.6575, 4.6, 90], ['EG', 3.6575, 6.6, 90], ['EG', 6.8, 3.6575, 0], ['OG', 2.0, 4.2575, 0], ['OG', 8.6, 4.2575, 0], ['OG', 3.6575, 4.8, 90], ['OG', 6.2, 5.3425, 0]]) it(f, 'tuer', x, y, rot);

  // Heizung: Luft/Wasser-Wärmepumpe im HWR, Pumpe, Puffer, FBH-Verteiler je Geschoss, Steigleitung im HWR
  const we = it('EG', 'erzeuger', 6.4, 8.0, 0, { power: 7, vl: 35, rl: 28, eff: 4.2 }, 'Wärmepumpe');
  const sp = it('EG', 'speicher', 7.0, 6.9, 0, { vol: 200 });
  const pu = it('EG', 'pumpe', 6.4, 6.9, 0, { head: 6, flow: 1.2, power: 25 });
  const ve = it('EG', 'fbh', 6.75, 4.0, 0, { circuits: 6 }, 'HKV EG');
  const vo = it('OG', 'fbh', 8.2, 4.55, 0, { circuits: 6 }, 'HKV OG');
  ln('EG', 'heizung', 'hz26', [[we.x, we.y], [6.4, 6.9]]);
  ln('EG', 'heizung', 'hz26', [[6.4, 6.9], [sp.x, sp.y]]);
  ln('EG', 'heizung', 'hz26', [[6.4, 6.9], [6.4, 4.0], [ve.x, ve.y]]);
  ln('EG', 'heizung', 'hz26', [[6.4, 4.0], [7.4, 4.0], [7.4, 3.9]]);
  ln('OG', 'heizung', 'hz26', [[7.4, 3.9], [7.4, 4.55], [vo.x, vo.y]]);
  // Strom: Unterverteilung im HWR, Stromkreise exemplarisch
  const uv = it('EG', 'uv', 7.25, 7.6, 90, {}, 'UV');
  const sd = [it('EG', 'steckdose2', 0.6, 3.0, 90), it('EG', 'steckdose2', 5.5, 1.0, 90), it('EG', 'herd', 9.3, 1.2, 90), it('EG', 'steckdose2', 9.3, 2.8, 90), it('EG', 'leuchte', 3.0, 2.8), it('EG', 'leuchte', 7.8, 2.0)];
  ln('EG', 'strom', 'nym3', [[uv.x, uv.y], [7.25, 4.4], [5.5, 4.4], [5.5, 1.0]]);
  ln('EG', 'strom', 'nym3', [[5.5, 4.4], [0.6, 4.4], [0.6, 3.0]]);
  ln('EG', 'strom', 'nym3', [[0.6, 4.4], [3.0, 4.4], [3.0, 2.8]]);
  ln('EG', 'strom', 'nym5', [[7.25, 4.4], [7.25, 3.9], [9.3, 3.9], [9.3, 1.2]]);
  ln('EG', 'strom', 'nym3', [[9.3, 3.9], [9.3, 2.8]]);
  ln('EG', 'strom', 'nym3', [[7.25, 3.9], [7.8, 3.9], [7.8, 2.0]]);
  for (const [f, x, y] of [['EG', 2.0, 7.2], ['OG', 2.4, 2.4], ['OG', 7.2, 2.4], ['OG', 2.0, 6.6], ['OG', 8.6, 6.0]]) it(f, 'rauchmelder', x, y);
  void sd;
  // Wasser: Hausanschluss im HWR, Bad EG und OG (Steigleitung), Küche
  const ha = it('EG', 'hausanschluss', 6.2, 5.0, 0);
  const wtE = it('EG', 'waschtisch', 4.4, 5.6, 0), wcE = it('EG', 'wc', 5.4, 5.7, 0), duE = it('EG', 'dusche', 4.3, 8.1, 0);
  const spl = it('EG', 'spuele', 7.2, 0.7, 0);
  ln('EG', 'wasser', 'mv26', [[ha.x, ha.y], [6.2, 5.6], [5.4, 5.6]]);
  ln('EG', 'wasser', 'mv16', [[5.4, 5.6], [wcE.x, wcE.y]]);
  ln('EG', 'wasser', 'mv16', [[5.4, 5.6], [wtE.x, wtE.y]]);
  ln('EG', 'wasser', 'mv16', [[4.4, 5.6], [4.4, 8.1], [duE.x, duE.y]]);
  ln('EG', 'wasser', 'mv16', [[ha.x, ha.y], [6.2, 3.3], [7.2, 3.3], [spl.x, spl.y]]);
  ln('EG', 'wasser', 'mv26', [[6.2, 5.6], [6.9, 5.6], [6.9, 5.5]]);
  const wtO = it('OG', 'waschtisch', 5.0, 5.75, 0), wcO = it('OG', 'wc', 6.2, 5.8, 0), wa = it('OG', 'wanne', 4.7, 8.15, 0), duO = it('OG', 'dusche', 6.9, 8.0, 0);
  ln('OG', 'wasser', 'mv20', [[6.9, 5.5], [6.9, 5.75], [wcO.x, 5.75], [wtO.x, wtO.y], [4.0, 5.75]]);
  ln('OG', 'wasser', 'mv16', [[6.2, 5.75], [wcO.x, wcO.y]]);
  ln('OG', 'wasser', 'mv16', [[6.9, 5.75], [6.9, 8.0]]);
  ln('OG', 'wasser', 'mv16', [[4.0, 5.75], [4.0, 8.15], [wa.x, wa.y]]);
  void duO;
  // Daten: Netzwerkverteiler im HWR, Dosen in Wohnen, Arbeiten, Kinderzimmern
  const nv = it('EG', 'netzschrank', 7.3, 5.3, 90, {}, 'Router');
  const l1 = it('EG', 'lan', 0.6, 1.2, 90), l2 = it('EG', 'lan', 0.6, 6.0, 90), tv = it('EG', 'tv', 5.5, 3.6, 90);
  ln('EG', 'daten', 'cat7', [[nv.x, nv.y], [7.3, 4.8], [0.9, 4.8], [0.9, 1.2], [l1.x, l1.y]]);
  ln('EG', 'daten', 'cat7', [[0.9, 4.8], [0.9, 6.0], [l2.x, l2.y]]);
  ln('EG', 'daten', 'cat7', [[5.5, 4.8], [tv.x, tv.y]]);
  ln('EG', 'daten', 'cat7', [[7.3, 4.8], [7.3, 4.1]]);
  const l3 = it('OG', 'lan', 7.2, 0.6, 0), l4 = it('OG', 'lan', 0.6, 7.0, 90);
  ln('OG', 'daten', 'cat7', [[7.3, 4.1], [7.3, 4.0], [7.2, 4.0], [l3.x, l3.y]]);
  ln('OG', 'daten', 'cat7', [[7.2, 4.0], [0.9, 4.0], [0.9, 7.0], [l4.x, l4.y]]);
  // Abwasser: Fallrohr im Bad, Grundleitung
  const fr = it('EG', 'fallrohr', 5.6, 6.6, 0);
  const ba = it('EG', 'bodenablauf', 4.3, 7.7, 0);
  ln('EG', 'abwasser', 'ht110', [[fr.x, fr.y], [5.6, 7.7], [ba.x, ba.y]]);
  // Lüftung: zentrales Gerät im HWR, Zuluft Wohn-/Schlafräume, Abluft Bad/Küche (exemplarisch EG)
  const lg = it('EG', 'lueftungsgeraet', 6.8, 8.1, 0, { flow: 180, eff: 85 });
  const z1 = it('EG', 'zuluft', 2.8, 1.5), z2 = it('EG', 'zuluft', 1.8, 7.0), a1 = it('EG', 'abluft', 8.5, 2.6), a2 = it('EG', 'abluft', 4.8, 7.0);
  z1.params.flow = 60; z2.params.flow = 30; a1.params.flow = 45; a2.params.flow = 45;
  ln('EG', 'lueftung', 'kanal', [[lg.x, lg.y], [6.8, 4.9], [2.8, 4.9], [2.8, 1.5]]);
  ln('EG', 'lueftung', 'kanal', [[2.8, 4.9], [1.8, 4.9], [1.8, 7.0]]);
  ln('EG', 'lueftung', 'kanal', [[6.8, 4.9], [6.8, 3.4], [8.5, 3.4], [8.5, 2.6]]);
  ln('EG', 'lueftung', 'kanal', [[6.8, 7.0], [a2.x, a2.y]]);
  return { items, lines, ve, vo };
}

function heats(rs, ve, vo) {
  const out = [];
  for (const r of rs) {
    if (r.category !== 'wohn' || r.factor < 0.5) continue;
    const man = r.floor === 'EG' ? ve : vo;
    const xs = r.poly.map(p => p[0]), ys = r.poly.map(p => p[1]);
    const cx = Math.min(Math.max(man.x, Math.min(...xs)), Math.max(...xs)), cy = Math.min(Math.max(man.y, Math.min(...ys)), Math.max(...ys));
    out.push({ id: uid('fb'), floor: r.floor, layer: 'heizung', poly: r.poly.map(p => [...p]), pattern: /bad|dusch/i.test(r.name) ? 'meander' : 'snail', spacing: /bad|dusch/i.test(r.name) ? 0.10 : 0.15, edge: 0.1, dir: 'auto', pipe: 'fbhrohr', manifold: man.id, room: r.id, conn: [r3(cx), r3(cy)] });
  }
  return out;
}

function tasks(start) {
  const t = (id, name, layer, s, dur, deps, res) => ({ id, name, layer, rooms: [], start: s, duration: dur, deps, resources: res, status: 'geplant', progress: 0, cost: 0, note: '' });
  return [
    t('m1', 'Bodenplatte und Rohbau EG', 'arch', start, 15, [], [{ res: 'res_ei', hours: 40 }]),
    t('m2', 'Rohbau OG und Decke', 'arch', null, 12, ['m1'], []),
    t('m3', 'Dachstuhl und Eindeckung', 'arch', null, 8, ['m2'], [{ res: 'res_z', hours: 120 }]),
    t('m4', 'Fenster und Haustür', 'arch', null, 3, ['m3'], []),
    t('m5', 'Elektroinstallation Rohmontage', 'strom', null, 8, ['m4'], [{ res: 'res_e', hours: 90 }]),
    t('m6', 'Sanitär und Lüftung Rohmontage', 'wasser', null, 8, ['m4'], [{ res: 'res_s', hours: 80 }]),
    t('m7', 'Wärmepumpe und Fußbodenheizung', 'heizung', null, 6, ['m6'], [{ res: 'res_s', hours: 70 }]),
    t('m8', 'Estrich (inkl. Trocknung)', 'ausbau', null, 25, ['m5', 'm7'], []),
    t('m9', 'Innenputz und Malerarbeiten', 'ausbau', null, 10, ['m8'], [{ res: 'res_ei', hours: 60 }]),
    t('m10', 'Bodenbeläge, Fliesen, Endmontage', 'ausbau', null, 10, ['m9'], [{ res: 'res_ei', hours: 50 }]),
  ];
}

export function buildMusterhaus() {
  const start = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const rs = rooms();
  const { items, lines, ve, vo } = installs();
  const blank = { src: '', x: 0, y: 0, w: 20, h: 20, opacity: 0.5, visible: false };
  const cat = catalog();
  cat.push({ id: 'k_wp', name: 'Luft/Wasser-Wärmepumpe 7 kW', layer: 'heizung', unit: 'Stk', price: 14500, supplier: '', symbol: 'erzeuger' });
  for (const c of cat) if (c.id === 'k_we') delete c.symbol;
  return {
    version: 1, id: 'musterhaus-efh', name: 'Musterhaus Einfamilienhaus (Beispiel)',
    meta: { address: 'Musterstraße 1, 12345 Musterstadt', client: 'Familie Muster', architect: '–', planNo: 'Beispiel', budget: 480000, start,
      note: 'Frei erfundenes Übungsbeispiel (kein reales Gebäude): EFH-Neubau, 2 Vollgeschosse, Außenmaß 10,00 × 9,00 m, Außenwand 36,5 cm, Luft/Wasser-Wärmepumpe mit Fußbodenheizung. Kennwerte angelehnt an übliche Norm- und Lehrbeispiele (DIN EN 12831, GEG-Referenzgebäude). Preise und Termine sind Beispielwerte.' },
    floors: [
      { id: 'EG', name: 'Erdgeschoss', level: 0, height: 2.6, underlay: { ...blank } },
      { id: 'OG', name: 'Obergeschoss', level: 2.85, height: 2.5, underlay: { ...blank } },
    ],
    rooms: rs, walls: walls(),
    stairs: [{ id: 's_m1', floor: 'EG', x: 8.2, y: 4.1, w: 1.0, l: 3.75, dir: 's', steps: 16, rise: 2.85, name: 'Treppe EG–OG', toFloor: 'OG' }],
    items, lines, heats: heats(rs, ve, vo),
    wallTypes: [
      { id: 'wt_aw', name: 'Außenwand Ziegel 36,5', color: '#b5523b', t: 0.365, u: 0.24, ext: true, layers: 'Hochlochziegel 36,5 cm, Putz innen/außen' },
      { id: 'wt_iwt', name: 'Innenwand tragend 17,5', color: '#6d6d6d', t: 0.175, u: 0, ext: false, layers: 'Kalksandstein 17,5 cm' },
      { id: 'wt_iw', name: 'Innenwand 11,5', color: '#9a9a9a', t: 0.115, u: 0, ext: false, layers: 'Kalksandstein 11,5 cm' },
    ],
    heat: { te: -12, vl: 35, rl: 28, n: 0.5, uFloor: 0.30, uRoof: 0.20, uExt: 0.24, bUnheated: 0.5, tiWohn: 20, tiBad: 24, tiNeben: 15, simul: 0.6 },
    catalog: cat,
    bom: [
      { id: 'mb1', catalogId: 'k_estrich', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: rs.filter(r => r.category === 'wohn' && r.factor >= 0.5).map(r => r.id), factor: 1, qty: 0, price: null, taskId: 'm8', status: 'geplant', note: 'alle beheizten Räume' },
      { id: 'mb2', catalogId: 'k_fliese', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: ['m_e05', 'm_o04', 'm_e02'], factor: 1.1, qty: 0, price: null, taskId: 'm10', status: 'geplant', note: '+10 % Verschnitt' },
      { id: 'mb3', catalogId: 'k_vinyl', name: '', layer: 'ausbau', unit: 'm²', mode: 'rooms', rooms: ['m_e01', 'm_e04', 'm_o01', 'm_o02', 'm_o03'], factor: 1.08, qty: 0, price: null, taskId: 'm10', status: 'geplant', note: '' },
      { id: 'mb4', catalogId: 'k_farbe', name: '', layer: 'ausbau', unit: 'l', mode: 'manual', rooms: [], factor: 1, qty: 60, price: null, taskId: 'm9', status: 'geplant', note: '' },
    ],
    tasks: tasks(start), resources: resources(),
    taskForLayer: { strom: 'm5', daten: 'm5', wasser: 'm6', abwasser: 'm6', heizung: 'm7', lueftung: 'm6' },
    labelDefault: { nr: true, name: true, area: true, level: false, height: false },
  };
}
