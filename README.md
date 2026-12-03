# Fish Banks – Digitaler Prototyp

Dies ist der Code-Anhang zur Seminararbeit **„Theoretische Analyse und
webbasierte Implementierung eines digitalen Prototyps für das Educational
Simulation Game ‚Fish Banks'"** von **Denis Ercan** und **Jonah Schulze**,
Lehrstuhl für Wirtschaftsinformatik und Business Analytics, Julius-Maximilians-
Universität Würzburg.

Die Anwendung ist ein webbasierter, echtzeitfähiger Mehrspieler-Prototyp des
Planspiels *Fish Banks* von Dennis Meadows. Mehrere menschliche und
KI-gesteuerte Teams teilen sich einen gemeinsamen Fischbestand, entscheiden
rundenweise über den Einsatz ihrer Flotte auf drei Fanggebiete und handeln
Schiffe über einen Echtzeit-Auktionsmarkt.

---

## 1. Voraussetzungen

- **Node.js**: `^20.19.0` oder `>=22.12.0` (Anforderung von Vite 8). Getestet
  mit **Node v24.14.0**.
- **npm**: getestet mit **npm 11.9.0** (im Lieferumfang von Node enthalten).

Version prüfen:

```bash
node --version
npm --version
```

---

## 2. Installation & Start

### 2.1 Installation

```bash
git clone <repository-url>
cd fishbanks-game
npm install
```

### 2.2 Entwicklungsmodus (empfohlen)

Die Anwendung besteht aus zwei Prozessen — dem Express/Socket.io-Backend und
dem Vite-Dev-Server für das React-Frontend. Beide müssen laufen.

**Variante A — ein Befehl, beide Prozesse parallel:**

```bash
npm run dev:all
```

**Variante B — zwei Terminals (leichter zu beobachten/debuggen):**

```bash
# Terminal 1 — Backend
npm run server

# Terminal 2 — Frontend
npm run dev
```

Danach im Browser öffnen:

```
http://localhost:5173
```

Das Backend läuft dabei auf `http://localhost:3002` (Socket.io-Verbindung
erfolgt automatisch; siehe `src/hooks/useSocket.js`). Beide Ports sind
Standardwerte ohne weitere Konfiguration.

**Entwicklerwerkzeug „DEV: fast-forward“** (z. B. für Dashboard-Screenshots):
Mit der Umgebungsvariable `DEV_TOOLS=1` zeigt das Spiel dem Host einen Button,
über den die KI alle verbleibenden Runden für jedes Team spielt. In Produktion
(`NODE_ENV=production`, z. B. auf Render) ist er nie aktiv.

```bash
DEV_TOOLS=1 npm run dev:all          # bash / zsh
$env:DEV_TOOLS=1; npm run dev:all    # PowerShell
```

### 2.3 Produktions-Build

```bash
npm run build          # erzeugt dist/ (statisches Frontend)
NODE_ENV=production node server.js
```

Im Produktionsmodus liefert der Node-Server selbst die gebauten
Frontend-Dateien aus `dist/` aus (siehe `server/http.js`) — es läuft dann nur noch ein Prozess auf einem Port.
Standardport ist `3002`, überschreibbar per Umgebungsvariable `PORT` (das
Deployment auf Render, siehe `render.yaml`, setzt z. B. `PORT=10000`).

### 2.4 Umgebungsvariablen (optional)

`.env.example` zeigt die unterstützten Variablen:

```
PORT=3002
CORS_ORIGIN=http://localhost:5173
```

Für den lokalen Dev-Betrieb sind **keine** `.env`-Variablen nötig — die
Defaults in `server/config.js` (`PORT=3002`) und `src/hooks/useSocket.js`
(`http://localhost:3002`) reichen aus. `PORT` und `CORS_ORIGIN` sind nur für
abweichende Deployment-Umgebungen relevant.

### 2.5 Tests

```bash
npm test               # Vitest (Regeln, Golden-Test, Render-Smoke-Tests) + Socket-Checks
npm run test:unit      # nur Vitest
npm run test:checks    # nur scripts/checks/*.mjs (startet jeweils einen echten Server)
npm run test:layout    # Layout-Check im Browser (Dev-Server, 390–1920 px)
npm run test:prod      # Produktions-Smoke-Test im Browser (Build + NODE_ENV=production)
```

`test:layout` und `test:prod` brauchen Playwright, das bewusst nicht in
`package.json` steht: `npm i --no-save playwright && npx playwright install chromium`.

