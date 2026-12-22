# CLAUDE.md – Einsatz-Checkliste

Übergabe-Dokument für Claude Code. Beschreibt **alles**, was in dieser App steckt, wie sie aufgebaut ist und worauf man beim Ändern achten muss.
Stand: 21.12.2026 (Commit „Kollegen nur mit zugeordneter E-Mail wählbar“, `index.html` ≈ 191 KB, ≈ 1 650 Zeilen).

---

## 1. Worum es geht

Mobile Web-App (iPhone, Safari, „Zum Home-Bildschirm“) für Auslandseinsätze einer Personenschutz-Einheit (österreichische Polizei, Einheit „2.EE“).
Pro **Einsatz** (Mission) verwaltet man:

- **Packliste** – gemeinsame Liste + persönliche Liste („Meine Liste“), Gegenstände aus einem Katalog (Kategorie → Unterkategorie → Gegenstand), jeder mit Status *Offen → Besorgen → Besorgt → Gepackt* oder *Nicht benötigt*.
- **To-dos** – Aufgaben mit Status *Offen / Teilweise / Erledigt*, Fälligkeit, Notiz, Zuständigem.
- **Fahrtstrecke** – Länderkette (z. B. Österreich → Slowenien → Kroatien → Bosnien), Grenzübergänge mit Zeitstempel, ROUTEX-Tankstellensuche entlang der Route.
- **Übersicht** – Kennzahlen, Fortschritt je Kategorie, Status-Board, PDF-Export, Einkaufsliste kopieren.
- **Team** – feste Kollegenliste (Pool); Einsätze sind für alle Kollegen sichtbar, bearbeiten dürfen nur die eingetragenen.

Benutzer/Auftraggeber: Gerhard Henschel („Gertsch“), GitHub `Gertsch122`. Er ist der **Verwalter** (Admin) des Team-Pools.
Sprache der Oberfläche: **Deutsch (Österreich)**. Alle Texte, Toasts, Fehlermeldungen auf Deutsch, kurz, militärisch-sachlich.

Schwester-Apps im **gleichen Design** und mit **gleichem Supabase-Projekt/Login** (eigene Repos):
- Schießbuch – `Gertsch122/Schie-buch` (App-ID `schiessbuch`)
- Batterien und Dokumente – `Gertsch122/Batterien-und-Dokumente` (App-ID `batterien`)

---

## 2. Hosting, Deploy, Cache

- **GitHub Pages** aus `main`, Root. URL: https://gertsch122.github.io/Einsatz-Checkliste/
- Deploy = Push auf `main` → Action „pages build and deployment“ (ca. 1 Minute). Status prüfen:
  `gh api repos/Gertsch122/Einsatz-Checkliste/actions/runs --jq '.workflow_runs[0]|.status+" "+.conclusion'`
- **Kein Build-Schritt.** Die gesamte App ist **eine Datei: `index.html`** (HTML + `<style>` + ein `<script>`). Name muss exakt `index.html` sein.
- **iPhone-Cache:** Home-Screen-Web-Apps zeigen oft die alte Version. Dem Nutzer immer sagen: im privaten Safari-Tab `…/Einsatz-Checkliste/?v=<neue Zahl>` öffnen, danach Home-Bildschirm-Symbol neu anlegen. Zuletzt benutzt: `?v=16` → nächste Zahl verwenden.
- Früheres Problem: Beim Hochladen vom iPhone entstand „index 2.html“. Inzwischen pusht Claude direkt; falls der Nutzer selbst hochlädt, zuerst alte „index“-Dateien in der Dateien-App löschen.
- Commit-Identität bisher: `user.name=Gertsch122`, `user.email=Gertsch122@users.noreply.github.com`.

---

## 3. Dateien im Repository

| Pfad | Inhalt |
|---|---|
| `index.html` | Die komplette App. |
| `README.md` | Nur Titel. |
| `CLAUDE.md` | Dieses Dokument. |
| `supabase/01-app_data.sql` | Tabelle für private App-Daten (Rekonstruktion, existiert bereits in Supabase). |
| `supabase/02-team-einrichtung.sql` | Tabelle `shared_missions` (+ altes `mission_members`, Code-Beitritt – Policies werden von 03 ersetzt). |
| `supabase/03-team-pool.sql` | Team-Pool, Admin, Rechte (aktueller Stand, idempotent). |
| `supabase/04-team-logins-import.sql` | Einmal-Hilfe: alle vorhandenen Supabase-Konten in die Login-Auswahl übernehmen. |
| `tests/team-mock.js` | Playwright-Test mit gemocktem Supabase (3 Benutzer). |
| `supabase/05-urlaub-teilen.sql` | Urlaubs-Checkliste: Tabellen und Rechte zum Einladen (siehe 16). |
| `urlaub/index.html` | Urlaubs-Checkliste (siehe 16). |
| `tests/urlaub-mock.js`, `tests/urlaub-teilen-mock.js` | Tests der Urlaubs-Checkliste. |

---

## 4. Aufbau von `index.html`

Reihenfolge in der Datei:

1. `<head>`: Viewport, `apple-mobile-web-app-capable`, Google-Font **Share Tech Mono**.
2. `<style>` – komplettes CSS (≈ 220 Zeilen), siehe Abschnitt 5.
3. `<body>`:
   - `header.top` – Profil-Knopf `#profBtn` (Name/Einheit), Titel `#appTitle`, `#modeLabel`, Tag/Nacht-Knopf `#modeBtn` (`#icoSun`, `#icoMoon`, `#modeShort`).
   - `#profPanel` – Profil: `#pName`, `#pUnit`, `#pTitle`, `#pSave`, `#pCancel`, Kontostatus `#acct` (Anmelden/Abmelden).
   - `<main><div class="wrap" id="view"></div></main>` – **hier rendert jede Ansicht hinein** (innerHTML).
   - `nav.bottom` – 4 Tabs als Hash-Links: `#einsaetze`, `#packliste`, `#todo`, `#uebersicht`.
   - `#toast` – Meldungen (`toast(text)`).
   - `#auth` – Login-Dialog: `#aMail`, `#aPw`, `#aErr`, `#aLogin`, `#aSignup`, `#aForgot`, `#aLocal` („Ohne Anmeldung“), `#aLocalInfo`.
4. `<script>`: **eine IIFE** `(function(){'use strict'; … })();` – keine Module, keine Bibliotheken außer bei Bedarf nachgeladen (jsPDF, Leaflet).

