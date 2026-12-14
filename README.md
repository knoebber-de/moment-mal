# Moment mal – Portfolio-Prototyp

Bildschirmfüllende Startseite mit räumlicher, elliptischer Typografie (Three.js/WebGL). Auf der Bahn läuft der Endlossatz KUNST IST NICHT DESIGN IST NICHT …

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install      # einmalig
npm run dev      # startet den Entwicklungsserver → http://localhost:5173
```

Bedienung:
- Der Schriftzug läuft nach dem Laden sanft an und dreht sich langsam weiter (nicht bei „Bewegung reduzieren“)
- Jede manuelle Bewegung (Band werfen, Mausrad, Pfeiltasten) wird nach dem Loslassen zügig abgebremst und geht ohne Halt in diese Dauerbewegung über, in der zuletzt gewählten Richtung
- Schriftband direkt anfassen und ziehen (Maus oder Finger): hin und her drehen
- Auf der schwarzen Fläche ziehen (Maus oder Finger): Lage des Orbits kippen/drehen
- Mausrad/Trackpad und Pfeiltasten: Schriftzug weiterbewegen; Umschalt + Pfeiltasten: Lage
- Handy zusätzlich: Gerät neigen (nur über HTTPS, siehe unten)
- Asterisk unten rechts: Asterisken aus 18 Schriften (14 Google Fonts lokal eingebunden, dazu die vier der Seite; mit allen Zacken) schneien über die Seite, der Schriftzug wechselt – von der hinteren, unscharfen Seite ausgehend – zu HAPPY NEW YEAR; erneuter Klick schaltet zurück
- Easter-Egg: Handy schütteln oder mit der Maus wild hin und her kritzeln – das Schriftband fliegt in seine Buchstaben auseinander, die einzeln zurückkehren; danach steht es wieder wie direkt nach dem Laden (nicht bei „Bewegung reduzieren“; das Schütteln braucht wie die Neigung HTTPS und auf dem iPhone die Freigabe „Bewegung & Ausrichtung“)
- Easter-Egg auf life: Klick auf den Kopf – er zwinkert kurz mit einem Auge (auch mit Nikolausmütze)
- Klick auf den orangen Mittelpunkt (oder Tab + Enter): generatives Poster im Stil der Schweizer Grafik, jedes Mal neu (DESIGN IST NICHT KUNST IST NICHT DESIGN, in Worten oder mit gezeichnetem ≠, dazu als Erklärung je Poster entweder „Gutes Design funktioniert. Gute Kunst beschäftigt.“ oder „Design muss funktionieren. Kunst muss beschäftigen.“; acht Kompositionen, sieben Farbkombinationen; flach oder mit Struktur als Bänder bzw. Rauch), gerahmt, unter Header und Navigation; Klick aufs Poster oder Esc führt zurück

Neigungssensor am Handy testen (braucht HTTPS):

```bash
npm run handy    # https://<Rechner-IP>:5173 auf dem Handy öffnen, Zertifikatswarnung bestätigen
```

Auf dem iPhone fragt die Seite nach dem ersten Antippen nach Zugriff auf „Bewegung & Ausrichtung“.

## Weitere Befehle

```bash
npm test         # automatischer Browser-Test (Desktop + Mobil), Screenshots in tests/shots/
npm run build    # fertige Dateien nach dist/
npm run preview  # dist/ lokal ansehen
```

## Dateien

- `index.html` – Seitengerüst, Seitentitel, Beschreibung und Share-Vorschau (Open Graph), Logo (Mail-Link), Navigation, Klickfläche des Mittelpunkts
- `public/og-image.png` – Vorschaubild für geteilte Links (1200×630)
- `src/style.css` – Header, Navigation, Vollbild-Layout
- `src/main.js` – 3D-Szene: Schriftband, Perspektive, oranger Punkt (doppelt so groß wie der ● im Logo), Bewegung mit Schwung, Greifen des Bands
- `src/poster.js` – Poster-Generator (acht Kompositionen auf einem Spaltenraster, gezeichnetes ≠, Strukturfelder, Zufallssaat pro Klick); mit Schutz gegen NS-Anmutung: kein Kreis-Emblem in Rot-Weiß-Schwarz und keins mit „SS“, keine Streifenfolge Schwarz-Weiß-Rot, keine Linie als Kreuz durch einen Kreis, keine kreuz- oder hakenkreuzartigen Zellmuster
- `src/snow.js` – Schneefall der Asterisken (lokal eingebundene Schriften, langsam drehend)
- `src/head.js` – Seite life: Gesicht aus großen schwarzen Rasterpunkten über der Vita, blickt immer nach vorn; wendet sich am Desktop dem Cursor zu, lässt sich per Klick/Touch etwas wegdrücken und federt zurück, am Handy leichte Neigung; im Schneemodus fällt ihm eine Nikolausmütze auf den Kopf (einfarbig orangefarbener Stoff, Fellrand und Bommel im selben Raster schattiert; liegt auf der Kopfoberfläche und dreht mit); Klick zwinkert mit dem rechten Auge (aus einem zwinkernden Porträt)
- `src/head-data.js` – die gut 4300 Punkte des Gesichts (einmalig aus dem Halbton-Porträt berechnet, auf dessen eigenem Punktraster; Augen aus einem zweiten, freundlicheren Porträt; Position mit Tiefe, Punktgröße)
- `impressum.html`, `src/legal.js`, `src/legal.css` – Rechtliches: eine Seite „Impressum & Datenschutz“ (Desktop: Datenschutz links, Impressum rechts; Handy: Impressum zuerst), erreichbar über das § unten links; `datenschutz.html` leitet auf `impressum.html#datenschutz` weiter
- `src/asterisk.js` – Form des Asterisks ohne rechten Arm (Eck-Button)
- `src/backdrop.js` – leichte, zweilagige Struktur im Hintergrund (einmalig vorberechnet)
- `src/input.js` – Maus/Touch (Band greifen, Fläche ziehen), Mausrad, Tastatur, Neigungssensor
- `vite.config.js` – HTTPS-Modus für den Handy-Test
- `tests/check.mjs` – automatischer Test

## Veröffentlichen

Die Quelle liegt auf GitHub (knoebber-de/moment-mal), live ist die Seite unter https://knoebber.de
(Hosting: ALL-INKL.COM, Ordner `/knoebber.de/`).

Jede Änderung auf dem Zweig `main` baut GitHub automatisch (`npm run build`) und lädt den Inhalt
von `dist/` verschlüsselt (FTPS) auf den Server – siehe `.github/workflows/veroeffentlichen.yml`.
Niemand muss dafür selbst etwas hochladen. Hochgeladen wird mit dem FTP-Nutzer `f019646d` („GitHub Deploy“, darf nur `/knoebber.de/`);
sein Passwort liegt als GitHub-Secret `FTP_PASSWORD`.

Favicon (oranger Punkt) und Homescreen-Icon (Asterisk) liegen in `public/`.

Die Seite lädt nichts von fremden Servern: alle Schriften liegen in `assets/`, es gibt keine Cookies
und kein Tracking.

Hosting: ALL-INKL.COM. Der Vertrag zur Auftragsverarbeitung besteht seit 04.12.2026 (MembersArea → Stammdaten → Auftragsverarbeitung). Zugriffslogs sind im KAS abgeschaltet (Einstellungen → Logs & Statistiken); wer das ändert, muss die Datenschutzerklärung anpassen.
