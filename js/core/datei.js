// Projektdatei (JSON): Projekt + Ansicht (Fensteraufteilung, Plan-Ausschnitte, Ebenen) in einer Datei.
// Mit Chrome/Edge bleibt die Datei verknüpft und wird bei jeder Änderung automatisch gespeichert.
import { S, on, emit, setProject, toast, scheduleSave } from './store.js';
import { getLayout, applyLayout } from './wm.js';
import { debounce, uid, clone, today } from './util.js';
import { dialog } from './dialog.js';

export const FORMAT = 'hausplaner-projekt';
export const F = { handle: null, name: '', auto: true, dirty: false, last: null };

export function projectFile() {
  return { format: FORMAT, version: 2, saved: new Date().toISOString(), project: S.p, view: { layout: getLayout() } };
}
export const fileText = () => JSON.stringify(projectFile(), null, 1);

// Datei-Inhalt übernehmen: neues Format { project, view } oder reines Projekt-JSON (älterer Export)
export function openProjectData(obj, name = '') {
  const p = obj?.format === FORMAT ? obj.project : obj;
  if (!p?.rooms || !p?.floors) throw new Error('Keine Hausplaner-Projektdatei');
  setProject(p);
  if (obj?.view?.layout) applyLayout(obj.view.layout);
  scheduleSave(); F.name = name || F.name; F.dirty = false; emit('save');
  toast('Projekt geöffnet' + (name ? ': ' + name : ''));
}

const canPick = () => typeof window.showSaveFilePicker === 'function';
const TYPES = [{ description: 'Hausplaner-Projekt', accept: { 'application/json': ['.json'] } }];

export async function saveAs() {
  const name = (S.p.name || 'hausplaner-projekt').replace(/[\\/:*?"<>|]+/g, '-') + '.json';
  if (canPick()) {
    try { F.handle = await window.showSaveFilePicker({ suggestedName: name, types: TYPES }); F.name = F.handle.name; await writeHandle(); return true; }
    catch (e) { if (e?.name !== 'AbortError') toast('Speichern nicht möglich: ' + (e?.message || e)); return false; }
  }
  download(name, fileText()); F.name = name; F.dirty = false; F.last = new Date(); emit('save'); return true;
}
export async function saveFile() { if (F.handle) return writeHandle(); return saveAs(); }
async function writeHandle() {
  try {
    if ((await F.handle.queryPermission?.({ mode: 'readwrite' })) === 'prompt') await F.handle.requestPermission({ mode: 'readwrite' });
    const w = await F.handle.createWritable(); await w.write(fileText()); await w.close();
    F.dirty = false; F.last = new Date(); emit('save'); return true;
  } catch (e) { toast('Datei konnte nicht geschrieben werden: ' + (e?.message || e)); return false; }
}
export async function openFile() {
  if (typeof window.showOpenFilePicker === 'function') {
    try { const [hd] = await window.showOpenFilePicker({ types: TYPES }); const f = await hd.getFile(); openProjectData(JSON.parse(await f.text()), f.name); F.handle = hd; F.name = hd.name; emit('save'); }
    catch (e) { if (e?.name !== 'AbortError') toast('Öffnen nicht möglich: ' + (e?.message || e)); }
    return;
  }
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { openProjectData(JSON.parse(await f.text()), f.name); F.handle = null; } catch (e) { toast('Ungültige Projektdatei'); } };
  inp.click();
}
export function download(name, text) {
  const u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

// Automatisch in die verknüpfte Datei schreiben (Projekt- und Ansichtsänderungen)
const autoWrite = debounce(() => { if (F.handle && F.auto && F.dirty) writeHandle(); }, 1500);
const changed = () => { F.dirty = true; autoWrite(); };
on(what => { if (what === 'sel' || what === 'save' || what === 'plan') return; changed(); });
window.addEventListener('hp:layout', changed);

// Neues Projekt: leer (Geschosse, Katalog, Typen und Einstellungen werden übernommen) oder als Kopie des aktuellen
export async function newProject(copy = false) {
  const r = await dialog(copy ? 'Kopie als neues Projekt' : 'Neues Projekt', [{ k: 'name', label: 'Projektname', value: copy ? (S.p.name || 'Projekt') + ' (Kopie)' : '' }], { ok: 'Anlegen', note: copy ? 'Das aktuelle Projekt bleibt unverändert erhalten.' : 'Geschosse, Materialkatalog, Ressourcen, Wand- und Bauteiltypen werden übernommen, Zeichnung und Aufgaben sind leer.' });
  if (!r || !r.name.trim()) return false;
  let p;
  if (copy) p = clone(S.p);
  else {
    const o = S.p;
    p = { version: o.version, meta: { start: today() }, floors: clone(o.floors).map(f => ({ ...f, underlay: { src: '', x: 0, y: 0, w: 20, h: 20, opacity: 0.5, visible: false } })),
      catalog: clone(o.catalog || []), resources: clone(o.resources || []), wallTypes: clone(o.wallTypes || []), customSymbols: clone(o.customSymbols || []), customLines: clone(o.customLines || []), heat: clone(o.heat || {}),
      rooms: [], walls: [], stairs: [], items: [], lines: [], heats: [], bom: [], tasks: [], taskForLayer: {} };
  }
  p.id = uid('p'); p.name = r.name.trim();
  setProject(p); F.handle = null; F.name = ''; F.dirty = true; scheduleSave(); emit('save');
  toast('Neues Projekt angelegt: ' + p.name);
  return true;
}