### Abschnitte im Script (in dieser Reihenfolge; Funktionsnamen mit `grep -n` suchen, Zeilennummern ändern sich)

| Bereich | Wichtige Namen |
|---|---|
| Geodaten | `GEO_RAW` (Land:Stadt\|Stadt …, ~200 Länder, deutsche Namen) → `GEO` |
| Standards | `DEF` (Favoriten-Länder, Standard-Kategorien, Start-Katalog inkl. Waffen, Standard-To-do-Vorschläge), `ST`/`STK`/`NEXT` (Packstatus), `blankS()`, `SEED` (Start-Daten), `freshS()` |
| Speicher-Helfer | `LS.get/LS.set` (localStorage JSON) |
| UI-Zustand | `let …` Zeilen (siehe 9.3) |
| To-do-Ordner | `chevI`, `stdL`, `tdFold`, `tdRow`, `srcTodos`, `sugRows`, `formTodosHTML` |
| Helfer | `esc` (HTML-Escape – **immer** für Nutzertext verwenden!), `pad`, `today`, `fmtD`, `dayDiff`, `uid`, `clone`, `H`, `toast`, `hide/unhide` |
| Katalog | `ensureCatalog()` (Migrationen!), `catObj/subObj/itemObj`, `catsL/subsOf/itemsOf/realSubs`, `todoL`, `topL`, `catItem`, `allCountries`, `citiesOf` |
| Einsatz-Helfer | `actM`, `curM`, `destTxt`, `allIt`, `need`, `cnt`, `LK`, `PL`, `findIt`, `prog`, `when` |
| Team-Kern | `TEAM`, `myName`, `onTeam`, `canEdit`, `RO_OK`, `poolHas`, `noLoginMsg`, `rpc`, `teamLoad`, `teamMigrate`, `teamAll`, `teamBox` |
| To-do-Status | `TST`, `tst`, `setTst`, `openTodos`, `teilTodos`, `overdue`, `newItem` |
| Supabase | `SB_URL`, `SB_KEY`, `APP_ID='checkliste'`, `SITE`, `SES`, `sbFetch`, `setSession`, `ensureSession`, `deErr`, `store`, `save`, `setStatus` |
| Anmeldung | `showLogin`, `showReset`, `hideLogin`, `mergeInto`, `mergeAll`, `afterLogin`, `logout`, Listener für `#aLogin/#aSignup/#aForgot/#aLocal`, `handleAuthHash` (Passwort-Reset-Link) |
| Theme/Profil | `isNightNow`, `applyTheme`, `renderProfile`, `openProfile` |
| Bausteine | `chipsHTML` (Chip-Leiste mit „+ Eigene“, „✎ Bearbeiten“, „− Entfernen“), `mSel` (Einsatz-Auswahl oben), `progBar`, `noMission` |
| Einsätze | `viewEinsaetze`, `tplSection`, `tplEditor`, `tplFromEd`, `countryOpts`, `cityOpts`, `viewForm`, `freeTeamSec`, `poolSec`, `shareSec`, `readForm`, `formFrom`, `addDest`, `saveForm`, `addDestSilent` |
| Team-Sync | `SH_KINDS`, `shMeta`, `shStrip`, `shLocalJSON`, `LOG_DAYS`, `shHash`, `shDiffLog`, `logHTML`, `teamErr`, `shErr`, `shSync`, `shSchedule`, `shSyncAll`, `CODEABC/newCode`, `shShare`, `shJoin` (alt), `shLeave`, `inviteText` (alt), `teamHTML` |
| Packliste | `groupsOf`, `viewPackliste`, `progBarL`, `listSel`, `addPanel` (Layout A Aufklappliste), `addPanelChips` (Katalog bearbeiten), `bindAdder` |
| To-do | `whoOpts`, `todoSeg`, `viewTodo` |
| Fahrtstrecke | `NB_RAW/NB` (Nachbarländer), `ROUTE_PRESET`, `AVOID`, `CROSS` (Grenzübergänge), `crossSug`, `routeFor` (BFS), `nowLocal`, `fmtDT`, `xKey`, `borders`, `curTrip`, `tripText`, `routeHTML`, `bindRoute`, `routeAction` |
| ROUTEX | `RX_BRANDS`, `RX_COLOR`, `rxNorm`, `hav`, `simplify`, `fetchT`, `geocode`, `osrm`, `OVERPASS`, `overpass`, `segDist`, `rxProg`, `rxRun`, `navG/navA`, `rxRouteLink`, `rxHTML`, `loadCss`, `rxDrawMap` |
| Übersicht/Export | `viewUebersicht`, `listText`, `copyText`, `loadScript`, `ensurePdf`, `PDFMAP`, `pdfTxt`, `saveFile`, `packPdf`, `importBackup` |
| Katalog-Bearbeitung | `doAdd`, `doRemove`, `renameEverywhere`, `doEdit` |
| Events | `#view` keydown-Listener (Enter in `sugNew`/`sugRenIn`), **zentraler Klick-Listener** auf `#view` mit `switch(a)` |
| Router | `VIEWS`, `render`, `refresh`, `route`, Start: `applyTheme();renderProfile();handleAuthHash().then(…store.init()…)` |

---

## 5. Design-System (verbindlich – alle drei Apps gleich)