- `scripts/prod-smoke.mjs` (`npm run test:prod`) — baut das Frontend
  (`npm run build`), prüft, dass sich keine JS-Chunks in `dist/assets`
  gegenseitig (zirkulär) importieren, startet `NODE_ENV=production node
  server.js` auf einem freien Port und spielt im Browser je ein Spiel mit
  10 Runden in „Full information" und „Original (hidden stock)": alle Runden
  bestätigen, Dashboard/Reports/Market öffnen, Endbildschirm („Play Again")
  erreichen. Schlägt bei jedem Seitenfehler oder Konsolenfehler fehl. Fängt
  Build-Fehler ab, die der Dev-Server (und damit `test:layout`) nicht zeigt.

- `tests/rules.test.js` — Unit-Tests der Kernregeln (Fischwachstum, Fang je
  Zone, Fangobergrenze, Zuteilungsprüfung, Zinsen, Bestelllimit,
  Auslieferung, Marktpreis, Kollapsschwelle).
- `tests/visibility.test.js` / `tests/aiView.test.js` — Informationsmodus:
  im Modus „Original (hidden stock)" erreicht kein verdeckter Wert ein Team,
  im Modus „Full information" alles; KI entscheidet auf derselben
  Information wie ein menschliches Team.
- `tests/settings.test.js` — Instructor Settings → Raumeinstellungen,
  serverseitige Prüfung.
- `tests/golden.test.js` — die geseedete Simulation muss exakt
  `tests/golden/sim-seeded-2runs.md` (Standardeinstellungen) bzw.
  `tests/golden/sim-seeded-2runs-hidden.md` (verdeckter Bestand) ergeben.
  Nur nach einer bewusst freigegebenen Regeländerung neu erzeugen:
  `npm run test:golden:update`.
- `scripts/checks/` — Socket-Level-Checks (Stabilität, Rejoin, Auktion,
  Dev-Tools, Einstellungen, Sichtbarkeit) gegen den echten Server (`server.js`).

Geseedete Gesamtsimulation (Tabellen für die Arbeit):
`NODE_OPTIONS=--import=./scripts/seed-random.mjs node scripts/simulate.mjs . 20`
(optional drittes Argument `default` | `hidden` | `all`: nur die Szenarien
mit voller Information, nur die mit verdecktem Bestand — `all-hard-hidden`,
`mixed-hidden` — oder beide; Standard `all`)

---

## 3. Projektstruktur

```
fishbanks-game/
├── server.js                      # Einstiegspunkt des Backends (Express + Socket.io starten)
├── server/                        # Backend-Module (autoritative Spiellogik)
│   ├── config.js                  #   Umgebungsvariablen und Konstanten
│   ├── http.js                    #   Express: /health, /rooms, statisches Frontend
│   ├── rooms.js                   #   Raumverwaltung im Speicher, Slots, Aufräumen
│   ├── validation.js, safety.js   #   Eingabeprüfung, Schutz der Socket-Handler
│   ├── gameState.js               #   Anfangszustand einer Partie
│   ├── round.js                   #   Rundenverarbeitung (Rahmen um src/game/rules.js)
│   ├── auction.js                 #   Live-Auktion, Timer, KI-Bieter
│   ├── session.js                 #   Verlassen, Verbindungsabbruch, Rejoin, Host-Übergabe
│   ├── io.js                      #   Socket.io-Instanz und gemeinsame Sendefunktionen
│   └── handlers/                  #   Socket-Events: lobby.js, game.js, auction.js
├── src/
│   ├── main.jsx                   # React-Einstiegspunkt
│   ├── App.jsx                    # Seiten-Routing (Start → Lobby → Spiel → Ende)
│   ├── hooks/
│   │   ├── useSocket.js           # Socket.io-Client-Verbindung
│   │   ├── useGameSocket.js       # Socket-Events im Spiel (Rundenergebnis, Auktions-Updates, Toasts)
│   │   └── useDecisionDraft.js    # Rundenentscheidung in Vorbereitung (Zonen, Bestellung, Quick Trade)
│   ├── game/                      # Von Client UND Server gemeinsam genutzte Spiellogik
│   │   ├── rules.js               #   Rundenregeln ohne Seiteneffekte (processRoundState):
│   │   │                          #   Fang, Fangobergrenze, Zinsen, Bestellungen, Marktpreis …
│   │   ├── fishLogic.js           #   Spielparameter (GAME_CONFIG), Fischbestandsmodell,
│   │   │                          #   Zuteilungsprüfung, KI-Entscheidungslogik (easy/hard)
│   │   ├── visibility.js          #   teamView(): was ein Team vom Spiel sieht (Informationsmodus)
│   │   ├── stockSignal.js         #   Signal im verdeckten Modus: eigener Fang pro Schiff
│   │   ├── aiView.js              #   Informationsstand der KI (= teamView + eigene Schätzung)
│   │   ├── constants.js           #   Verlaufsschlüssel nw_/rs_<slot>, max. Fang pro Schiff
│   │   ├── ranking.js             #   Rang nach Net Worth (Gleichstand = gleicher Rang)
│   │   ├── session.js             #   Sitzungs-Token für Rejoin
│   │   ├── serverClock.js         #   Serveruhr für Auktions-Countdowns
│   │   ├── listingFormat.js       #   Preisangaben von Auktionslosen (gesamt / pro Schiff)
│   │   ├── adminSettings.js       #   Instructor Settings (Browser) → Raumeinstellungen
│   │   ├── settingsLimits.js      #   erlaubte Werte der Raumeinstellungen (Client + Server)
│   │   └── teamColors.js          #   Team-Farbzuordnung
│   ├── pages/
│   │   ├── StartPage.jsx          # Startbildschirm
│   │   ├── LobbyPage.jsx          # Raum erstellen/beitreten, Warteraum, Host-Einstellungen
│   │   ├── GamePage.jsx           # Hauptspielseite (schlanker Rahmen: Tabs, Zustand, Verdrahtung)
│   │   ├── EndPage.jsx            # Auswertungsdashboard nach Spielende
│   │   └── AdminPage.jsx          # Instructor Settings (Parameter, Informationsmodus)
│   └── components/
│       ├── FishGraph.jsx          # Verlaufsgraph Fischbestand
│       ├── TeamDot.jsx            # Farbpunkt eines Teams
│       ├── icons.jsx              # UI-Icons
│       └── game/                  # Bausteine der Spielseite
│           ├── DashboardTab.jsx   #   Tab 1: TeamCards, FishStockPanel, AllocationPanel,
│           │                      #   ZoneStats, OrderPanel
│           ├── ReportsTab.jsx     #   Tab 2: Jahresberichte, Fischerei-Daten (+ ReportCharts)
│           ├── MarketTab.jsx      #   Tab 3: AuctionPanel/AuctionListingCard, QuickTrade,
│           │                      #   FleetOverview, MarketCharts, AuctionHistory
│           ├── RoundSummaryModal.jsx # Rundenergebnis-Popup
│           └── GameHeader.jsx, AuctionToasts.jsx, chartTheme.js
├── scripts/
│   ├── simulate.mjs               # Headless-Simulation gegen den echten Server
│   ├── seed-random.mjs            # deterministisches Math.random für geseedete Läufe
│   ├── golden.mjs                 # Golden-Snapshot der geseedeten Simulation
│   └── checks/                    # Socket-Level-Checks (npm run test:checks)
├── tests/                         # Vitest-Tests (npm run test:unit)
├── index.html                     # Vite-Einstiegspunkt
├── vite.config.js                 # Vite-Konfiguration (React + Tailwind Plugin, eigener Charts-Chunk)
├── render.yaml                    # Deployment-Konfiguration (Render.com)
└── package.json
```

---

## 4. Spielablauf – Kurzanleitung

1. **Raum erstellen (Host):** Auf der Startseite „Create Game" wählen, Namen
   eingeben, „Create Room" klicken.
2. Der Host erhält einen **vierstelligen Raumcode** (z. B. `ABCD`), den er an
   die übrigen Teams weitergibt.
3. **Beitreten:** Weitere Spieler:innen wählen „Join Game", geben ihren Namen
   und den Raumcode ein.
4. Im Warteraum kann der Host **Rundenzahl** (10/15/20), **KI-Schwierigkeit**
   (Easy/Hard), Startkapital und Startflotte einstellen.
5. **Freie Plätze** (bis zur eingestellten Teamzahl) werden automatisch von
   **KI-Teams** aufgefüllt — es muss nicht auf weitere menschliche
   Mitspieler:innen gewartet werden.
6. Der Host startet die Partie über „Start Game". Danach entscheidet jedes
   menschliche Team pro Runde über Flottenverteilung (Hafen/Küste/Tiefsee),
   Schiffskäufe/-verkäufe und Neubestellungen und reicht seine Entscheidung
   ein; sobald alle menschlichen Teams eingereicht haben, verarbeitet der
   Server die Runde.

---

## 5. Reproduktion der Abbildungen aus der Arbeit

### Abbildung 1 — Echtzeit-Auktionsmarkt

1. Eine laufende Partie starten (siehe Abschnitt 4; ein Raum mit mindestens
   einem menschlichen Team reicht, freie Plätze übernimmt die KI).
2. In der Spielansicht oben den Tab **„Market"** öffnen.
3. Im Bereich **„Ship Auction"** unter „List Ships for Sale" eine Stückzahl
   und einen Mindestpreis eingeben und auf **„List for Auction"** klicken —
   das eigene Schiff erscheint sofort als Live-Angebot.
4. Sobald ein (menschliches oder KI-)Team ein Gebot abgibt, startet ein
   20-Sekunden-Timer; weitere Teams können in Echtzeit nachbieten oder
   passen. KI-Teams reagieren mit einer kurzen, zufälligen Verzögerung
   von ca. 1,8–5 s.
5. Für den Screenshot/die Abbildung genügt es, mit zwei Browser-Fenstern
   (oder einem zweiten Gerät) demselben Raum als zwei unterschiedliche Teams
   beizutreten und gegeneinander zu bieten — so sind beide Seiten des
   Live-Marktes sichtbar.

### Abbildung 2 — Auswertungsdashboard

1. Eine Partie mit **kurzer Rundenzahl** (10 Runden reicht) starten, um sie
   zügig durchzuspielen.
2. Jede Runde die eigenen Entscheidungen einreichen (KI-Teams entscheiden
   automatisch) und mit „Weiter"/„Next Round" bestätigen, bis die maximale
   Rundenzahl erreicht ist (das Spiel läuft immer bis zur letzten Runde).
   Schneller: Server mit `DEV_TOOLS=1` starten und als Host
   „DEV: fast-forward" klicken (siehe 2.2).
3. Nach Spielende wechselt die Anwendung automatisch zum
   **Auswertungsdashboard** (`EndPage.jsx`) mit Rangliste nach Net Worth,
   Nachhaltigkeitsscore, Vergleich zum theoretischen Optimalergebnis,
   „Key Moments" des Spielverlaufs und dem Verlaufsgraph des Fischbestands.

---

## 6. Bekannte Einschränkungen

- **Kein persistenter Spielzustand:** Räume, Lobbys und laufende Partien
  werden ausschließlich im Arbeitsspeicher des Node-Prozesses gehalten
  (`server/rooms.js`, `Map` `rooms`). Ein Server-Neustart löscht alle aktiven
  Partien; es gibt keine Datenbank-Anbindung. Inaktive Räume werden
  serverseitig nach 10–60 Minuten automatisch aufgeräumt.
- **Informationsmodus** (seit Schritt 3c, Host wählt in der Lobby):
  „Full information" (Standard, alle sehen alles) oder „Original (hidden
  stock)": Während des Spiels sieht ein Team weder Fischbestand, Dichte,
  Gesamtfang, Wachstum noch Wetter, sondern nur den eigenen Fang pro Schiff
  vergangener Runden; Flotten der anderen Teams bleiben sichtbar, deren
  Fänge, Kontostände und Net Worth nicht. Umgesetzt allein serverseitig in
  `teamView()` (`src/game/visibility.js`): verdeckte Werte werden als `null`
  gesendet, die Oberfläche zeigt „hidden". KI-Teams entscheiden auf
  derselben Information (eigene Schätzung aus dem eigenen Fang pro Schiff,
  `src/game/aiView.js`); hatten sie 2 Runden lang kein Schiff auf See,
  schicken sie 1 Schiff an die Küste, um ein neues Signal zu bekommen
  („Probe Ship"). Am Spielende wird alles
  aufgedeckt (Diagramm „This Was the Real Stock" auf dem Auswertungs-
  dashboard).
- **Instructor Settings** (`AdminPage.jsx`, seit Schritt 3c angebunden):
  Gespeichert im Browser (`localStorage`), beim Erstellen eines Raums mit
  übertragen und, im Warteraum geöffnet, auf den bestehenden Raum
  angewendet. Der Server prüft jeden Wert gegen
  `src/game/settingsLimits.js` und verwirft ungültige (dann gilt der
  Standardwert). Unverändert entsprechen sie exakt den Standardparametern.
  Die „Persönlichkeit" der KI-Slots ist nur konzipiert und wird vom Spiel
  nicht ausgewertet.

---

## 7. Verwendete Bibliotheken

| Bibliothek | Version | Verwendung |
|---|---|---|
| React | 19.2.6 | UI-Framework |
| React DOM | 19.2.6 | React-Rendering |
| Vite | 8.0.13 | Build-Tool & Dev-Server |
| @vitejs/plugin-react | 6.0.2 | React-Support für Vite |
| Tailwind CSS | 4.3.0 | Styling |
| @tailwindcss/vite | 4.3.0 | Tailwind-Vite-Integration |
| Recharts | 3.8.1 | Interaktive Diagramme (Verlaufsgraph, Dashboard) |
| Express | 5.2.1 | HTTP-Server (Backend) |
| Socket.io | 4.8.3 | Echtzeit-Kommunikation (Server) |
| Socket.io-client | 4.8.3 | Echtzeit-Kommunikation (Client) |
| cors | 2.8.6 | CORS-Konfiguration für das Backend |
| ESLint | 10.4.0 | Linting (Entwicklung) |
| concurrently | 9.2.1 | Parallelstart von Client & Server (Entwicklung) |
| nodemon | 3.1.14 | Automatischer Server-Neustart (Entwicklung) |

Vollständige Versionsangaben inkl. transitiver Abhängigkeiten:
`package-lock.json`.
