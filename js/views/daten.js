// Speichern, Export und Import
import { h, esc, num, eur, parseNum, uid, fmtDate, today, addDays, dayDiff, parseDate, endDate, safeExpr, area, clone } from '../core/util.js';
import { S, on, commit, select, find, floor, roomGeoArea, roomPartsArea, roomCountArea, areaTotals, drawingRows, manualRows, allBomRows, schedule, taskCosts, costSummary, toast, saveNow, setProject, localLoad, manualRowQty } from '../core/store.js';
import { LAYERS, layer, SYMBOLS, symbol, LINE_TYPES, CATEGORIES, STATUS, BOM_STATUS } from '../data/stammdaten.js';
import { openPanel, panelsOf, focusPanel, instance } from '../core/wm.js';
import { view, inp, numIn, selIn, layerOpts, roomName, lchip, btn, openRoom, showInPlan, copy, kpi } from './common.js';
import { buildSample } from '../data/beispiel.js';
import { buildMusterhaus } from '../data/musterhaus.js';
import { F, saveAs, saveFile, openFile, openProjectData, fileText, download, newProject } from '../core/datei.js';
import { C, configure, signIn, signUp, signOut, loggedIn, cloudSave, cloudList, cloudLoad, cloudDelete, setAuto } from '../core/cloud.js';