- Schrift überall **Share Tech Mono** (`--mono`), Großbuchstaben + Letter-Spacing für Labels/Buttons.
- **Tagmodus**: Oliv/Sand. **Nachtmodus**: Rot auf Schwarz (`body.night`). Automatisch von `S.nightFrom` (20) bis `S.dayFrom` (5) Uhr; `#modeBtn` schaltet AUTO → Tag → Nacht (`ck_theme`).
- CSS-Variablen in `:root` (Tag) bzw. `body.night`: `--bg --hd --chip --bd --tx --ftx --lbl --onbg --ontx --onbd --sep --ac --btnbg --btntx --warn --bar --hl --hlbg --hltx --favbg --favtx --ok --okbg --due --duebg --bad --badbg --nonebg --mono`. **Keine festen Farben einbauen**, immer Variablen.
- Komponenten-Klassen:
  - Layout: `.wrap`, `.sec` (Abschnitt mit gestrichelter Trennlinie), `.lbl` (kleine Überschrift), `.row` (Flex-Zeile), `.grid2`, `.status` (graue Hinweiszeile), `.err` (Fehler, `--warn`).
  - Buttons: `.btn`, `.btn.solid`, `.btn.sm`, `.btn.big`, `.btn.danger`; `.chip`, `.chip.on`.
  - Eingaben: `.field`, `.adder` (Eingabefeld + Knopf).
  - Aufklappliste (Layout A): `.acc` (Rahmen), `.acch` (Kopfzeile-Button, `.has` wenn etwas gewählt, `aria-expanded`), `.at` (Titel), `.ac` (Zähler „x / y“), `.arow` (Zeile, Label), `.ack` (Checkbox), `.an` (Name, `<small>` für Zusatz), `.aq`, `.afoot` (Fußzeile mit Buttons).
  - Packliste: `.month.mbtn` (Kategorie-Kopf, klappbar), `.subh.sbtn` (Unterkategorie, klappbar), `.irow`, Status-Knöpfe, `.pers` (Tag wie „TEAM“, „NUR ANSICHT“).
  - Team: `.shbox`, `.code`, `.logl/.logr/.lt` (Verlauf).
  - To-do: `.todo2.ts-<status>`, `.ttxt`, `.tsbtns [data-s]`.
  - Übersicht: `.kpis/.kpi/.v`, `.bars/.bar/.track/.fill`, `.board/.bcol/.bitem`.
  - Einsatz-Karten: `.wcard`.
- Touch-Ziele mind. 44 px. Keine `alert()`/`prompt()`. Bestätigungen per **Zwei-Tipp-Muster** (erster Tipp ändert Text auf „Wirklich …?“, zweiter führt aus) oder eigenem Bestätigungsblock (`fdel`/`fdelgo`/`fdelno`). Einzige Ausnahme: `window.confirm` beim Abmelden mit ungesicherten Änderungen.
- Das Chip-Muster mit „+ Eigene“, „✎ Bearbeiten“, „− Entfernen“ (`chipsHTML`) wird in allen drei Apps verwendet.

---

## 6. Datenmodell

### 6.1 Globaler Zustand `S` (privat pro Benutzer)

```js
S = {
  name, unit, title,              // Profil (Kopfzeile)
  nightFrom: 20, dayFrom: 5,      // Nachtmodus-Zeiten
  catalog: [ {id, name, subs: [ {id, name /* '' = ohne Unterkategorie */, items: [ {id, name, qty, desc} ]} ]} ],
  todoList: [string],             // To-do-Vorschläge (Pool)
  todoStd:  [string],             // Standard-To-do-Liste (Teilmenge, startet LEER)
  topList:  [string],             // Favoriten-Länder oben in der Länderauswahl
  countries: [string], cities: {Land: [Stadt]},  // eigene Ergänzungen zu GEO
  missions: [Mission],
  templates: [Template],
  cur: missionId,                 // aktuell gewählter Einsatz
  seedTplGone: true, teamMig: true,              // Migrations-Flags
  // Altlasten (nur noch für Migration in ensureCatalog): cats, subs, items, hidden, top, todoTpl
}
```

`ensureCatalog()` läuft bei jedem `render()` und migriert alte Datenstände (Katalog-Objekt, todoList, todoStd, topList, Entfernen der alten Vorlage „Personenschutz Standard“ id `sdoaro6l2w89g`). Neue Felder immer dort mit Default anlegen.

### 6.2 Mission

```js
{
  id, name, dest: [{country, city}], from: 'YYYY-MM-DD', to, note, created, closed: bool,
  items:  [Item],   // gemeinsame Packliste (wird im Team geteilt)
  pitems: [Item],   // persönliche Liste – wird NIE geteilt
  todos:  [Todo],
  trips:  [Trip],
  team:   [{id, name}],           // Namen aus dem Pool (oder alte Freitext-Namen)
  shared: {id /*uuid shared_missions*/, code, owner: bool, me, at /*letzter Abgleich*/, lost},
  _base:  {recs:{kind:{id:{s,u}}}, dels:{id:ts}, meta:{s,u}},  // Basis-Snapshot für 3-Wege-Merge
  _plog:  [LogEntry], _mv: [itemId],  // noch nicht übertragene Verlauf-Einträge / verschobene Items
  log:    [{id, t /*ms*/, who, txt}]  // Verlauf (7 Tage)
}
```

Item: `{id, cat, sub, name, qty, serial, note, st: 'offen'|'besorgen'|'besorgt'|'gepackt'|'nb'}`
Todo: `{id, text, due, note, st: 'offen'|'teil'|'erledigt', done, doneAt, who}` (`tst(x)` liefert Status, auch für alte Daten nur mit `done`).
Trip: `{id, name: 'Hinfahrt'|'Rückfahrt'|…, c: [Länder], x: {'A>B': {p /*Grenzübergang*/, at /*Datum-Zeit*/, n /*Notiz*/}}, rx: {from,to,rad,at,km,h,line,wp,miss,st:[Tankstellen]}}`
Template: `{id, name, items: [{cat, sub, name, qty, note}], todos: [string]}`

### 6.3 localStorage-Schlüssel

`ck_data` (S), `ck_dirty` (Änderungen noch nicht online), `ck_session` (Supabase-Session), `ck_localOnly` („Ohne Anmeldung“ gewählt), `ck_theme` (auto/tag/nacht), `ck_col` (zugeklappte Packlisten-Gruppen), `ck_teamme` (eigener Pool-Name, Cache).

---

## 7. Speicherung (privat)

- Immer zuerst lokal (`LS.set('ck_data', S)`), dann mit 600 ms Verzögerung Upsert in Supabase-Tabelle **`app_data`** (`user_id`, `app='checkliste'`, `data` jsonb, `updated_at`), `on_conflict=user_id,app`.
- `store.save(noShare)` → lokal speichern, `ck_dirty=true`, Push planen, außerdem `shSchedule()` (Team-Sync), außer `noShare`.
- `store.pull()` beim Start, bei `online` und wenn die App wieder sichtbar wird. Bei `ck_dirty` wird zuerst gepusht (lokale Änderungen gewinnen).
- Beim Login (`afterLogin`) werden lokale und Cloud-Daten zusammengeführt (`mergeAll`), danach `teamAll()`.
- Ohne Login: nur localStorage (`ck_localOnly`).
- `setStatus()` schreibt den Speicherstatus in `#syncState`.

---

## 8. Supabase

