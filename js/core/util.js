// Allgemeine Hilfsfunktionen
export const uid = (p = 'id') => p + Math.random().toString(36).slice(2, 9);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = {};
export const num = (v, d = 2) => (nf[d] ||= new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })).format(+v || 0);
export const eur = v => num(v, 2) + ' €';
export const parseNum = s => { if (typeof s === 'number') return s; const t = String(s).trim().replace(/\s/g, ''); const n = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(n) ? 0 : n; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const clone = o => JSON.parse(JSON.stringify(o));

// Geometrie (Meter, y nach unten)
export function area(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; }
export function perimeter(poly) { let s = 0; for (let i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]); return s; }
export function centroid(poly) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; const f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f; }
  if (Math.abs(a) < 1e-9) return poly[0] || [0, 0];
  return [cx / (3 * a), cy / (3 * a)];
}
export function labelPoint(poly) { // Punkt sicher innerhalb (für L-Formen)
  const c = centroid(poly); if (inside(c, poly)) return c;
  const b = bbox(poly); let best = c, bd = -1;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const p = [b.x + b.w * i / 12, b.y + b.h * j / 12]; if (!inside(p, poly)) continue; const d = edgeDist(p, poly); if (d > bd) { bd = d; best = p; } }
  return best;
}
export function bbox(pts) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
export function inside([x, y], poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; const l = dx * dx + dy * dy; let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = clamp(t, 0, 1); return dist(p, [a[0] + t * dx, a[1] + t * dy]); }
export function edgeDist(p, poly) { let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length])); return d; }
export function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }

// Sicherer Rechenausdruck-Parser für Teilflächen: + - * / ( ) und Zahlen (Komma oder Punkt)
export function evalExpr(src) {
  const s = String(src || '').replace(/,/g, '.').replace(/\s+/g, '').replace(/[x×]/gi, '*');
  let i = 0;
  const peek = () => s[i];
  function num_() { const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i)); if (!m) throw new Error('Zahl erwartet'); i += m[0].length; return parseFloat(m[0]); }
  function fac() { if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error(') fehlt'); i++; return v; } if (peek() === '-') { i++; return -fac(); } if (peek() === '+') { i++; return fac(); } return num_(); }
  function term() { let v = fac(); while (peek() === '*' || peek() === '/') { const o = s[i++]; const r = fac(); v = o === '*' ? v * r : v / r; } return v; }
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
  if (!s) return 0;
  const v = expr(); if (i < s.length) throw new Error('Unerwartetes Zeichen'); return v;
}
export function safeExpr(src) { try { return evalExpr(src); } catch { return NaN; } }

// Datum (lokal, ohne UTC-Verschiebung)
export const pad = n => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const parseDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const fmtDate = s => { if (!s) return ''; const d = parseDate(s); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const dayDiff = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
// Arbeitstage: Dauer in Arbeitstagen (Mo–Fr) ab Start -> Endedatum (inklusive)
export function endDate(start, dur) { let d = parseDate(start); let n = Math.max(1, Math.round(dur)); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); n--; while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; } return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function nextWorkday(s) { let d = parseDate(s); d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? e.style.setProperty(sk, sv) : (e.style[sk] = sv); }
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(k));
  return e;
}