export function createData(root) {
  let list = null, pw = '';
  const vw = view(root, el => {
    // ---------- Projekt ----------
    el.append(h('h3', { text: 'Projekt: ' + (S.p.name || '') }), h('div', { class: 'row' },
      btn('Neues Projekt …', async () => { if (await newProject(false) && loggedIn()) cloudSave(); }),
      btn('Kopie als neues Projekt …', async () => { if (await newProject(true) && loggedIn()) cloudSave(); }, 'ghost')));
    // ---------- Projektdatei ----------
    const fsa = typeof window.showSaveFilePicker === 'function';
    el.append(h('h3', { text: 'Projektdatei (JSON)' }),
      h('p', { class: 'muted', text: 'Die Projektdatei enthält das ganze Projekt und die Ansicht (Fensteraufteilung, Plan-Ausschnitte, sichtbare Ebenen). ' + (fsa ? 'Nach „Speichern unter …“ bleibt die Datei verknüpft und wird bei jeder Änderung automatisch aktualisiert (Strg+S speichert sofort).' : 'Dieser Browser kann Dateien nicht direkt überschreiben – „Speichern“ lädt jeweils eine neue Datei herunter. Chrome oder Edge können die Datei direkt aktualisieren.') }),
      h('p', { text: F.name ? `Verknüpfte Datei: ${F.name}${F.handle ? (F.dirty ? ' – ungespeicherte Änderungen' : ' – gespeichert' + (F.last ? ' ' + F.last.toLocaleTimeString('de-DE') : '')) : ''}` : 'Keine Datei verknüpft. Zwischenstand liegt im Browser-Speicher.' }),
      h('div', { class: 'row' }, btn('Öffnen …', openFile, 'ghost'), btn('Speichern', saveFile), btn('Speichern unter …', saveAs, 'ghost'),
        F.handle ? h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: F.auto ? 'checked' : null, onchange: e => { F.auto = e.target.checked; } }), ' automatisch speichern') : null));

    // ---------- Supabase ----------
    el.append(h('h3', { text: 'Online-Speicher (Supabase)' }));
    el.append(h('p', { class: 'muted', text: 'Einmalig: in Supabase ein Projekt anlegen, im SQL-Editor die Datei supabase/schema.sql ausführen, dann hier Projekt-URL und Publishable-Schlüssel (sb_publishable_…) eintragen (Project Settings → API Keys). Den „service_role“-Schlüssel nie eintragen. Danach mit E-Mail und Passwort anmelden; jeder sieht nur seine eigenen Projekte.' }));
    el.append(h('div', { class: 'grid2' },
      h('label', { class: 'f' }, h('span', { text: 'Projekt-URL' }), inp(C.url, v => configure(v, C.key), { ph: 'https://xxxx.supabase.co' })),
      h('label', { class: 'f' }, h('span', { text: 'anon public key' }), inp(C.key, v => configure(C.url, v), { ph: 'eyJ…' }))));
    if (!loggedIn()) {
      const em = h('input', { type: 'email', value: C.email || '', placeholder: 'E-Mail', 'aria-label': 'E-Mail', autocomplete: 'username' });
      const pwi = h('input', { type: 'password', value: pw, placeholder: 'Passwort', 'aria-label': 'Passwort', autocomplete: 'current-password', oninput: e => pw = e.target.value });
      el.append(h('div', { class: 'grid2' }, h('label', { class: 'f' }, h('span', { text: 'E-Mail' }), em), h('label', { class: 'f' }, h('span', { text: 'Passwort' }), pwi)),
        h('div', { class: 'row' }, btn('Anmelden', async () => { if (await signIn(em.value.trim(), pwi.value)) { pw = ''; toast('Bei Supabase angemeldet'); } }), btn('Konto anlegen', async () => { await signUp(em.value.trim(), pwi.value); }, 'ghost')));
    } else {
      el.append(h('p', { text: `Angemeldet als ${C.session.user || C.email}. Status: ${C.state}${C.lastSync ? ' (' + C.lastSync.toLocaleTimeString('de-DE') + ')' : ''}` }),
        h('div', { class: 'row' }, btn('Jetzt online speichern', cloudSave), btn('Als neues Projekt online …', async () => { if (await newProject(true)) cloudSave(); }, 'ghost'), btn('Meine Projekte …', async () => { try { list = await cloudList(); } catch (e) { toast(e.message); } vw.update(); }, 'ghost'),
          h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: C.auto ? 'checked' : null, onchange: e => setAuto(e.target.checked) }), ' automatisch online speichern'), btn('Abmelden', () => { signOut(); list = null; }, 'ghost')));
      if (list) el.append(list.length ? h('table', { class: 'tbl compact' }, h('tbody', {}, ...list.map(x => h('tr', { class: x.id === S.p.id ? 'on' : '' }, h('td', { text: x.name }), h('td', { text: new Date(x.updated_at).toLocaleString('de-DE') }),
        h('td', {}, btn('Öffnen', async () => { try { await cloudLoad(x.id); } catch (e) { toast(e.message); } }, 'ghost'), x.id !== S.p.id ? btn('Löschen', async () => { if (confirm(`Projekt „${x.name}“ online löschen?`)) { await cloudDelete(x.id); list = await cloudList(); vw.update(); } }, 'ghost danger') : null))))) : h('p', { class: 'muted', text: 'Noch keine Projekte online.' }));
    }
    if (C.note) el.append(h('p', { class: C.state === 'Fehler' ? 'warn' : 'muted', text: C.note }));

    // ---------- Browser / Austausch ----------
    el.append(h('h3', { text: 'Browser-Speicher und Austausch' }), h('p', { class: 'muted', text: 'Zusätzlich wird immer automatisch im Browser gespeichert (Status: ' + S.saveState + ').' }));
    const ta = h('textarea', { rows: 5, class: 'mono', placeholder: 'Projektdatei (JSON) hier einfügen …', 'aria-label': 'Projekt-JSON' });
    el.append(h('div', { class: 'row' }, btn('Projektdatei in Zwischenablage', () => navigator.clipboard?.writeText(fileText()).then(() => toast('In die Zwischenablage kopiert'), () => { ta.value = fileText(); toast('Kopieren nicht erlaubt – Text unten markieren und kopieren'); }), 'ghost')),
      ta, h('div', { class: 'row' }, btn('Eingefügten Text öffnen', () => { try { openProjectData(JSON.parse(ta.value)); } catch (e) { toast('Ungültige Projektdatei'); } }, 'ghost')));
    el.append(h('h3', { text: 'Beispielprojekte' }), h('p', { class: 'muted', text: 'Ersetzt das geöffnete Projekt (vorher speichern!). Rückgängig ist mit Strg+Z möglich.' }),
      h('div', { class: 'row' },
        btn('Musterhaus (EFH-Neubau) laden', () => loadExample(buildMusterhaus()), 'ghost'),
        btn('Bestandsumbau (Plan 1282) laden', async () => { const s = await buildSample(); s.meta.start = s.tasks[0].start; loadExample(s); }, 'ghost')));
  });
  // Speicher-Status (Datei, Supabase) live nachführen, solange nicht getippt wird
  const off = on(w => { if (w !== 'save') return; const a = document.activeElement; if (a && root.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) return; vw.update(); });
  return { update: vw.update, destroy: () => { off(); vw.destroy(); } };
}

function loadExample(p) {
  commit('Beispiel laden', P => { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, p); });
  setProject(S.p, { keepUndo: true });
  window.dispatchEvent(new Event('hp:reset-layout'));
  toast('Geladen: ' + p.name);
}