- Projekt-URL: `https://nglnsybapnukpmqgwwxo.supabase.co`
- Publishable Key (öffentlich, darf im Code stehen): `sb_publishable_g10YcvUwLLCIu_V5TKDpqQ_qF-5uYl7`
- **NIEMALS** Secret Key, `service_role`-Key oder DB-Passwort in Code, Repo oder Chat. Nicht danach fragen.
- Auth: E-Mail + Passwort, „Confirm email“ ist **aus**. Redirect-URLs für alle drei github.io-Apps eingetragen. Passwort-Reset über Mail-Link → `handleAuthHash()` → `showReset()`.
- Kein Supabase-JS-Client: eigener `sbFetch(path, opt, auth)` (fetch mit `apikey` + `Authorization: Bearer`), `ensureSession()` erneuert das Token per Refresh-Token.
- SQL wird vom Nutzer im **Supabase SQL Editor** ausgeführt (New query → einfügen → Run). Alle SQL-Dateien idempotent halten (`create … if not exists`, `drop policy if exists`, `create or replace function`, `on conflict do nothing`).

### 8.1 Tabellen

| Tabelle | Zweck | RLS |
|---|---|---|
| `app_data` | private Daten je Benutzer und App | nur eigene Zeilen |
| `shared_missions` (id uuid, code, owner, data jsonb, version int, updated_at) | geteilte Team-Einsätze | Lesen: Ersteller oder `is_team()`. Ändern: Ersteller **oder** eigener Pool-Name steht in `data->'team'`. Löschen: nur Ersteller. |
| `mission_members` | Altlast (Code-Beitritt), wird nicht mehr benutzt | – |
| `team_pool` (name PK, user_id unique, sort) | feste Kollegenliste: Mario, Dixi, HP, Junior, Geisi, Gecko, Robert, Bozo, Gertsch, Amti, Heichi, Jenny | Lesen: Team-Mitglieder (eigene Zeile immer) |
| `team_logins` (user_id, email, seen_at) | jeder Login trägt sich beim App-Start ein, damit der Admin ihn zuordnen kann | eigene Zeile; Admin liest alle |
| `team_admins` (user_id) | Verwalter | eigene Zeile / Admin |

### 8.2 Funktionen (security definer)

`my_pool_name()`, `is_team_admin()`, `is_team()`, `team_has_admin()`, `claim_admin()` (nur wenn noch kein Admin existiert; ordnet „Gertsch“ zu), `admin_assign(p_name, p_user)` (p_user null = Zuordnung entfernen; ein Login kann nur einen Namen haben), `admin_add_name(p_name)`, `admin_remove_name(p_name)` (nur wenn nicht zugeordnet).
Fehlercodes (`raise exception`): `not_admin`, `admin_exists`, `name_assigned`, `name_exists`, `name_empty`, `name_not_found` → in der App von `teamErr()` übersetzt.
Altfunktionen aus 02: `is_mission_member`, `join_mission` (Code-Beitritt, UI entfernt).

---

## 9. Team-System (wichtigster und heikelster Teil)

### 9.1 Regeln (vom Nutzer so festgelegt)

1. Kollegen-Namen werden **einmal zentral** im Pool angelegt, nicht pro Einsatz.
2. Gertsch (Admin) **ordnet jedem Namen einen Login (E-Mail) zu** (Einsätze → „Team verwalten“). Kollegen melden sich selbst mit eigener E-Mail an; ihr Login erscheint dann in der Auswahl.
3. **Alle** Pool-Mitglieder sehen **alle** Team-Einsätze (aktive und abgeschlossene).
4. **Bearbeiten** dürfen nur die im Einsatz eingetragenen Kollegen (+ Ersteller). Alle anderen: „👁 Nur Ansicht“.
5. **Löschen** darf nur der Ersteller.
6. Eingetragene können weitere Kollegen hinzufügen und entfernen (auch sich selbst – mit Zwei-Tipp-Bestätigung).
7. Nur Namen **mit zugeordneter E-Mail** sind wählbar; sonst Fehlermeldung (`noLoginMsg`). Speichern des Formulars ist blockiert, solange ein Pool-Name ohne E-Mail ausgewählt ist.
8. Neue Einsätze werden automatisch Team-Einsätze (`shShare(m, true)` in `saveForm`), Ersteller ist vorausgewählt.
9. Alte private Einsätze wurden beim ersten Team-Start automatisch geteilt (`teamMigrate`, Flag `S.teamMig`).
10. Persönliche Packliste (`pitems`) sieht nur der Besitzer – sie wird nie in `shared_missions` geschrieben.

### 9.2 Ablauf

- `teamAll()` = `teamLoad()` → `teamMigrate()` → `shSyncAll(true)` → `refresh()`. Läuft nach `store.init()` und nach `afterLogin()`.
- `teamLoad()`: Upsert in `team_logins`, lädt `team_pool`, `team_admins`, `team_has_admin`, bei Admin auch alle `team_logins`. Ergebnis in `TEAM = {ok, setup, me, admin, hasAdmin, pool, logins}`. Fehlen die Tabellen → `TEAM.setup=false` (Hinweis „SQL fehlt“).
- `teamBox()` (Einsätze-Ansicht): „Verwaltung übernehmen“ (wenn kein Admin), „noch keinem Namen zugeordnet“, „Angemeldet als …“, Admin-Panel (Select je Name `data-adm`, Name hinzufügen `admNew`/`admadd`, löschen `admrm`).
- `canEdit(m)`: privat → ja; geteilt → Ersteller oder eigener Pool-Name in `m.team`.
- **Nur-Ansicht-Durchsetzung in der UI:** im Klick-Handler blockiert, wenn `!canEdit(m)` in Packliste/To-do/Übersicht und Aktion nicht in `RO_OK`; `render()` setzt alle `input/select/textarea` auf `disabled`; Hinzufügen-Bereiche werden ausgeblendet; „Bearbeiten“-Knopf auf der Karte fehlt. **Server erzwingt es zusätzlich per RLS** – die UI-Sperre ist nur Komfort.

### 9.3 Synchronisation `shSync(m)` – 3-Wege-Merge

