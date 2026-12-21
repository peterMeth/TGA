// Projektdatei (JSON): Projekt + Ansicht (Fensteraufteilung, Plan-Ausschnitte, Ebenen) in einer Datei.
// Mit Chrome/Edge bleibt die Datei verknüpft und wird bei jeder Änderung automatisch gespeichert.
import { S, on, emit, setProject, toast, scheduleSave } from './store.js';
import { getLayout, applyLayout } from './wm.js';
import { debounce } from './util.js';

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
