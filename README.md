# HP 12C Web Simulator

Eine eigenständige HTML/CSS/JavaScript-Simulation des Finanz-Taschenrechners HP 12C. Die App läuft vollständig im Browser, benötigt keine externen Bibliotheken, kein CDN und keinen Build-Schritt.

## Start

`index.html` in einem aktuellen Browser öffnen. Alternativ im Projektverzeichnis:

```bash
python3 -m http.server 8000
```

Danach `http://localhost:8000` aufrufen. Alle Berechnungen erfolgen lokal; Register und Einstellungen werden, soweit der Browser dies erlaubt, in `localStorage` gespeichert.

## Funktionen

- RPN mit vier Stack-Ebenen X, Y, Z und T, ENTER, LAST X, R↓, x↔y, CHS, CLx und EEX
- Grundrechenarten, Prozentrechnung, Potenzen, Wurzeln, Logarithmen, Exponentialfunktion, Fakultäten sowie Ganzzahl- und Nachkommaanteil
- Speicher R0–R9 und TVM-Register mit STO/RCL und Registerarithmetik
- TVM: n, i, PV, PMT und FV, iterative Berechnung von n und i, BEGIN/END, 12×/12÷, AMORT und einfache Zinsen
- Cashflows mit CF0, CFj und Nj sowie NPV und IRR
- Statistik mit Σ+ und Σ− über g Σ+, Mittelwert, Stichprobenstandardabweichung, gewichteter Mittelwert, linearer Regression, Prognosen und Korrelation
- Datumswerte mit D.MY/M.DY, tatsächlichen Kalendertagen oder 30/360, Datumsdifferenzen und DATE-Offset inklusive Wochentag
- Dezimalstellen f 0 bis f 9, wissenschaftliche Darstellung, physische Tastatur mit aktiven Shift-Anzeigen, Hilfedialog und geführte Beispiele
- Klassische 4×10-Tastatur mit zusammenhängendem Ziffernblock, hoher ENTER-Taste sowie goldenen f- und blauen g-Beschriftungen; auf schmalen Displays horizontal scrollbar
- Barrierärmere Werkbank-Tabs mit Pfeiltasten-, Pos1-/Ende-Bedienung und ARIA-Zuständen sowie optimierte Touch-Bedienung

## RPN-Schnellstart

Die Eingabe erfolgt ohne Gleichheits-Taste:

```text
2 ENTER 3 +       → 5
10 ENTER 4 /      → 2,5
2 ENTER 3 + 4 ×   → 20
```

Bei TVM werden vier bekannte Größen eingegeben und gespeichert; die Taste der gesuchten fünften Größe wird ohne neue Zahleneingabe gedrückt. Beispiel für eine monatliche Rate:

```text
f CL FIN, g END
30 g n             → 360 Monate
6 g i              → 0,5 % pro Monat
250000 PV
0 FV
PMT                → etwa −1.498,8763
```

Die Vorzeichen folgen der HP-Logik: Ein erhaltener Kredit ist positiv, die gezahlten Raten sind negativ.

## Tastatur

| Taste | Funktion |
| --- | --- |
| `0`–`9`, `.` oder `,`, `Enter` | Ziffern, Dezimalpunkt, ENTER |
| `+`, `-`, `*`, `/` | Grundrechenarten |
| `f` / `g` | goldene / blaue Shift-Ebene |
| `a` / `o` | Σ+ / ON; `g` dann `a` für Σ− |
| `←` / `→`, `Pos1` / `Ende` | Werkbank-Tabs wechseln |
| `n`, `i`, `p`, `m`, `v` | n, i, PV, PMT, FV |
| `h` / `c` | CHS / CLx |
| `s` / `r` | STO / RCL |
| `e`, `q`, `w` | EEX, R↓, x↔y |
| `Backspace` / `Esc` | letzte Ziffer löschen / CLx |

## Tests

Vorausgesetzt wird eine aktuelle Node.js-Version mit `node:test`:

```bash
node --test tests/core.test.cjs
```

Die 40 Tests prüfen unter anderem HTML- und JavaScript-Syntax, die klassische 4×10-Tastenmatrix samt Shift-Beschriftungen und -Aktionen, Tastaturkürzel, Tab-Interaktionen, DOM-Aufbau und ARIA-Zustände, RPN-Stackverhalten, TVM-Referenzwerte, NPV/IRR, Statistik, Regression, Datumsfunktionen, Speicher und Fehlerfälle. Sie ersetzen keinen visuellen Test in verschiedenen Browsern.

## Projektstruktur

```text
index.html             vollständige App mit inline CSS und JavaScript
tests/core.test.cjs    automatisierte Tests der Rechen-, Stack- und UI-Logik
README.md              Dokumentation
```

## Grenzen

Dies ist eine unabhängige Lern- und Rechensimulation, keine offizielle HP-Anwendung und keine exakte Emulation jeder Hardware-Eigenheit. Nicht implementiert sind Programmierung, PRICE/YTM, Abschreibungen sowie die vollständige Odd-Periods-Logik. Statistik- und Cashflow-Speicher werden in der Oberfläche didaktisch getrennt von R0–R9 dargestellt; ihre hardwareseitigen Überschneidungen werden nicht abgebildet. Die App ist keine Anlage- oder Kreditberatung.

HP und HP 12C sind Marken ihrer jeweiligen Inhaber.

## Referenzen

- [HP 12C User’s Guide](https://www.hp.com/ctg/Manual/c00363319.pdf)
- [HP 12C Quick Start Guide](https://www.hp.com/ctg/Manual/c01798099.pdf)
- [Finseth HP-12C-Tastenreferenz](https://www.finseth.com/hpdata/hp12c.php)

## Repository klonen

```bash
git clone https://github.com/karoseven/hp-12c-web-simulator.git
cd hp-12c-web-simulator
```

Das Repository ist öffentlich; das Klonen ist ohne GitHub-Anmeldung möglich.