- Lokale Kopie jedes Team-Einsatzes liegt in `S.missions` (id `'sh_'+uuid` bei entdeckten, sonst ursprüngliche id), `m.shared.id` = uuid in `shared_missions`.
- `SH_KINDS = ['items','todos','trips','team']` werden als Datensätze mit `u` (Änderungszeit) gespeichert, Meta (`shMeta`: name, dest, from, to, note, closed) als ein Block mit `u`, Löschungen als Tombstones `dels[id]=Zeit` (60 Tage).
- Ablauf: Zeile holen → lokal geändert = Abweichung vom `_base`-Snapshot → pro Datensatz-id gewinnt der neuere `u` → PATCH mit **optimistischer Versionierung** `?id=eq.X&version=eq.V` → bei Konflikt (0 Zeilen) bis zu 4 Wiederholungen.
- Nur-Ansicht-Benutzer (laut **Server**-Daten nicht im Team): es wird **nichts** gepusht, Remote-Stand wird übernommen.
- Neue/fremde Einsätze werden in `shSyncAll` entdeckt (`select=id` auf `shared_missions`) und als Stub angelegt; auf dem Server gelöschte (nach erstem Abgleich) werden lokal entfernt (`lost`).
- Bei einer frischen Kopie ohne `_base` gewinnt das Meta vom Server (`metaU=0`), damit Beitreten nichts überschreibt (Bug war: Name wurde zu „Gemeinsamer Einsatz“).
- Planung: `shSchedule(ms)` nach jedem `save()`, Poll alle 20 s, außerdem bei Sichtbarkeit/online.

### 9.4 Verlauf (7 Tage)

- `shDiffLog()` erzeugt aus dem Diff gegen `_base` Einträge („Funkgerät → Eingepackt“, „To-do „…“ → Erledigt“, „zuständig: …“, „Gegenstand entfernt: …“, „Einsatzdaten geändert“, „Beamter hinzugefügt …“). Deterministische ids (`shHash`) → keine Duplikate.
- Zusätzlich `_plog` (z. B. „Einsatz im Team angelegt“) und `_mv` (Verschieben zwischen gemeinsamer/persönlicher Liste → passender Text statt „entfernt/hinzugefügt“).
- Server-seitig in `data.log`, gemergt per id, älter als 7 Tage verworfen, max. 500.
- Anzeige: `logHTML(m)` in `teamHTML`, zugeklappt „▸ Verlauf (7 Tage) · n“, nach Tagen gruppiert, gleiche aufeinanderfolgende Einträge zusammengefasst („(3×)“).

### 9.5 Alt (noch im Code, UI entfernt)

`shJoin`, `inviteText`, `jointog/shjoin/shinv/shend*`-Aktionen, `freeTeamSec` (Freitext-Beamte, nur wenn kein Pool geladen). Kann später aufgeräumt werden – vorher prüfen, dass nichts mehr darauf verweist.

---

## 10. Ansichten im Detail

### 10.1 Einsätze (`viewEinsaetze`)
- „+ Neuer Einsatz“, Team-Box (9.2), Sicherung exportieren/importieren (JSON), Liste aktiver Einsätze (`.wcard`: Name, TEAM/NUR ANSICHT-Tag, Destination, Zeitraum, `when()`, 👥 Namen, Fortschritt, Öffnen/Bearbeiten), „▸ Abgeschlossene Einsätze (n)“.
- „▸ Vorlagen verwalten (n)“ (`tplOpen`): Vorlagen umbenennen/löschen, **Vorlagen-Editor** (`tplEditor`: Name, Katalog-Aufklappliste zum Anhaken, To-dos als Aufklappordner). Der Nutzer will das als kleines ausklappbares Detail – evtl. später wieder entfernen.
- Formular (`viewForm`, Zustand `mForm`): Bezeichnung, Destinationen (Land/Stadt-Auswahl inkl. „+ Neues Land/Stadt“, ★ Favoriten `dtop`), **Kollegen im Einsatz** (`poolSec`: Pool-Chips, blass = ohne E-Mail), Zeitraum, Notizen.
  - Nur bei neuem Einsatz: **Packliste starten mit** (`#fStart`: leer / ganzer Katalog / Vorlage / Liste aus früherem Einsatz → Status wieder „Offen“).
  - **To-dos für diesen Einsatz** (`formTodosHTML`): Häkchen „Standard-To-do-Liste übernehmen (n)“ (nur wenn `todoStd` nicht leer), Ordner „Aus Vorlage/Einsatz …“ (vorab angehakt, `srcOff` = abgewählt), „Weitere To-dos auswählen“ (`tdPick`), „★ Standard-To-do-Liste“ (anhaken = in `todoStd`, sofort gespeichert; neues To-do per `fStdNew`).
  - Bestehender Einsatz: als Vorlage speichern (`fastpl`), abschließen/wieder öffnen (`fclose`), Team-Abschnitt (`shareSec`), Löschen (nur Ersteller/privat, Bestätigungsblock).

### 10.2 Packliste (`viewPackliste`)
- Oben `mSel()` (Einsatz-Wechsel) und `listSel` (Chips „Gemeinsam · n | Meine Liste · n“, Zustand `packFor`), Team-Box (`teamHTML`: Namen-Chips mit ✕, „+ Kollegen“, Verlauf).
- Fortschrittsbalken, Statusfilter (`filt`, `fStatus`), „▸ Alle zuklappen / ▾ Alle aufklappen“ (`grpall`).
- Gruppen: Kategorie (`.mbtn`, `data-a="grp"`, Schlüssel = Kategoriename) → Unterkategorie (`.sbtn`, Schlüssel `Kategorie\u0001Unterkategorie`), Zustand in `colG` / `ck_col`, Zähler bleibt sichtbar.
- Gegenstand: 5 Statusknöpfe (`setst`), Name antippen → Detail (`iopen`): Anzahl, Seriennummer, Beschreibung (`inm`), **„⇄ In meine Liste / In gemeinsame Liste“** (`imv`, neue id, Duplikate werden zusammengeführt), entfernen (`irm`).
- **TESTWEISE (seit 22.12.2026): Stückweise übernehmen** – wie in der Urlaubs-App (Abschnitt 16): gemeinsamer Gegenstand behält die volle Anzahl, „Stück in meine Liste“ (`itake`) legt einen verknüpften persönlichen Eintrag (`src`) an, Vermerk „1 noch frei · Dixi 2 · du 1“, geteilt über `m.takes` (`SH_KINDS` enthält `takes`, `syncTakes`), „↩ Zurück in die gemeinsame Liste“ (`iback`). Nur-Ansicht-Benutzer können nichts übernehmen. `imv` nur noch für persönliche, nicht verknüpfte Einträge.
  **Rückgängig machen:** Stand davor ist Commit `1748661`, die Änderung selbst ist Commit `bc89826`. Wiederherstellen: `git checkout 1748661 -- index.html` (nur Root-`index.html`, die Urlaubs-App nicht anfassen), committen, pushen. Vorhandene `takes`/`src`-Felder in Daten stören die alte Version nicht (werden ignoriert); verknüpfte persönliche Einträge bleiben als normale persönliche Einträge erhalten.
