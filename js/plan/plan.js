// Grundriss-Editor (SVG) mit Geschossen, Gewerke-Ebenen, Treppen/Stufen, Kontextmenü
import { h, esc, num, uid, clamp, area, labelPoint, dist, segDist, inside, bbox, polyLen } from '../core/util.js';
import { S, on, commit, beginLive, live, endLive, select, find, floor, roomGeoArea, roomAt, toast, wallType, wallThick } from '../core/store.js';
import { LAYERS, layer, symbol, symbolsFor, lineTypesFor, CATEGORIES } from '../data/stammdaten.js';
import { contextMenu } from '../core/dialog.js';
import { fbhPaths, fbhStats, nearestOnPoly, FBH_PATTERNS } from '../calc/fbh.js';
import { analyze, NET_LAYERS } from '../calc/netz.js';
import { NEW, lineTypeDialog, symbolDialog, wallTypeDialog, labelDialog, labelShow } from '../core/typen.js';

const TOOLS = [
  { id: 'select', name: 'Auswählen / Verschieben', key: 'V', icon: '<path d="M4 2l9 6-4 1 3 5-2 1-3-5-3 3z"/>' },
  { id: 'pan', name: 'Ansicht verschieben', key: 'H', icon: '<path d="M8 1v14M1 8h14M8 1l-2 2M8 1l2 2M8 15l-2-2M8 15l2-2M1 8l2-2M1 8l2 2M15 8l-2-2M15 8l-2 2" fill="none" stroke="currentColor" stroke-width="1.4"/>' },
  { id: 'rect', name: 'Raum (Rechteck)', key: 'R', icon: '<rect x="2" y="3" width="12" height="10" fill="none" stroke="currentColor" stroke-width="1.6"/>' },
  { id: 'poly', name: 'Raum (Polygon)', key: 'P', icon: '<path d="M2 13V3h7v4h5v6z" fill="none" stroke="currentColor" stroke-width="1.6"/>' },
  { id: 'wall', name: 'Wand', key: 'W', icon: '<path d="M1 11h14v3H1z"/><path d="M1 4h4v7H1z" opacity=".6"/>' },
  { id: 'stair', name: 'Treppe / Stufen', key: 'T', icon: '<path d="M2 14h3v-3h3V8h3V5h3V2" fill="none" stroke="currentColor" stroke-width="1.6"/>' },
  { id: 'fbh', name: 'Fußbodenheizung (Fläche)', key: 'B', icon: '<path d="M2 3h12v10H2z" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 5h8v2H4v2h8v2H4" fill="none" stroke="currentColor" stroke-width="1.2"/>' },
  { id: 'symbol', name: 'Symbol setzen', key: 'S', icon: '<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8h6M8 5v6" stroke="currentColor" stroke-width="1.4"/>' },
  { id: 'line', name: 'Leitung zeichnen', key: 'L', icon: '<path d="M2 13l4-6 4 3 4-7" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
  { id: 'measure', name: 'Messen', key: 'M', icon: '<path d="M1 11l10-10 4 4-10 10z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 8l1.5 1.5M6 6l1 1M8 4l1.5 1.5" stroke="currentColor"/>' },
];
const CAT_FILL = { wohn: '#ffd166', zubehoer: '#7fb3ff', nutz: '#bdbdbd' };

export function createPlan(root, params, api) {
  const v = {
    floor: params.floor || 'EG', layer: params.layer || 'arch', tool: 'select', sym: null, lineType: null,
    s: 30, ox: 40, oy: 20, fitted: false, snap: true, grid: true, ghost: false, dim: true,
    vis: { underlay: true, rooms: true, walls: true, stairs: true, labels: true, issues: true, ...Object.fromEntries(LAYERS.map(l => [l.id, true])) },
    draft: null, measure: null, cursor: [0, 0], hover: null,
  };
  if (params.layer && params.layer !== 'arch') v.vis.walls = false;
  // gespeicherte Ansicht (Zoom, Ausschnitt, Ebenen) aus der Projektdatei / dem Fensterlayout
  if (params.view) { const pv = params.view; if (pv.s) { v.s = pv.s; v.ox = pv.ox; v.oy = pv.oy; v.fitted = true; v.touched = true; } if (pv.vis) Object.assign(v.vis, pv.vis); for (const k of ['ghost', 'dim', 'snap', 'grid']) if (pv[k] != null) v[k] = pv[k]; }
  let viewT = 0; const keepView = () => { clearTimeout(viewT); viewT = setTimeout(() => { const nv = { s: +v.s.toFixed(3), ox: Math.round(v.ox), oy: Math.round(v.oy), vis: { ...v.vis }, ghost: v.ghost, dim: v.dim, snap: v.snap, grid: v.grid }; const js = JSON.stringify(nv); if (js !== lastView) { lastView = js; api.setParams({ view: nv }); } }, 600); }; let lastView = JSON.stringify(params.view || null);
  const tb = h('div', { class: 'ptb' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'plan'); svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'application'); svg.setAttribute('aria-label', 'Grundriss-Zeichenfläche');
  const status = h('div', { class: 'pstatus' });
  const wrap = h('div', { class: 'pwrap' }, svg);
  root.classList.add('planpanel'); root.append(tb, wrap, status);

  // ---------- Toolbar ----------
  function buildToolbar() {
    tb.textContent = '';
    const fl = h('div', { class: 'seg', role: 'group', 'aria-label': 'Geschoss' }, ...S.p.floors.map(f => h('button', { class: f.id === v.floor ? 'on' : '', title: f.name, onclick: () => { v.floor = f.id; v.draft = null; api.setParams({ floor: f.id }); buildToolbar(); draw(); } }, f.id)));
    const tools = h('div', { class: 'seg tools', role: 'group', 'aria-label': 'Werkzeuge' }, ...TOOLS.map(t => h('button', { class: t.id === v.tool ? 'on' : '', title: `${t.name} (${t.key})`, 'aria-label': t.name, html: `<svg viewBox="0 0 16 16" fill="currentColor">${t.icon}</svg>`, onclick: () => setTool(t.id) })));
    const lsel = h('select', { title: 'Aktive Ebene (Gewerk)', 'aria-label': 'Aktive Ebene', onchange: e => { v.layer = e.target.value; v.sym = null; v.lineType = null; v.vis[v.layer] = true; api.setParams({ layer: v.layer }); buildToolbar(); draw(); } },
      ...LAYERS.map(l => h('option', { value: l.id, selected: l.id === v.layer ? 'selected' : null }, l.short)));
    const lc = h('span', { class: 'lchip', style: { background: layer(v.layer).color } });
    const parts = [fl, tools, h('label', { class: 'lsel' }, lc, lsel)];
    // Typ-Auswahl mit „weitere …“ (öffnet Dialog für eigenen Typ)
    const typeSel = (label, list, cur, set, make) => h('select', { 'aria-label': label, onchange: async e => { if (e.target.value === NEW) { const id = await make(); if (id) set(id); buildToolbar(); } else set(e.target.value); } },
      ...list.map(s => h('option', { value: s.id, selected: s.id === cur ? 'selected' : null }, s.name)), h('option', { value: NEW }, 'weitere …'));
    if (v.tool === 'symbol') {
      const syms = symbolsFor(v.layer);
      if (!syms.find(s => s.id === v.sym)) v.sym = syms[0]?.id || null;
      parts.push(typeSel('Symbol', syms, v.sym, id => v.sym = id, () => symbolDialog(v.layer)));
    }
    if (v.tool === 'line') {
      const lt = lineTypesFor(v.layer);
      if (v.layer === 'arch') parts.push(h('span', { class: 'hint', text: 'Leitungen: oben ein Gewerk wählen (Strom, Wasser, Heizung …)' }));
      else { if (!lt.find(t => t.id === v.lineType)) v.lineType = lt[0]?.id || null; parts.push(typeSel('Leitungstyp', lt, v.lineType, id => v.lineType = id, () => lineTypeDialog(v.layer))); }
    }
    if (v.tool === 'wall') {
      if (!S.p.wallTypes.find(t => t.id === v.wallType)) v.wallType = S.p.wallTypes.find(t => t.id === 'wt_neubau')?.id || S.p.wallTypes[0]?.id;
      parts.push(typeSel('Wandtyp', S.p.wallTypes, v.wallType, id => v.wallType = id, () => wallTypeDialog()));
    }
    // Sichtbarkeit
    const menu = h('details', { class: 'vis' }, h('summary', { text: 'Ebenen' }),
      h('div', { class: 'vmenu' },
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn ghost', text: 'alle ein', onclick: () => setAll(true) }), h('button', { type: 'button', class: 'btn ghost', text: 'alle aus', onclick: () => setAll(false) })),
        ...[['underlay', 'Planvorlage (Bild)'], ['rooms', 'Räume'], ['labels', 'Beschriftung'], ['walls', 'Wände'], ['arch', 'Fenster & Türen'], ['stairs', 'Treppen']].map(([k, n]) => chk(k, n)),
        h('button', { type: 'button', class: 'btn ghost', text: 'Planvorlage / Bildpfad bearbeiten …', onclick: () => window.dispatchEvent(new CustomEvent('hp:open', { detail: 'floors' })) }),
        h('hr'), ...LAYERS.filter(l => l.id !== 'arch').map(l => chk(l.id, l.short, l.color)),
        h('hr'), chk('issues', 'Netzfehler markieren (offene Enden)'), chkv('ghost', 'Geschoss darunter einblenden'), chkv('dim', 'Andere Gewerke abschwächen'), chkv('snap', 'Fangen (5 cm, Ecken)'), chkv('grid', 'Raster'),
        h('label', { class: 'rng' }, 'Deckkraft Vorlage', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: floor(v.floor)?.underlay?.opacity ?? 0.5, oninput: e => { const f = floor(v.floor); if (f?.underlay) { f.underlay.opacity = +e.target.value; draw(); } }, onchange: () => commit('Deckkraft Vorlage', () => { }, 'plan') }))));
    function setAll(on) { for (const k of Object.keys(v.vis)) v.vis[k] = on; if (!on) v.vis[v.layer] = true; const open = menu.open; buildToolbar(); tb.querySelector('details.vis').open = open; draw(); }
    function chk(k, n, col) { return h('label', {}, h('input', { type: 'checkbox', checked: v.vis[k] ? 'checked' : null, onchange: e => { v.vis[k] = e.target.checked; draw(); } }), col ? h('span', { class: 'lchip', style: { background: col } }) : null, n); }
    function chkv(k, n) { return h('label', {}, h('input', { type: 'checkbox', checked: v[k] ? 'checked' : null, onchange: e => { v[k] = e.target.checked; draw(); } }), n); }
    parts.push(menu, h('button', { class: 'btn ghost', title: 'Alles einpassen (F)', onclick: fit, text: 'Einpassen' }));
    tb.append(...parts);
  }
  function setTool(t) { if (t === 'fbh' && v.layer !== 'heizung') { v.layer = 'heizung'; v.vis.heizung = true; api.setParams({ layer: 'heizung' }); toast('Ebene Heizung aktiviert'); } v.tool = t; v.draft = null; v.measure = null; buildToolbar(); draw(); svg.focus(); }

  // ---------- Koordinaten ----------
  const toW = (cx, cy) => { const r = svg.getBoundingClientRect(); return [(cx - r.left - v.ox) / v.s, (cy - r.top - v.oy) / v.s]; };
  function snapPt(p, from) {
    let [x, y] = p;
    if (from && (window.__shift)) { if (Math.abs(x - from[0]) > Math.abs(y - from[1])) y = from[1]; else x = from[0]; }
    if (!v.snap) return [x, y];
    // Eckpunkte fangen
    const tol = 9 / v.s; let best = null, bd = tol;
    for (const r of S.p.rooms) if (r.floor === v.floor) for (const q of r.poly) { const d = dist(q, [x, y]); if (d < bd) { bd = d; best = q; } }
    for (const w of S.p.walls) if (w.floor === v.floor && w.pts) for (const q of w.pts) { const d = dist(q, [x, y]); if (d < bd) { bd = d; best = q; } }
    for (const ln of S.p.lines) if (ln.floor === v.floor && ln.layer === v.layer) for (const q of [ln.pts[0], ln.pts[ln.pts.length - 1]]) { const d = dist(q, [x, y]); if (d < bd) { bd = d; best = q; } }
    for (const it of S.p.items) if (it.floor === v.floor && it.layer === v.layer) { const d = dist([it.x, it.y], [x, y]); if (d < bd) { bd = d; best = [it.x, it.y]; } }
    if (best) return [...best];
    const g = 0.05; return [Math.round(x / g) * g, Math.round(y / g) * g].map(n => +n.toFixed(3));
  }
  function fit() {
    const pts = [];
    for (const r of S.p.rooms) if (r.floor === v.floor) pts.push(...r.poly);
    for (const w of S.p.walls) if (w.floor === v.floor) pts.push(...(w.poly || w.pts));
    if (!pts.length) { const u = floor(v.floor)?.underlay; if (u) pts.push([u.x, u.y], [u.x + u.w, u.y + u.h]); else pts.push([0, 0], [15, 12]); }
    const b = bbox(pts), W = svg.clientWidth || 600, H = svg.clientHeight || 400;
    v.s = Math.min((W - 40) / Math.max(b.w, 1), (H - 40) / Math.max(b.h, 1));
    v.ox = (W - b.w * v.s) / 2 - b.x * v.s; v.oy = (H - b.h * v.s) / 2 - b.y * v.s; v.fitted = true; draw();
  }
  function zoomAt(cx, cy, f) { v.touched = true; const r = svg.getBoundingClientRect(); const px = cx - r.left, py = cy - r.top; const ns = clamp(v.s * f, 3, 600); v.ox = px - (px - v.ox) * ns / v.s; v.oy = py - (py - v.oy) * ns / v.s; v.s = ns; draw(); }

  // ---------- Zeichnen ----------
  let raf = 0; function draw() { keepView(); if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  function paint() {
    if (!S.p) return;
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    if (!v.fitted) { v.fitted = true; fit(); return; }
    const s = v.s, fl = floor(v.floor), px = n => n / s; // px -> Meter
    svg.style.setProperty('--tsw', (2.6 / s).toFixed(4));
    let o = `<g transform="translate(${v.ox.toFixed(2)},${v.oy.toFixed(2)}) scale(${s.toFixed(4)})">`;
    if (v.grid) {
      const step = s > 60 ? 0.5 : s > 15 ? 1 : 5; const [x0, y0] = [(-v.ox) / s, (-v.oy) / s], [x1, y1] = [(W - v.ox) / s, (H - v.oy) / s];
      let gp = ''; for (let x = Math.floor(x0 / step) * step; x < x1; x += step) gp += `M${x.toFixed(2)} ${y0.toFixed(2)}V${y1.toFixed(2)}`; for (let y = Math.floor(y0 / step) * step; y < y1; y += step) gp += `M${x0.toFixed(2)} ${y.toFixed(2)}H${x1.toFixed(2)}`;
      o += `<path d="${gp}" class="grid"/>`;
    }
    if (v.vis.underlay && fl?.underlay?.src && fl.underlay.visible !== false) { const u = fl.underlay; o += `<image href="${esc(window.__ASSETS?.[u.src] || u.src)}" x="${u.x}" y="${u.y}" width="${u.w}" height="${u.h}" opacity="${u.opacity ?? 0.5}" preserveAspectRatio="none" class="ul"/>`; }
    if (v.ghost) { const i = S.p.floors.findIndex(f => f.id === v.floor); const below = S.p.floors[i - 1]; if (below) for (const r of S.p.rooms) if (r.floor === below.id) o += `<polygon points="${pts(r.poly)}" class="ghost"/>`; }
    const sel = S.sel, isSel = (k, id) => sel && sel.kind === k && sel.id === id;
    const dimOf = l => v.dim && v.layer !== 'arch' && l !== v.layer ? ' dim' : '';
    if (v.vis.rooms) for (const r of S.p.rooms) if (r.floor === v.floor) {
      const hl = S.hover?.kind === 'rooms' && S.hover.id === r.id;
      o += `<polygon points="${pts(r.poly)}" data-k="rooms" data-id="${r.id}" class="room${isSel('rooms', r.id) ? ' sel' : ''}${hl ? ' hl' : ''}${v.layer !== 'arch' && v.dim ? ' dim2' : ''}" fill="${CAT_FILL[r.category] || '#ccc'}"/>`;
    }
    if (v.vis.walls) for (const w of S.p.walls) if (w.floor === v.floor) {
      const T = wallType(w.type), sc = isSel('walls', w.id) ? ' sel' : '';
      if (w.poly) o += `<polygon points="${pts(w.poly)}" data-k="walls" data-id="${w.id}" class="wall${sc}" fill="${esc(T.color)}"/>`;
      else if (w.pts?.length > 1) o += `<polyline points="${pts(w.pts)}" data-k="walls" data-id="${w.id}" class="wallp${sc}" stroke="${esc(T.color)}" stroke-width="${wallThick(w)}"/>`;
    }
    if (v.vis.stairs) {
      for (const st of S.p.stairs) if (st.floor === v.floor) o += stairSvg(st, isSel('stairs', st.id), s);
    }
    // Fußbodenheizflächen (Muster mit Umriss beschnitten)
    if (v.vis.heizung) for (const hz of S.p.heats || []) if (hz.floor === v.floor && hz.poly?.length > 2) {
      const g = fbhPaths(hz), cid = 'fc_' + hz.id, conn = hz.conn || hz.poly[0];
      o += `<clipPath id="${cid}"><polygon points="${pts(hz.poly)}"/></clipPath><g clip-path="url(#${cid})"${dimOf('heizung') ? ' opacity=".35"' : ''}><polyline points="${pts(g.sup)}" class="fbs"/><polyline points="${pts(g.ret)}" class="fbr"/></g>`;
      o += `<polygon points="${pts(hz.poly)}" data-k="heats" data-id="${hz.id}" class="hz${isSel('heats', hz.id) ? ' sel' : ''}"/>`;
      const man = hz.manifold && find('items', hz.manifold);
      if (man) o += `<path d="M${conn[0]} ${conn[1]}L${man.x} ${man.y}" class="anb"/>`;
      o += `<circle cx="${conn[0]}" cy="${conn[1]}" r="${(5 / s).toFixed(4)}" class="fbc"/>`;
      const b = bbox(hz.poly); if (s * Math.min(b.w, b.h) > 50) { const st = fbhStats(hz, { vl: S.p.heat.vl, rl: S.p.heat.rl, manifold: man }); const c = labelPoint(hz.poly); o += txt(c[0], c[1] + px(26), `FBH ${FBH_PATTERNS[hz.pattern || 'meander']} VA ${num((hz.spacing || 0.15) * 100, 0)} · ${num(st.pipe, 0)} m · ${num(st.P, 0)} W`, 9.5, 'stl'); }
    }
    // Leitungen und Symbole
    for (const ln of S.p.lines) if (ln.floor === v.floor && v.vis[ln.layer]) {
      const L = layer(ln.layer);
      o += `<polyline points="${pts(ln.pts)}" data-k="lines" data-id="${ln.id}" class="ln l-${ln.layer}${dimOf(ln.layer)}${isSel('lines', ln.id) ? ' sel' : ''}" stroke="${L.color}"/>`;
      o += `<polyline points="${pts(ln.pts)}" data-k="lines" data-id="${ln.id}" class="lnhit"/>`;
      if (ln.showLabel && ln.label && ln.pts.length > 1) { const a = ln.pts[0], b = ln.pts[1]; o += txt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - px(8), ln.label, 10, 'll'); }
    }
    for (const it of S.p.items) if (it.floor === v.floor && v.vis[it.layer]) o += itemSvg(it, isSel('items', it.id), s, dimOf(it.layer));
    // Beschriftung
    if (v.vis.labels && v.vis.rooms) for (const r of S.p.rooms) if (r.floor === v.floor && r.poly.length > 2) {
      const c = labelPoint(r.poly), b = bbox(r.poly); const fs = clamp(Math.min(b.w, b.h) * s / 8, 7.5, 12);
      if (s * Math.min(b.w, b.h) < 28) continue;
      const sh = labelShow(r); const head = [sh.nr && r.nr, sh.name && r.name].filter(Boolean).join(' ');
      let lines = [];
      if (head) lines.push(head);
      if (sh.area) lines.push(`${num(roomGeoArea(r))} m²`);
      if (sh.level && r.level) lines.push(`Niveau ${sgn(r.level)}`);
      if (sh.height) lines.push(`h = ${num(r.height ?? floor(r.floor)?.height ?? 2.5)} m`);
      if (!lines.length) continue;
      o += lines.map((t, i) => txt(c[0], c[1] + px((i - (lines.length - 1) / 2) * fs * 1.2), t, i ? fs - 1 : fs, i ? 'rl2' : 'rl')).join('');
    }
    // Maße (per Kontextmenü ein-/ausblendbar)
    for (const kind of ['rooms', 'walls', 'lines', 'stairs']) for (const ob of S.p[kind]) if (ob.floor === v.floor && (ob.showDims || (isSel(kind, ob.id) && kind === 'rooms'))) o += dimsSvg(kind, ob);
    // Netzfehler (offene Enden, nicht angeschlossene Symbole) der sichtbaren Gewerke
    if (v.vis.issues) for (const L of NET_LAYERS) if (v.vis[L] && v.layer === L) for (const x of analyze(L).issues) if (x.floor === v.floor && x.p) o += `<circle cx="${x.p[0]}" cy="${x.p[1]}" r="${(9 / s).toFixed(4)}" class="iss"><title>${esc(x.msg)}</title></circle>`;
    // Auswahl-Griffe
    if (sel) {
      const ob = find(sel.kind, sel.id);
      if (ob && ob.floor === v.floor) {
        const r = 5 / s;
        if (sel.kind === 'stairs') stairCorners(ob).forEach((q, i) => o += `<rect x="${q[0] - r}" y="${q[1] - r}" width="${2 * r}" height="${2 * r}" class="hdl" data-h="c" data-i="${i}"/>`);
        const vp = ob.poly || ob.pts || null;
        if (vp) {
          vp.forEach((q, i) => o += `<rect x="${q[0] - r}" y="${q[1] - r}" width="${2 * r}" height="${2 * r}" class="hdl" data-h="v" data-i="${i}"/>`);
          const closed = !!ob.poly;
          for (let i = 0; i < vp.length - (closed ? 0 : 1); i++) { const a = vp[i], b = vp[(i + 1) % vp.length]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; o += `<circle cx="${m[0]}" cy="${m[1]}" r="${r * 0.8}" class="hdl mid" data-h="m" data-i="${i}"/>`; }
        }
      }
    }
    // Entwurf
    const d = v.draft;
    if (d) {
      if (d.type === 'rect' || d.type === 'stair') { const b = bbox([d.a, d.b]); o += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" class="draft"/>` + txt(b.x + b.w / 2, b.y - px(8), `${num(b.w)} × ${num(b.h)} m = ${num(b.w * b.h)} m²`, 11, 'dimt'); }
      if (d.type === 'poly' || d.type === 'line' || d.type === 'wall' || d.type === 'fbh') { const all = [...d.pts, v.cursor]; o += `<polyline points="${pts(all)}" class="draft${d.type === 'line' ? ' dl' : ''}" ${d.type === 'line' ? `stroke="${layer(v.layer).color}"` : ''}/>`; const last = d.pts[d.pts.length - 1]; if (last) o += txt((last[0] + v.cursor[0]) / 2, (last[1] + v.cursor[1]) / 2 - px(8), num(dist(last, v.cursor)) + ' m', 11, 'dimt'); if ((d.type === 'poly' || d.type === 'fbh') && d.pts.length > 2) o += txt(v.cursor[0] + px(12), v.cursor[1] + px(18), num(area(all)) + ' m²', 11, 'dimt'); }
    }
    if (v.measure?.a) { const b = v.measure.b || v.cursor; o += `<line x1="${v.measure.a[0]}" y1="${v.measure.a[1]}" x2="${b[0]}" y2="${b[1]}" class="meas"/>` + txt((v.measure.a[0] + b[0]) / 2, (v.measure.a[1] + b[1]) / 2 - px(8), num(dist(v.measure.a, b)) + ' m', 12, 'dimt'); }
    if (['rect', 'poly', 'wall', 'stair', 'line', 'symbol', 'measure', 'fbh'].includes(v.tool)) { const c = v.cursor, r = px(7); o += `<path d="M${c[0] - r} ${c[1]}H${c[0] + r}M${c[0]} ${c[1] - r}V${c[1] + r}" class="xh"/>`; }
    o += '</g>';
    // Maßstabsbalken
    const sb = s > 60 ? 1 : s > 20 ? 2 : 5; o += `<g class="scalebar" transform="translate(14,${H - 18})"><path d="M0 0h${sb * s}M0 -4v8M${sb * s} -4v8"/><text x="${sb * s / 2}" y="-6">${sb} m</text></g>`;
    svg.innerHTML = o;
    const f = floor(v.floor), selO = sel && find(sel.kind, sel.id);
    status.textContent = `${f?.name || ''} · Niveau FFB ${sgn(f?.level || 0)} · x ${num(v.cursor[0])} y ${num(v.cursor[1])} m · ${hintFor()}${selO && sel.kind === 'rooms' ? ` · Auswahl: ${selO.nr || ''} ${selO.name} ${num(roomGeoArea(selO))} m²` : ''}`;
  }
  function hintFor() {
    return { select: 'Klicken wählt aus, Ziehen verschiebt, Rechtsklick öffnet Optionen, Mausrad zoomt', pan: 'Ziehen verschiebt die Ansicht', rect: 'Rechteck aufziehen', poly: 'Ecken klicken, Doppelklick oder Enter schließt', wall: 'Wandpunkte klicken, Doppelklick beendet', stair: 'Treppe als Rechteck aufziehen', fbh: 'Heizfläche: Ecken klicken (Enter schließt) – oder Rechtsklick auf einen Raum', symbol: 'Klicken setzt das Symbol, Taste R dreht', line: 'Leitungspunkte klicken, Doppelklick beendet', measure: 'Zwei Punkte klicken' }[v.tool] || '';
  }
  const pts = p => p.map(q => q[0].toFixed(3) + ',' + q[1].toFixed(3)).join(' ');
  const txt = (x, y, t, size, cls) => `<text x="${x.toFixed(3)}" y="${y.toFixed(3)}" font-size="${(size / v.s).toFixed(4)}" class="${cls}">${esc(t)}</text>`;
  const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + num(Math.abs(n || 0));
  function stairSvg(st, sel, s) {
    // Rechteck x,y,w,l; dir = Laufrichtung n/s/e/w (Pfeil zeigt "hinauf" bzw. Laufrichtung)
    const { x, y, w, l } = st; const n = Math.max(1, st.steps || 1);
    let lines = ''; const horiz = st.dir === 'e' || st.dir === 'w';
    for (let i = 1; i < n; i++) { if (horiz) { const xx = x + w * i / n; lines += `M${xx} ${y}V${y + l}`; } else { const yy = y + l * i / n; lines += `M${x} ${yy}H${x + w}`; } }
    const cx = x + w / 2, cy = y + l / 2;
    const [ax, ay, bx, by] = { n: [cx, y + l * 0.9, cx, y + l * 0.1], s: [cx, y + l * 0.1, cx, y + l * 0.9], e: [x + w * 0.1, cy, x + w * 0.9, cy], w: [x + w * 0.9, cy, x + w * 0.1, cy] }[st.dir || 'n'];
    const up = (st.rise || 0) >= 0; const stg = Math.abs(st.rise || 0) / n * 100;
    return `<g data-k="stairs" data-id="${st.id}" class="stair${sel ? ' sel' : ''}"><rect x="${x}" y="${y}" width="${w}" height="${l}"/><path d="${lines}" class="steps"/><path d="M${ax} ${ay}L${bx} ${by}" class="arr" marker-end="url(#arr)"/></g>` +
      (s * Math.max(w, l) > 40 ? txt(cx, cy, `${up ? '↑' : '↓'} ${n} Stg. ${num(stg, 1)} cm`, 10, 'stl') : '') +
      (st.showLabel && st.name ? txt(cx, y - 10 / s, st.name, 10, 'll') : '');
  }
  function dimsSvg(kind, ob) {
    // Kantenlängen an jeder Seite; Treppe: Breite × Länge
    const s = v.s; let o = '';
    const edge = (a, b) => { const L = dist(a, b); if (L * s < 30) return; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; o += txt(m[0] + nx * 9 / s, m[1] + ny * 9 / s, num(L) + ' m', 10, 'dimt'); };
    if (kind === 'stairs') { o += txt(ob.x + ob.w / 2, ob.y - 9 / s, num(ob.w) + ' m', 10, 'dimt') + txt(ob.x - 9 / s, ob.y + ob.l / 2, num(ob.l) + ' m', 10, 'dimt'); return o; }
    const P = ob.poly || ob.pts; if (!P) return '';
    const closed = !!ob.poly; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) edge(P[i], P[(i + 1) % P.length]);
    if (kind === 'lines' || (kind === 'walls' && ob.pts)) { const L = polyLen(P); o += txt(P[0][0], P[0][1] - 14 / s, 'Σ ' + num(L) + ' m', 10, 'dimt'); }
    return o;
  }
  function itemSvg(it, sel, s, dim) {
    const sy = symbol(it.type), L = layer(it.layer), r = Math.max(0.14, 8 / s);
    if (sy.shape === 'window' || sy.shape === 'door') {
      // Öffnung: Breite aus Kennwert b, Tiefe = Wanddicke ca. 0,3 m
      const b = +(it.params?.b ?? sy.params?.find(p => p.k === 'b')?.def ?? 1), d = 0.3;
      let body = `<rect x="${-b / 2}" y="${-d / 2}" width="${b}" height="${d}" class="open"/>`;
      if (sy.shape === 'window') body += `<path d="M${-b / 2} 0H${b / 2}M${-b / 2} ${-0.05}H${b / 2}" class="opl"/>`;
      else body += `<path d="M${-b / 2} ${d / 2}L${-b / 2} ${d / 2 + b}A${b} ${b} 0 0 0 ${b / 2} ${d / 2}" class="opl"/>`;
      const lb = it.showLabel && it.label ? `<text y="${-d / 2 - 8 / s}" font-size="${(9 / s).toFixed(4)}" class="ll" transform="rotate(${-(it.rot || 0)})">${esc(it.label)}</text>` : '';
      return `<g transform="translate(${it.x},${it.y}) rotate(${it.rot || 0})" data-k="items" data-id="${it.id}" class="item opening${dim}${sel ? ' sel' : ''}">${body}${lb}</g>`;
    }
    const g = `transform="translate(${it.x},${it.y}) rotate(${it.rot || 0})"`;
    let body;
    if (sy.shape === 'rect') { const w = sy.w, d = sy.d; body = `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" class="sym" stroke="${L.color}"/>`; }
    else if (sy.shape === 'lamp') body = `<circle r="${r}" class="sym" stroke="${L.color}"/><path d="M${-r * 0.7} ${-r * 0.7}L${r * 0.7} ${r * 0.7}M${r * 0.7} ${-r * 0.7}L${-r * 0.7} ${r * 0.7}" stroke="${L.color}" class="sx"/>`;
    else body = `<circle r="${r}" class="sym" stroke="${L.color}"/>`;
    const label = sy.shape === 'lamp' ? '' : `<text font-size="${(Math.min(r * 0.9, 9 / s * 1.0)).toFixed(4)}" class="sg" fill="${L.color}" transform="rotate(${-(it.rot || 0)})">${esc(sy.glyph)}</text>`;
    const lb = it.showLabel && it.label ? `<text y="${r + 9 / s}" font-size="${(9 / s).toFixed(4)}" class="ll" transform="rotate(${-(it.rot || 0)})">${esc(it.label)}</text>` : '';
    return `<g ${g} data-k="items" data-id="${it.id}" class="item${dim}${sel ? ' sel' : ''}">${body}${label}${lb}</g>`;
  }
  function stairCorners(st) { return [[st.x, st.y], [st.x + st.w, st.y], [st.x + st.w, st.y + st.l], [st.x, st.y + st.l]]; }
  // Punkte anderer Wände, die genau auf p liegen (damit verbundene Wände beim Ziehen mitgehen)
  function joinedPts(ob, p) {
    const out = [];
    for (const w of S.p.walls) if (w.floor === ob.floor && w.pts && w !== ob) w.pts.forEach((q, i) => { if (dist(q, p) < 0.002) out.push([w.pts, i]); });
    return out;
  }

  // ---------- Interaktion ----------
  let drag = null; const ptrs = new Map();
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))); }, { passive: false });
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('pointerdown', e => {
    svg.focus({ preventScroll: true });
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    svg.setPointerCapture(e.pointerId);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]), s0: v.s, ox: v.ox, oy: v.oy, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; v.draft = v.draft?.type === 'rect' || v.draft?.type === 'stair' ? null : v.draft; return; }
    const w = toW(e.clientX, e.clientY);
    if (e.button === 2) { drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: v.ox, oy: v.oy, ctx: { el: e.target, w } }; return; }
    if (e.button === 1 || v.tool === 'pan' || window.__space) { drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: v.ox, oy: v.oy }; return; }
    const p = snapPt(w, v.draft?.pts?.[v.draft.pts.length - 1]);
    const tool = v.tool;
    if (tool === 'select') {
      const hdl = e.target.closest('.hdl');
      if (hdl && S.sel) {
        const ob = find(S.sel.kind, S.sel.id); if (!ob || !editable(S.sel.kind, ob)) return lockedMsg();
        const arr = ob.poly || ob.pts || null;
        const i = +hdl.dataset.i;
        if (hdl.dataset.h === 'c') { const c = stairCorners(ob); beginLive('Treppe ändern'); drag = { type: 'corner', ob, fixed: c[(i + 2) % 4] }; return; }
        if (hdl.dataset.h === 'm') { commit('Punkt einfügen', () => { const a = arr[i], b = arr[(i + 1) % arr.length]; arr.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }); return; }
        beginLive('Punkt verschieben'); drag = { type: 'vertex', arr, i, joined: S.sel.kind === 'walls' && ob.pts ? joinedPts(ob, arr[i]) : [] }; return;
      }
      const t = e.target.closest('[data-k]');
      if (t) {
        const kind = t.dataset.k, id = t.dataset.id, ob = find(kind, id);
        select({ kind, id }); draw();
        if (ob && editable(kind, ob)) { beginLive('Verschieben'); drag = { type: 'move', kind, ob, start: w, orig: JSON.stringify(ob), moved: false }; }
        else drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: v.ox, oy: v.oy, click: true };
        return;
      }
      select(null); drag = { type: 'pan', x: e.clientX, y: e.clientY, ox: v.ox, oy: v.oy }; draw(); return;
    }
    if (tool === 'rect' || tool === 'stair') { v.draft = { type: tool, a: p, b: p }; drag = { type: 'draft' }; draw(); return; }
    if (tool === 'poly' || tool === 'line' || tool === 'wall' || tool === 'fbh') {
      if (e.detail >= 2 && v.draft) return; // Doppelklick behandelt dblclick
      if (tool === 'line' && (v.layer === 'arch' || !v.lineType)) return toast('Für Leitungen oben ein Gewerk und einen Leitungstyp wählen');
      v.draft ||= { type: tool, pts: [] };
      const last = v.draft.pts[v.draft.pts.length - 1];
      if (!last || dist(last, p) > 1e-3) v.draft.pts.push(p);
      if ((tool === 'poly' || tool === 'fbh') && v.draft.pts.length > 3 && dist(v.draft.pts[0], p) < 8 / v.s) { v.draft.pts.pop(); finishDraft(); }
      draw(); return;
    }
    if (tool === 'symbol') {
      const syms = symbolsFor(v.layer); if (!syms.length) return toast('Für diese Ebene gibt es noch keine Symbole – „weitere …“ legt eines an');
      const type = v.sym || syms[0].id; const room = roomAt(v.floor, p); const sy = symbol(type);
      const it = { id: uid('i'), floor: v.floor, layer: v.layer, type, x: p[0], y: p[1], rot: v.rot || 0, room: room?.id || null, label: '', params: Object.fromEntries((sy.params || []).map(q => [q.k, q.def])) };
      if (v.layer !== 'arch') { it.z = v.layer === 'strom' && sy.shape === 'lamp' ? 0 : 0.3; it.zRef = sy.shape === 'lamp' ? 'decke' : 'boden'; }
      commit('Symbol setzen', P => P.items.push(it)); select({ kind: 'items', id: it.id }); return;
    }
    if (tool === 'measure') { if (!v.measure || v.measure.b) v.measure = { a: p }; else v.measure.b = p; draw(); return; }
  });
  svg.addEventListener('pointermove', e => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    const w = toW(e.clientX, e.clientY);
    v.cursor = ['select', 'pan'].includes(v.tool) ? w : snapPt(w, v.draft?.pts?.[v.draft.pts.length - 1] || v.measure?.a);
    if (!drag) {
      // Hover-Hinweis für Räume
      if (v.tool !== 'select') draw(); else { status.dataset.x = 1; draw(); }
      return;
    }
    if (drag.type === 'pinch' && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const f = d / drag.d0; const r = svg.getBoundingClientRect(); const cx = drag.c[0] - r.left, cy = drag.c[1] - r.top; const ns = clamp(drag.s0 * f, 3, 600); v.ox = cx - (cx - drag.ox) * ns / drag.s0; v.oy = cy - (cy - drag.oy) * ns / drag.s0; v.s = ns; draw(); return; }
    if (drag.type === 'pan') { v.touched = true; v.ox = drag.ox + e.clientX - drag.x; v.oy = drag.oy + e.clientY - drag.y; draw(); return; }
    if (drag.type === 'draft') { v.draft.b = v.cursor; draw(); return; }
    if (drag.type === 'vertex') { const p = snapPt(w); live(() => { drag.arr[drag.i] = p; for (const [a, i] of drag.joined) a[i] = [...p]; }); return; }
    if (drag.type === 'corner') { const p = snapPt(w), f = drag.fixed; live(() => { const ob = drag.ob; ob.x = Math.min(p[0], f[0]); ob.y = Math.min(p[1], f[1]); ob.w = Math.max(0.1, Math.abs(p[0] - f[0])); ob.l = Math.max(0.1, Math.abs(p[1] - f[1])); }); return; }
    if (drag.type === 'move') {
      let dx = w[0] - drag.start[0], dy = w[1] - drag.start[1];
      if (v.snap) { dx = Math.round(dx / 0.05) * 0.05; dy = Math.round(dy / 0.05) * 0.05; }
      if (!drag.moved && Math.hypot(dx, dy) * v.s < 3) return;
      drag.moved = true; const o0 = JSON.parse(drag.orig);
      live(() => moveObj(drag.kind, drag.ob, o0, dx, dy));
    }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (!drag) return; const d = drag; drag = null;
    if (d.type === 'pinch') return;
    if (d.type === 'pan' && d.ctx) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) openCtx(e, d.ctx); return; }
    if (d.type === 'vertex' || d.type === 'corner') { endLive(true); return; }
    if (d.type === 'move') { endLive(d.moved); if (d.moved && d.kind === 'items') { const ob = d.ob; const r = roomAt(ob.floor, [ob.x, ob.y]); ob.room = r?.id || null; } return; }
    if (d.type === 'draft') {
      const dr = v.draft; v.draft = null; const b = bbox([dr.a, dr.b]);
      if (b.w < 0.1 || b.h < 0.1) { draw(); return; }
      if (dr.type === 'rect') newRoom([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]);
      else { const horiz = b.w > b.h; const len = horiz ? b.w : b.h; const steps = Math.max(1, Math.round(len / 0.27) + 1); const st = { id: uid('s'), floor: v.floor, x: b.x, y: b.y, w: b.w, l: b.h, dir: horiz ? 'e' : 'n', steps, rise: +(steps * 0.18).toFixed(2), name: steps <= 4 ? 'Stufen' : 'Treppe', toFloor: null }; commit('Treppe anlegen', P => P.stairs.push(st)); select({ kind: 'stairs', id: st.id }); }
    }
  };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('dblclick', e => {
    if (v.draft && v.draft.pts) { finishDraft(); return; }
    const hdl = e.target.closest('.hdl[data-h="v"]');
    if (hdl && S.sel) { delVertex(S.sel.kind, find(S.sel.kind, S.sel.id), +hdl.dataset.i); return; }
    if (v.tool === 'select' && e.target.closest('[data-k]')) window.dispatchEvent(new CustomEvent('hp:open-props'));
  });
  svg.addEventListener('pointerleave', () => { if (!drag) draw(); });
  svg.addEventListener('keydown', e => {
    if (e.target !== svg) return;
    const k = e.key;
    if (k === 'Escape') { if (v.draft) { v.draft = null; draw(); } else if (v.measure) { v.measure = null; draw(); } else { select(null); draw(); } return; }
    if (k === 'Enter' && v.draft?.pts) { finishDraft(); return; }
    if (k === 'Backspace' && v.draft?.pts?.length) { e.preventDefault(); v.draft.pts.pop(); draw(); return; }
    if ((k === 'Delete' || k === 'Backspace') && S.sel) { e.preventDefault(); delSel(); return; }
    if (k === ' ') { window.__space = true; e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((k === 'r' || k === 'R') && (v.tool === 'select' || v.tool === 'symbol')) { if (v.tool === 'select' && S.sel?.kind === 'items') { const it = find('items', S.sel.id); commit('Drehen', () => it.rot = ((it.rot || 0) + 90) % 360); return; } if (v.tool === 'select' && S.sel?.kind === 'stairs') { const st = find('stairs', S.sel.id); commit('Laufrichtung', () => st.dir = { n: 'e', e: 's', s: 'w', w: 'n' }[st.dir || 'n']); return; } if (v.tool === 'symbol') { v.rot = ((v.rot || 0) + 90) % 360; toast('Drehung ' + v.rot + '°'); return; } }
    if (k === 'f' || k === 'F') { fit(); return; }
    if (k === '+') { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25); return; }
    if (k === '-') { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8); return; }
    const t = TOOLS.find(t => t.key.toLowerCase() === k.toLowerCase()); if (t) setTool(t.id);
  });
  svg.addEventListener('keyup', e => { if (e.key === ' ') window.__space = false; });

  function editable(kind, ob) {
    if (kind === 'items' || kind === 'lines' || kind === 'heats') return v.layer === ob.layer;
    return v.layer === 'arch';
  }
  let lockT = 0; function lockedMsg() { if (Date.now() - lockT > 3000) { toast('Gesperrt: zum Bearbeiten oben die passende Ebene wählen (Grundriss bzw. Gewerk)'); lockT = Date.now(); } }
  function moveObj(kind, ob, o0, dx, dy) {
    const mv = p => [+(p[0] + dx).toFixed(3), +(p[1] + dy).toFixed(3)];
    if (o0.poly) { ob.poly = o0.poly.map(mv); if (o0.conn) ob.conn = mv(o0.conn); }
    else if (o0.pts) ob.pts = o0.pts.map(mv);
    else if (kind === 'items') { ob.x = +(o0.x + dx).toFixed(3); ob.y = +(o0.y + dy).toFixed(3); }
    else if (kind === 'stairs') { ob.x = +(o0.x + dx).toFixed(3); ob.y = +(o0.y + dy).toFixed(3); }
  }
  function newHeat(poly, room) {
    const P0 = poly.map(p => p.map(c => +c.toFixed(3)));
    const man = S.p.items.filter(i => i.floor === v.floor && i.type === 'fbh').sort((a, b) => dist([a.x, a.y], P0[0]) - dist([b.x, b.y], P0[0]))[0];
    const hz = { id: uid('fb'), floor: v.floor, layer: 'heizung', poly: P0, pattern: 'meander', spacing: 0.15, edge: 0.1, dir: 'auto', pipe: 'fbhrohr', manifold: man?.id || null, room: room?.id || roomAt(v.floor, labelPoint(P0))?.id || null };
    hz.conn = nearestOnPoly(man ? [man.x, man.y] : P0[0], P0);
    commit('Fußbodenheizung anlegen', Q => Q.heats.push(hz)); select({ kind: 'heats', id: hz.id });
    window.dispatchEvent(new CustomEvent('hp:open-props'));
  }
  function delVertex(kind, ob, i) {
    const arr = ob?.poly || ob?.pts; if (!arr) return;
    if (!editable(kind, ob)) return lockedMsg();
    if (arr.length <= (ob.poly ? 3 : 2)) return toast('Mindestens ' + (ob.poly ? 3 : 2) + ' Punkte nötig');
    commit('Griff löschen', () => arr.splice(i, 1));
  }
  // ---------- Kontextmenü (Rechtsklick ohne Ziehen) ----------
  function openCtx(e, { el, w }) {
    const t = el.closest?.('[data-k]') || (el.closest?.('.hdl') && S.sel ? { dataset: { k: S.sel.kind, id: S.sel.id } } : null);
    if (!t) return;
    const kind = t.dataset.k, id = t.dataset.id, ob = find(kind, id); if (!ob) return;
    select({ kind, id }); draw();
    const ed = editable(kind, ob), arr = ob.poly || ob.pts;
    const items = [];
    if (kind !== 'items') items.push({ label: 'Maße einblenden', check: !!ob.showDims, on: () => commit(ob.showDims ? 'Maße aus' : 'Maße ein', () => ob.showDims = !ob.showDims) });
    if (arr) {
      const closed = !!ob.poly; let bi = 0, bd = Infinity, vi = 0, vd = Infinity;
      for (let i = 0; i < arr.length - (closed ? 0 : 1); i++) { const d = segDist(w, arr[i], arr[(i + 1) % arr.length]); if (d < bd) { bd = d; bi = i; } }
      arr.forEach((q, i) => { const d = dist(q, w); if (d < vd) { vd = d; vi = i; } });
      items.push({ label: 'Griff hinzufügen', disabled: !ed, on: () => commit('Griff hinzufügen', () => { const a = arr[bi], b = arr[(bi + 1) % arr.length]; arr.splice(bi + 1, 0, projOn(w, a, b)); }) });
      items.push({ label: 'Griff löschen (nächster Punkt)', disabled: !ed || arr.length <= (closed ? 3 : 2), on: () => delVertex(kind, ob, vi) });
    }
    items.push({ label: 'Beschriftung bearbeiten …', disabled: kind === 'walls', on: () => labelDialog(kind, ob) });
    if (kind === 'items' || kind === 'stairs') items.push({ label: kind === 'items' ? 'Drehen 90°' : 'Laufrichtung drehen', disabled: !ed, on: () => commit('Drehen', () => { if (kind === 'items') ob.rot = ((ob.rot || 0) + 90) % 360; else ob.dir = { n: 'e', e: 's', s: 'w', w: 'n' }[ob.dir || 'n']; }) });
    if (kind === 'walls') items.push({ label: 'Wandtyp bearbeiten …', on: () => wallTypeDialog(wallType(ob.type)) });
    if (kind === 'rooms' && v.layer === 'heizung') items.push({ label: 'Fußbodenheizung für diesen Raum', on: () => newHeat(ob.poly, ob) });
    if (kind === 'heats') {
      items.push({ label: 'Anschluss hierher setzen', disabled: !ed, on: () => commit('FBH-Anschluss', () => ob.conn = nearestOnPoly(w, ob.poly)) });
      items.push({ label: 'Muster: ' + Object.values(FBH_PATTERNS).join(' / ') + ' wechseln', disabled: !ed, on: () => commit('FBH-Muster', () => ob.pattern = ob.pattern === 'snail' ? 'meander' : 'snail') });
    }
    items.push({ sep: true }, { label: 'Eigenschaften', on: () => window.dispatchEvent(new CustomEvent('hp:open-props')) }, { label: 'Löschen', danger: true, disabled: !ed, on: delSel });
    if (!ed) items.unshift({ label: 'Gesperrt: Ebene „' + layer(ob.layer && kind !== 'rooms' ? ob.layer : 'arch').short + '“ wählen', disabled: true });
    contextMenu(e.clientX, e.clientY, items);
  }
  const projOn = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1; const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L, 0.02, 0.98); return [+(a[0] + t * dx).toFixed(3), +(a[1] + t * dy).toFixed(3)]; };
  function delSel() {
    const { kind, id } = S.sel; const ob = find(kind, id); if (!ob) return;
    if (!editable(kind, ob)) return lockedMsg();
    commit('Löschen', P => { P[kind] = P[kind].filter(o => o.id !== id); if (kind === 'rooms') for (const t of P.tasks) t.rooms = (t.rooms || []).filter(r => r !== id); });
    select(null);
  }
  function newRoom(poly) {
    const n = S.p.rooms.filter(r => r.floor === v.floor).length + 1;
    const fi = S.p.floors.findIndex(f => f.id === v.floor);
    const r = { id: uid('r'), nr: `${fi}.${String(50 + n).padStart(2, '0')}`, name: 'Neuer Raum', floor: v.floor, poly: poly.map(p => p.map(c => +c.toFixed(3))), category: 'wohn', unit: '', factor: 1, parts: [], level: 0, note: '', height: null };
    commit('Raum anlegen', P => P.rooms.push(r)); select({ kind: 'rooms', id: r.id });
    window.dispatchEvent(new CustomEvent('hp:open-props'));
  }
  function finishDraft() {
    const d = v.draft; v.draft = null; if (!d) return;
    const P = d.pts;
    if (d.type === 'poly' && P.length >= 3) newRoom(P);
    else if (d.type === 'fbh' && P.length >= 3) newHeat(P);
    else if (d.type === 'line' && P.length >= 2) { const room = roomAt(v.floor, P[0]); const ln = { id: uid('l'), floor: v.floor, layer: v.layer, type: v.lineType, pts: P, reserve: 0.1, room: room?.id || null, z: 0, zRef: 'boden' }; commit('Leitung zeichnen', Q => Q.lines.push(ln)); select({ kind: 'lines', id: ln.id }); }
    else if (d.type === 'wall' && P.length >= 2) { const wl = { id: uid('w'), floor: v.floor, pts: P, type: v.wallType || 'wt_neubau' }; commit('Wand zeichnen', Q => Q.walls.push(wl)); select({ kind: 'walls', id: wl.id }); }
    draw();
  }

  const off = on(what => { if (what === 'save') return; if (S.p && !floor(v.floor) && S.p.floors[0]) { v.floor = S.p.floors[0].id; api.setParams({ floor: v.floor }); v.fitted = false; v.touched = false; buildToolbar(); } if (what === 'all' || what === 'proj') buildToolbar(); draw(); });
  let lastW = 0, lastH = 0;
  const ro = new ResizeObserver(() => { const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return; if (!v.touched) fit(); else if (lastW) { v.ox += (W - lastW) / 2; v.oy += (H - lastH) / 2; draw(); } else draw(); lastW = W; lastH = H; }); ro.observe(svg);
  buildToolbar();
  const onShift = e => { window.__shift = e.shiftKey; }; window.addEventListener('keydown', onShift); window.addEventListener('keyup', onShift);
  return {
    update: () => draw(), shown: () => draw(),
    setParams: p => { if (p.floor) v.floor = p.floor; if (p.layer) { v.layer = p.layer; v.vis[p.layer] = true; } if (p.focus) focusOn(p.focus); buildToolbar(); draw(); },
    destroy: () => { off(); ro.disconnect(); window.removeEventListener('keydown', onShift); window.removeEventListener('keyup', onShift); },
    focusOn, floor: () => v.floor,
  };
  function focusOn(ref) {
    const ob = find(ref.kind, ref.id); if (!ob) return;
    if (ob.floor && ob.floor !== v.floor) { v.floor = ob.floor; buildToolbar(); }
    const p = ob.poly || ob.pts || [[ob.x, ob.y], [ob.x + (ob.w || 0), ob.y + (ob.l || 0)]];
    const b = bbox(p); const W = svg.clientWidth || 600, H = svg.clientHeight || 400;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2; v.s = clamp(Math.min(W / (b.w + 6), H / (b.h + 6)), 10, 120); v.ox = W / 2 - cx * v.s; v.oy = H / 2 - cy * v.s; v.fitted = true; draw();
  }
}
export function wallPoly(w) { // Altformat a/b (nur noch für Import)
  const [ax, ay] = w.a, [bx, by] = w.b; const L = Math.hypot(bx - ax, by - ay) || 1; const t = (w.t || 0.115) / 2; const nx = -(by - ay) / L * t, ny = (bx - ax) / L * t; return [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]; }
