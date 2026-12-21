// Online-Speicher Supabase (ohne Bibliothek, direkt über die REST-Schnittstelle).
// Tabelle und Zugriffsregeln: supabase/schema.sql. Anmeldung per E-Mail + Passwort; jeder sieht nur eigene Projekte.
import { S, on, emit, toast } from './store.js';
import { projectFile, openProjectData } from './datei.js';
import { debounce } from './util.js';

const LSK = 'hausplaner.supabase';
export const C = Object.assign({ url: '', key: '', email: '', session: null, auto: true, state: 'aus', note: '', lastSync: null }, load());
function load() { try { return JSON.parse(localStorage.getItem(LSK) || '{}'); } catch { return {}; } }
function store() { const { url, key, email, session, auto } = C; try { localStorage.setItem(LSK, JSON.stringify({ url, key, email, session, auto })); } catch { } }
const set = (state, note = '') => { C.state = state; C.note = note; emit('save'); };
export const loggedIn = () => !!C.session?.access_token;

export function configure(url, key) { C.url = url.trim().replace(/\/+$/, ''); C.key = key.trim(); store(); emit('save'); }

async function call(path, { method = 'GET', body, auth = true, prefer } = {}) {
  if (!C.url || !C.key) throw new Error('Supabase-Adresse und Schlüssel fehlen');
  if (auth) await fresh();
  const hd = { apikey: C.key, 'Content-Type': 'application/json' };
  if (auth && C.session) hd.Authorization = 'Bearer ' + C.session.access_token;
  if (prefer) hd.Prefer = prefer;
  const r = await fetch(C.url + path, { method, headers: hd, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text(); let js = null; try { js = txt ? JSON.parse(txt) : null; } catch { }
  if (!r.ok) throw new Error(js?.msg || js?.message || js?.error_description || js?.error || ('HTTP ' + r.status));
  return js;
}
function keep(s) { C.session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: s.user?.email || C.email }; store(); }
async function fresh() {
  const s = C.session; if (!s) return;
  if (s.expires_at - 60 > Date.now() / 1000) return;
  const r = await fetch(C.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
  if (!r.ok) { C.session = null; store(); set('abgemeldet', 'Sitzung abgelaufen – bitte neu anmelden'); throw new Error('Sitzung abgelaufen'); }
  keep(await r.json());
}
export async function signIn(email, password) {
  C.email = email; set('meldet an …');
  try { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false })); set('angemeldet'); return true; }
  catch (e) { set('Fehler', e.message); return false; }
}
export async function signUp(email, password) {
  C.email = email;
  try { const r = await call('/auth/v1/signup', { method: 'POST', body: { email, password }, auth: false }); if (r?.access_token) { keep(r); set('angemeldet'); } else set('aus', 'Bestätigungs-E-Mail verschickt – Link öffnen, dann anmelden'); return true; }
  catch (e) { set('Fehler', e.message); return false; }
}
export function signOut() { C.session = null; store(); set('aus'); }

export async function cloudSave() {
  if (!loggedIn()) return false;
  set('speichert online …');
  try {
    await call('/rest/v1/hausplaner_projects?on_conflict=id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { id: S.p.id, name: S.p.name || 'Projekt', data: projectFile() } });
    C.lastSync = new Date(); set('online gespeichert'); return true;
  } catch (e) { set('Fehler', e.message); return false; }
}
export async function cloudList() { return call('/rest/v1/hausplaner_projects?select=id,name,updated_at&order=updated_at.desc'); }
export async function cloudLoad(id) {
  const r = await call('/rest/v1/hausplaner_projects?select=data&id=eq.' + encodeURIComponent(id));
  if (!r?.[0]) throw new Error('Projekt nicht gefunden');
  openProjectData(r[0].data, ''); C.lastSync = new Date(); set('online geladen');
}
export async function cloudDelete(id) { await call('/rest/v1/hausplaner_projects?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); }

// Automatisch online sichern, wenn angemeldet
const autoSave = debounce(() => { if (C.auto && loggedIn()) cloudSave(); }, 4000);
on(what => { if (what === 'sel' || what === 'save' || what === 'plan') return; autoSave(); });
window.addEventListener('hp:layout', () => autoSave());
export function setAuto(v) { C.auto = v; store(); emit('save'); }
if (loggedIn()) C.state = 'angemeldet';