- **Hinzufügen-Panel Layout A „Aufklappliste“** (`addPanel`): Kategorien als Akkordeon (`acc`), Checkboxen (`data-tog`, Schlüssel `c\u0001sub\u0001name`), „alle“ (`accall`), Inline „+ Eigene“ (`accadd`), „✎ Katalog bearbeiten“ (`catedit`) → altes Chip-Panel `addPanelChips` mit Bearbeiten/Entfernen.
- Layout-Alternativen B (Dropdowns), C (Kacheln), D (Suchliste) existieren nur als Entwurf (Design-Canvas in claude.ai, Artifact `4c732b99-5663-48f7-a3eb-2096ea6c3faf`). Der Nutzer will sie „im Hinterkopf“ für schnelle Umstellung.

### 10.3 To-do (`viewTodo`)
- Reiter `todoSeg`: **Aufgaben** | **Fahrtstrecke** (`todoTab`).
- Aufgaben: „Neue Aufgabe“ (`#tdText`, `tdadd`), Liste (`.todo2`): Text antippen = bearbeiten (`tdedit` → Text, Fällig, Zuständig `whoOpts(m)` aus `m.team`, Notiz, `tdedsave`, `tdrm`), Statusknöpfe Offen/Teilweise/Erledigt (`tdst`), **✕ rechts = entfernen mit Zwei-Tipp** (`tdrmq`, Zustand `tdRmQ`).
- **To-do-Vorschläge** als Aufklappordner (`tdFold('sug',…)` + `sugRows`): anhaken = ins Einsatz-To-do (für alle Team-Mitglieder sichtbar), abhaken = entfernen (bearbeitete nur nach zweitem Abhaken). Feld „Neuer Vorschlag“ (`sugNew`/`sugadd`, Enter geht). „✎ Vorschläge bearbeiten“ (`sugEdit`): je Zeile ✎ umbenennen (`sugren/sugrensave`, ändert auch Einsätze/Vorlagen/Standardliste) und ✕ löschen (`sugdel`). Die früheren großen Chip-Kästchen wurden auf Wunsch **entfernt**.
- Fahrtstrecke (`routeHTML`): Strecke vorschlagen (`rtnew`, `routeFor` mit `ROUTE_PRESET` ab Österreich, sonst BFS über Nachbarländer unter Meidung von `AVOID`), bearbeiten (Länder hoch/runter/einfügen/entfernen), Rückfahrt erzeugen (`rtback`), je Grenze Übergang (Vorschläge `CROSS`), „Jetzt passiert“ (`xnow`), Zeit/Notiz, Text kopieren (`rtcopy`).
- **ROUTEX** (`rxRun`): Geocoding (Photon/Nominatim) → Route (OSRM) → Tankstellen der Marken `RX_BRANDS` im Korridor (Overpass, mehrere Server) → Liste nach km, Markenfilter, Karte (Leaflet, nachgeladen), Navigationslinks Google/Apple, BP-Karte.

### 10.4 Übersicht (`viewUebersicht`)
- KPIs (Eingepackt x/y, Zu besorgen, Besorgt, Offen, To-dos offen inkl. teilweise/überfällig, Abreise), Fortschritt nach Kategorie, Status-Board (Antippen = nächster Status `bnext`).
- **Packliste als PDF** (`packPdf`, jsPDF + autotable von cdnjs, nachgeladen; persönliche Einträge markiert „(persönlich)“), Einkaufsliste/ganze Liste kopieren (`copybuy`, `copyall`).
- Sicherung exportieren/importieren als JSON (`expjson`, `impjson` → verstecktes `#impFile`, `importBackup`) steht unten in der Ansicht **Einsätze**.

---

## 11. Event-Handling & Rendering

- **Ein** delegierter Klick-Listener auf `#view`: `const b=e.target.closest('[data-a]')`, `a=b.dataset.a`, `v=b.dataset.v`, `m=curM()`. Danach: offenes Formular wird zuerst gelesen (`readForm()`), Nur-Ansicht-Wächter, dann `switch(a)`.
- Nach Zustandsänderung: `save()` (persistieren + Sync planen) und `keep()` (neu rendern, Scrollposition halten). `render()` baut die aktuelle Ansicht komplett neu (`VIEWS[view]()`); `refresh()` rendert nur, wenn kein Formular offen ist und nicht gerade in `#tdText` getippt wird (für Hintergrund-Sync).
- Eingaben, die nicht per Klick gehen (Selects, Textfelder), werden nach dem Rendern der jeweiligen Ansicht gebunden (z. B. `fStart`, `fTodos`, `fStdNew`, `data-adm`, `data-tog`, `data-in*`, `data-x*`).
- Neue Aktionen: Knopf mit `data-a="name" data-v="wert"` rendern, `case 'name':` im Switch ergänzen. Darf sie in Nur-Ansicht laufen → in `RO_OK` aufnehmen.
- Alle Aktionsnamen: `acc accadd accall addok addopen addtog admadd admrm admtog bnext catedit claimadm copyall copybuy dadd deltpl drm dtop edend editm edpick edsave edstart expjson fastpl fcancel fclose fdel fdelgo fdelno filt fsave grp grpall impjson imv inm iopen irm jointog logtog newm openm packfor pall pcat pdf pickm pitem psub rmgo rmno rmsel rmstart rtadd rtback rtcopy rtdel rtdn rtedit rtnew rtpick rtren rtrm rtup rxbrand rxfocus rxmap rxrun setst shend shendgo shendno shinv shjoin shshare shsync sugadd sugdel sugedit sugren sugrensave tacc tdacc tdadd tdedit tdedsave tdpick tdrm tdrmq tdsrc tdst tdstd tdstdadd tdsug tdsugt tedcancel tedsave tmadd tmpadd tmplus tmpool tmrm tmx togclosed tpledit tplnew tplopen tplren tplsave xclr xnow xsug`.

### UI-Zustandsvariablen (nicht persistiert, außer angegeben)
`view, mForm, openItem, addOpen, addCat, addSub, fStatus, showClosed, adderOpen, rmMode, edMode, tdEdit, tplEdit, todoTab, tripSel, routeEdit, confirmDel, boardOpen, tplOpen, tplEd, tAcc, shConfirm, packFor, catEdit, accOpen, joinOpen, shBusy, shAgain, colG (ck_col), logOpen, tdAcc, sugEdit, sugRen, TEAM (me in ck_teamme), admOpen, poolPick, rmSelfAt, tdRmQ, themeMode (ck_theme), authMode, rxFocusId, rxMapOpen, rxBusy, rxBrand, rxMap, rxMarkers, rxView, shTimer`.

