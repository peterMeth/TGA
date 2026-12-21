// Modaler Dialog (Formular) und Kontextmenü
import { h, parseNum } from './util.js';

// fields: [{ k, label, type: 'text'|'num'|'select'|'color'|'check'|'textarea'|'info'|'head', value, opts:[[v,n]], unit, list:[..], ph, show }]
// Ergebnis: Promise mit Objekt { k: Wert } oder null bei Abbruch
export function dialog(title, fields, { ok = 'Übernehmen', note, extra } = {}) {
  return new Promise(resolve => {
    const prev = document.activeElement;
    const ctrls = {};
    const rows = fields.map(f => {
      if (f.type === 'head') return h('h4', { class: 'dlgh', text: f.label });
      if (f.type === 'info') return h('div', { class: 'f dlginfo' }, h('span', { text: f.label }), h('b', { text: f.value ?? '' }));
      let c;
      if (f.type === 'select') c = h('select', {}, ...f.opts.map(([v, n]) => h('option', { value: v, selected: String(v) === String(f.value ?? '') ? 'selected' : null }, n)));
      else if (f.type === 'check') c = h('input', { type: 'checkbox', checked: f.value ? 'checked' : null });
      else if (f.type === 'color') c = h('input', { type: 'color', value: f.value || '#666666' });
      else if (f.type === 'textarea') c = h('textarea', { rows: f.rows || 3, placeholder: f.ph || '' }, f.value ?? '');
      else if (f.type === 'num') c = h('input', { type: 'text', inputmode: 'decimal', class: 'num', value: f.value == null || f.value === '' ? '' : String(+(+f.value).toFixed(f.d ?? 4)).replace('.', ','), placeholder: f.ph || '' });
      else {
        c = h('input', { type: 'text', value: f.value ?? '', placeholder: f.ph || '' });
        if (f.list) { const id = 'dl' + Math.random().toString(36).slice(2, 8); c.setAttribute('list', id); ctrls['__dl' + f.k] = h('datalist', { id }, ...f.list.map(x => h('option', { value: x }))); }
      }
      ctrls[f.k] = { c, f };
      const lab = f.type === 'check'
        ? h('label', { class: 'f chk' }, c, h('span', { text: f.label }))
        : h('label', { class: 'f' }, h('span', { text: f.label + (f.unit ? ` (${f.unit})` : '') }), c);
      if (f.show) lab.append(f.show);
      if (ctrls['__dl' + f.k]) lab.append(ctrls['__dl' + f.k]);
      return lab;
    });
    const read = () => {
      const o = {};
      for (const [k, { c, f }] of Object.entries(ctrls)) {
        if (k.startsWith('__dl')) continue;
        if (f.type === 'check') o[k] = c.checked;
        else if (f.type === 'num') o[k] = c.value.trim() === '' ? null : parseNum(c.value);
        else o[k] = c.value;
      }
      return o;
    };
    const close = v => { bg.remove(); document.removeEventListener('keydown', key, true); prev?.focus?.(); resolve(v); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
    const form = h('form', { class: 'dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onsubmit: e => { e.preventDefault(); close(read()); } },
      h('h3', { text: title }),
      note ? h('p', { class: 'muted', text: note }) : null,
      h('div', { class: 'dlgb' }, ...rows),
      extra || null,
      h('div', { class: 'row dlgf' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => close(null), text: 'Abbrechen' }), h('button', { type: 'submit', class: 'btn', text: ok })));
    const bg = h('div', { class: 'dlgbg', onpointerdown: e => { if (e.target === bg) close(null); } }, form);
    document.body.append(bg); document.addEventListener('keydown', key, true);
    setTimeout(() => form.querySelector('input,select,textarea')?.focus(), 0);
  });
}

// Kontextmenü an Bildschirmposition; items: [{ label, on, disabled, sep, check }]
let openMenu = null;
export function contextMenu(x, y, items) {
  closeMenu();
  const m = h('div', { class: 'cmenu', role: 'menu' }, ...items.map(it => it.sep ? h('hr') :
    h('button', { role: 'menuitem', class: it.danger ? 'danger' : '', disabled: it.disabled ? 'disabled' : null, onclick: () => { closeMenu(); it.on?.(); } },
      h('span', { class: 'ck', text: it.check == null ? '' : it.check ? '✓' : '' }), it.label)));
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 4) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
  const away = e => { if (!m.contains(e.target)) closeMenu(); };
  const key = e => { if (e.key === 'Escape') closeMenu(); };
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', key, true); }, 0);
  openMenu = { m, off: () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true); } };
  m.querySelector('button:not([disabled])')?.focus();
  return m;
}
export function closeMenu() { if (openMenu) { openMenu.off(); openMenu.m.remove(); openMenu = null; } }
