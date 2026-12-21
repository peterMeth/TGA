# Hausplaner

Hausplanung im Browser: Grundriss über mehrere Geschosse mit Treppen und Niveaus, Gewerke-Ebenen, Flächenberechnung, Stückliste und Projektplanung.

## Starten
- **Ohne Server:** `hausplaner-offline.html` doppelklicken. Gespeichert wird im Browser (localStorage); Sicherung über „Daten & Export“.
- **Entwicklung:** im Ordner einen lokalen Webserver starten (z. B. `npx http-server`) und `index.html` öffnen.
- **Offline-Datei neu bauen:** `python3 build-offline.py` (packt alle Module, CSS, Daten und Bilder in eine Datei).

## Speichern
- **Projektdatei (JSON):** „Speichern“ oben rechts bzw. Strg+S. Die Datei enthält Projekt und Ansicht (Fensteraufteilung, Plan-Ausschnitte, Ebenen). In Chrome/Edge bleibt die Datei verknüpft und wird automatisch aktualisiert.
- **Supabase (online):** einmalig `supabase/schema.sql` im SQL-Editor des Supabase-Projekts ausführen, dann unter „Daten & Export“ Projekt-URL und Publishable-Schlüssel eintragen und mit E-Mail/Passwort anmelden. Jeder Nutzer sieht nur seine eigenen Projekte (Row Level Security).
- **GitHub Pages:** Der Ordner kann unverändert als statische Seite veröffentlicht werden (`index.html` im Wurzelverzeichnis).

## Ordnerstruktur
| Pfad | Inhalt |
|---|---|
| `index.html` | Seitengerüst (Kopfzeile, Seitenmenü, Arbeitsbereich) |
| `css/app.css` | Gestaltung |
| `js/app.js` | Start, Seitenmenü (Gliederung), Registrierung aller Fenster, Standard-Anordnung |
| `js/core/util.js` | Hilfsfunktionen: Geometrie, Formel-Parser, Datum, DOM |
| `js/core/store.js` | Projektzustand, Rückgängig/Wiederholen, Flächen-, Stücklisten-, Termin- und Kostenberechnung, Speicherung |
| `js/core/dialog.js` | Eingabe-Dialog und Kontextmenü (Rechtsklick) |
| `js/core/typen.js` | Eigene Typen („weitere …“): Leitungen/Kabel, Symbole, Wandtypen; Beschriftungs-Dialog |
| `js/core/datei.js` | Projektdatei (JSON) mit Ansicht: Öffnen, Speichern, automatisches Speichern |
| `js/core/cloud.js` | Online-Speicher Supabase (Anmeldung, Speichern, Laden) über die REST-Schnittstelle |
| `js/core/wm.js` | Fenster-Manager: angedockte Fenster mit Trennbalken, Tabs, Andocken per Ziehen |
| `js/plan/plan.js` | Grundriss-Editor (Zeichnen, Auswählen, Griffe, Treppen, Wände als Kurvenzug, Symbole, Leitungen, Rechtsklick-Menü) |
| `js/calc/fbh.js` | Fußbodenheizung: Verlegemuster Mäander/Schnecke, Rohrlänge, Leistung (EN 1264, Näherung) |
| `js/calc/netz.js` | Netzprüfung: Teilnetze, offene Leitungsenden, nicht angeschlossene Symbole, Netze ohne Quelle |
| `js/calc/simulation.js` | Simulation je Gewerk (Spannungsfall, Trinkwasser-Spitzendurchfluss, Abwasser, Heizung/Pumpe, Lüftungsbilanz) |
| `js/calc/heizlast.js` | Vereinfachte Heizlast je Raum aus U-Werten (Wände, Fenster, Türen, Boden, Dach) und Luftwechsel |
| `js/data/stammdaten.js` | Gewerke-Ebenen, Symbole mit Kennwerten, Leitungstypen (Material, Ø, Dämmung), Wandtypen (Farbe, U-Wert), Kategorien |
| `js/data/musterhaus.js` | Standard-Beispiel: frei erfundenes Einfamilienhaus (EG/OG, Wärmepumpe, FBH, alle Gewerke verbunden) |
| `js/data/beispiel.js` | Beispielprojekt: Katalog, Ressourcen, Aufgaben, Beispiel-Installationen |
| `js/views/common.js` | Gemeinsame Bausteine der Fachfenster |
| `js/views/eigenschaften.js` | Eigenschaften der Auswahl |
| `js/views/flaechen.js` | Flächenberechnung (WoFlV) |
| `js/views/stueckliste.js` | Stückliste |
| `js/views/katalog.js` | Materialkatalog |
| `js/views/aufgaben.js` | Aufgaben |
| `js/views/zeitplan.js` | Zeitplan (Balkenplan) |
| `js/views/ressourcen.js` | Ressourcen |
| `js/views/kosten.js` | Kosten |
| `js/views/raumblatt.js` | Raumblatt |
| `js/views/geschosse.js` | Geschosse (Reihenfolge per Ziehen), Planvorlagen (Bildpfad), Projektdaten |
| `js/views/uebersicht.js` | Übersicht |
| `js/views/netz.js` | Netzprüfung & Simulation |
| `js/views/heizlast.js` | Heizlast je Raum mit Einstellungen |
| `js/views/daten.js` | Speichern, Export, Import |
| `data/geometrie.json` | Räume, Wände, Treppen aus Plan 1282_13 und Teilflächen aus 1282_14 |
| `supabase/schema.sql` | Tabelle und Zugriffsregeln für Supabase |
| `assets/plan_*.png` | Planvorlagen UG, EG, DG |