---

## 12. Externe Dienste

Supabase (s. o.) · Google Fonts · cdnjs: jsPDF 2.5.1, jspdf-autotable 3.8.2, Leaflet 1.9.4 · photon.komoot.io, nominatim.openstreetmap.org (Geocoding) · router.project-osrm.org, routing.openstreetmap.de (Route) · overpass-api.de, overpass.kumi.systems, overpass.private.coffee (Tankstellen) · Kartenkacheln OpenStreetMap · Links zu Google Maps, Apple Maps, bpplusmaps.bp.com.

---

## 13. Konventionen und Stolpersteine

- **Nutzertext immer mit `esc()`** in HTML einsetzen (auch in Attributen).
- Große Template-Literals über mehrere Zeilen: beim Patchen keine Backticks/`${` zerbrechen – nach jeder Änderung Syntax prüfen:
  `node -e "const h=require('fs').readFileSync('index.html','utf8');new Function(h.slice(h.indexOf('<script>\n')+9,h.lastIndexOf('\n</script>')));console.log('ok')"`
- Neue persistente Felder in `blankS()` und/oder `ensureCatalog()` mit Default/Migration anlegen – es gibt Bestandsdaten.
- Team-Daten: Was in `SH_KINDS`/`shMeta` steht, wird geteilt. Persönliches (pitems, Profil, Katalog, Vorlagen, Vorschläge) bleibt privat. Nichts Persönliches (Passnummern, private Notizen) in geteilte oder Seed-Daten.
- Änderungen an Rechten **immer zuerst in SQL/RLS**, UI nur zusätzlich.
- `render()` überschreibt `#view` komplett → Fokus geht verloren; bei Eingabefeldern nach `keep()` Fokus per `setTimeout(()=>$('id').focus(),30)` wiederherstellen (siehe `tdstdadd`, `sugadd`).
- iOS: `type="date"`-Felder, keine Hover-Abhängigkeit, Safe-Area (`viewport-fit=cover`).
- Der Nutzer arbeitet am iPhone, schreibt per Diktat (Tippfehler wie „Backliste“ = Packliste, „anhacken“ = anhaken).

---

## 14. Testen

- Lokal reicht ein Browser mit der Datei (`file://…/index.html`), „Ohne Anmeldung“ für Einzelnutzer-Tests.
- `tests/team-mock.js`: Playwright (Chromium) mit **gemocktem Supabase** über `context.route()` – bildet Auth, `app_data`, `shared_missions` (inkl. Versionierung und RLS-Logik), `team_pool`, `team_logins`, `team_admins` und die RPCs nach. Spielt durch: Admin übernehmen, Migration alter Einsätze, Zuordnung, Einsatz mit Kollegen anlegen, Nur-Ansicht, To-do entfernen, Kollegen hinzufügen/entfernen, nicht zugeordnete Namen blockiert, Abschließen, Löschen durch Ersteller.
  Ausführen: `npm i -D playwright && npx playwright install chromium && node tests/team-mock.js` – erwartet am Ende `errors []`.
- SQL wurde gegen ein lokales Postgres 16 mit Auth-Stub (`auth.users`, `auth.uid()` aus `request.jwt.claim.sub`, Rolle `authenticated`) geprüft: Fremder sieht nichts; Team sieht alles; Nicht-Eingetragener kann nicht ändern; Eingetragener kann ändern, aber nicht löschen; nach Selbst-Entfernen keine Rechte mehr; nur Admin kann zuordnen.

---

## 15. Entscheidungen und offene Punkte (Wunschliste des Nutzers)

- Packlisten-Auswahl: **Layout A (Aufklappliste)** gewählt; B/C/D bereithalten.
- Persönliche Liste: jeder sieht nur seine eigene („vorerst“).
- Vorlagen-Editor ist ein kleines ausklappbares Detail; kann entfernt werden, falls er nicht gefällt.
- Standard-To-do-Liste startet leer und wird vom Nutzer selbst befüllt.
- Löschen von Team-Einsätzen nur durch Ersteller; Zuordnung Login ↔ Name nur durch Gertsch.
- Vorschlag (noch nicht umgesetzt): sichtbare Versionsnummer + automatische Update-Erkennung gegen iPhone-Cache.
- Aufräumen möglich: alter Code-Beitritt (9.5), Tabelle `mission_members`.

---

## 16. Schwester-App „Urlaubs-Checkliste“ (`urlaub/index.html`)

Kopie dieser App für private Urlaube. URL: https://gertsch122.github.io/Einsatz-Checkliste/urlaub/ (gleiches Repo, eigener Ordner, keine eigene Einrichtung nötig).
Erzeugt aus `index.html` vom 21.12.2026. Änderungen an der Einsatz-App werden **nicht** automatisch übernommen: Fixes bei Bedarf in beide Dateien einbauen.

Unterschiede zur Einsatz-Checkliste:
- **Begriffe:** Einsatz → Urlaub, Einsätze → Urlaube (Route `#urlaube`, `viewUrlaube`). Interne Namen wie `missions` und `curM` bleiben gleich.
- **Speicher getrennt:** localStorage-Präfix `ul_` statt `ck_` (gleiche Domain!), `APP_ID='urlaub'` in `app_data`. Gleiches Supabase-Login.
- **Kein Kollegen-Pool, stattdessen Einladen per Code/Link** (wie der alte Code-Beitritt): eigene Tabellen aus `supabase/05-urlaub-teilen.sql` (`urlaub_shared`, `urlaub_members`, `urlaub_files`, RPC `join_urlaub`). Niemals `shared_missions`/`team_*` verwenden, sonst sehen die Kollegen die Urlaube.
  - Regeln (RLS): Zugriff haben der Ersteller und alle Beigetretenen (`urlaub_access`). **Alle dürfen alles bearbeiten** (`canEdit` ist immer wahr, kein Nur-Ansicht-Modus). Löschen und Mitglieder entfernen darf nur der Ersteller. Austreten darf jeder selbst. Ändern ist nur bei `data/version/updated_at` erlaubt (Spalten-Grant).
  - Ablauf: Urlaub bearbeiten (oder Karte → „👥 Einladen“) → „Personen einladen“ (`shShare`: Zeile anlegen und Ersteller per `join_urlaub` eintragen) → Code + „📨 Einladung senden“ (`sendInvite`: Web Share/Kopieren, Link `…/urlaub/#join=CODE`).
  - Der Link speichert den Code in `ul_join`, zeigt die Anmeldung und danach unter Urlaube „🔑 Einladung annehmen“ mit vorausgefülltem Code (`joingo` → `shJoin`).
  - Mitglieder: `m.members` aus `urlaub_members`, Entfernen per Zwei-Tipp (`memrm`). „Teilen beenden“ (Ersteller) bzw. „Urlaub verlassen“ (`shend*`). Hat jemand keinen Zugriff mehr, verschwindet der Urlaub auf seinen Geräten (`lost`, mit Hinweis).
  - Sync wie in 9.3 (`shSync`, 3-Wege-Merge, Verlauf). `SH_KINDS` enthält zusätzlich `docs`. Mitreisende (`m.team`, Freitext) werden mitgeteilt. Wer beitritt, wird dort eingetragen.
  - Fehlt das SQL, setzt `shMissing` → `shSetup=false`, und die App zeigt „Einmalige Einrichtung nötig“ mit „SQL kopieren“ (lädt `../supabase/05-urlaub-teilen.sql`), dem Link zum Supabase-SQL-Editor und „Nochmal versuchen“.
- **Gemeinsame und persönliche Listen:** Packliste wie in der Einsatz-App mit „Gemeinsam · n | Meine Liste · n“ (`listSel`, `packFor`, `imv`). Zusätzlich gibt es To-dos doppelt: `m.todos` (gemeinsam, in `SH_KINDS`) und `m.ptodos` (persönlich, **nie** geteilt). Auswahl über `tdSel(m)` (Zustand `todoFor`, Aktion `todofor`), Zugriff über `TK()`/`TL(m)`, Verschieben per `tdmv` („⇄ In meine To-dos / In gemeinsame To-dos“, neue id). Zähler und Übersicht nutzen `allTd(m)` (beide Listen). Im PDF sind persönliche To-dos mit „(persönlich)“ markiert.
- **Stückweise aus der gemeinsamen Liste nehmen:** Ein gemeinsamer Gegenstand behält immer seine volle Anzahl. Im Detail „🎒 Stück in meine Liste“ (`itake`, Feld `tk_<id>`) legt in `pitems` einen verknüpften Eintrag mit `src=<id der gemeinsamen Zeile>` an (oder erhöht dessen Anzahl). Die Zeile zeigt dann z. B. „1 noch frei · Anna 2 · du 1“ (`takesOf`, `freeOf`). Damit die anderen das sehen, wird aus den eigenen verknüpften pitems in `syncTakes(m)` (läuft in `save()` und am Anfang von `shSync`) die geteilte Liste `m.takes=[{id:'<item>|<userId>',item,uid,who,nm,n}]` abgeleitet (`SH_KINDS` enthält `takes`). Persönliche Notizen, Status und Seriennummern bleiben privat. „↩ Zurück in die gemeinsame Liste“ (`iback`) löscht den eigenen Eintrag. Die Anzahl eines verknüpften Eintrags ist auf die freien Stück begrenzt. Die gemeinsame Anzahl kann nicht unter die vergebenen Stück gesenkt werden. Das alte „⇄ In meine Liste“ (`imv`) gibt es nur noch für persönliche, nicht verknüpfte Einträge (→ gemeinsame Liste).
- **Leerer Start:** `DEF.catalog`/`cats` leer, kein Waffen-Katalog. Im Hinzufügen-Panel kann man per „+ Kategorie“ (`acccat`, Feld `accCatNew`) eine Kategorie anlegen. To-do-Vorschläge im `SEED`: Reisepass, Visum, Impfungen, Versicherung, Airalo, Protegear, SIM-Karte (IKT). Favoriten-Länder sind Urlaubsländer.
- **Design:** fröhlich statt taktisch. Schriften Nunito + Pacifico (Titel). Tag: Sand/Meer/Koralle. Nacht: Nachtblau/Sonnenuntergang. Runde Formen, Kopf mit Farbverlauf, Sonne und Welle, Navigation mit 5 Tabs und Emojis. Variablen wie oben, dazu `--hdg --shadow --btnsh --navbg --pill --bar2 --cs`. ROUTEX heißt hier nur „Tankstellen“.
- **Dokumente (Tab `#dokumente`, `viewDokumente`):** PDFs und Fotos je Urlaub (`m.docs=[{id,name,type,size,at,cloud,n}]`).
  - Die Dateien liegen immer in IndexedDB `ul_docs` und sind dadurch offline verfügbar.
  - Mit Login werden sie zusätzlich online gespeichert, als Base64-Teilstücke zu je 700 000 Zeichen. Bei privaten Urlauben in `app_data` (`app='urlaub_doc:<docId>:<n>'`, `d.cloud='app'`), bei geteilten in `urlaub_files` (`d.cloud='t:<uuid>'`).
  - `docSyncAll` verschiebt die Dateien automatisch, wenn ein Urlaub geteilt oder das Teilen beendet wird (`docTarget`/`docLoc`).
  - Andere Geräte laden eine Datei erst beim Öffnen nach (`docDownload`).
  - Fotos über 1,5 MB werden auf 2400 px als JPEG verkleinert. Maximal 20 MB pro Datei.
  - Die Vorschau zeigt Bilder als `<img>` und PDFs im `<iframe>`, dazu „Teilen / Sichern“ (Web Share) und „Öffnen“.
  - Löschen geht per Zwei-Tipp (`docrm`). Wird ein Urlaub gelöscht, werden auch seine Dateien gelöscht. Beim Abmelden wird IndexedDB geleert.
- **Tests:** `tests/urlaub-mock.js` (Dokumente, ein Benutzer) und `tests/urlaub-teilen-mock.js` (Einladen mit zwei Personen und einem Fremden, gemocktes Supabase mit vereinfachter RLS: SQL-Hinweis, Code, Beitritt per Link, gemeinsames To-do und Dokument, Fremder sieht nichts, Entfernen). SQL 05 wurde gegen ein lokales Postgres 16 mit Auth-Stub geprüft, inkl. zweimal ausführen.
- **Offen:** Supabase-Redirect-URL für den Passwort-Reset ggf. um `…/Einsatz-Checkliste/urlaub/` ergänzen.
