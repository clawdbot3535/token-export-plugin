# Token-Prüfung im Plugin (gemeinsames Paket `token-check`)

**Stand:** 28.11.2026 · **Status:** Entwurf

## Warum

`npm run check` im Kit-Repo prüft Kontrast (WCAG 1.4.3 / 1.4.11), Alias-Rollen, Mode- und State-Parität. Das passiert
erst nach dem Export, im Terminal. Fehler fallen also erst auf, wenn sie schon im Repo sind. Außerdem liegt
`scripts/check/` als identische Kopie in `figma-design-kit` und `tiqo-design-kit` (jede weitere Projektkopie verdoppelt
sie wieder).

## Ziel

- Das Plugin zeigt in Figma dieselben Befunde wie `npm run check`, bevor exportiert wird.
- Die Prüfregeln gibt es genau einmal, in einem Paket, das Plugin und alle Kit-Repos benutzen.

**Nicht-Ziele:** Prüfen, welcher Text auf dem Canvas auf welcher Fläche liegt (das machen Stark/Contrast).
Neue Regeln in diesem Schritt. Export sperren.
**Darf nicht passieren:** Plugin und `npm run check` kommen für dieselben Tokens zu unterschiedlichen Ergebnissen.

## Ansätze

| Ansatz | Trade-off | Entscheidung |
|---|---|---|
| A: eigenes Repo `d56de/token-check`, als Git-Abhängigkeit mit Tag | eine Quelle, Versionen nachvollziehbar; Kit-Repos brauchen `npm install` statt Kopie | **gewählt** |
| B: Paket in `design-kit-engine/shared` | kein neues Repo, aber Plugin und Kits hängen dann am ganzen Engine-Repo | verworfen |
| C: Regeln ins Plugin kopieren | am schnellsten, aber drei Stände, die auseinanderlaufen | verworfen |

## Entwurf

**Paket `token-check`** (neues Repo `d56de/token-check`, privat):
- Inhalt: die bisherigen reinen Teile von `scripts/check/` und `scripts/tokens/load.ts` ohne `node:fs`:
  `color`, `context`, `finding`, `resolve-mode`, `rules/*`, `parseConfig`/`applyIgnores`/`validateConfigTokens`,
  `flattenFile`, `runCheck(tokens, config)`.
- Neue Einstiegsfunktion `checkFiles(files: { name: string; json: unknown }[], config?: CheckConfig): CheckResult`
  (Dateinamen wie im Repo, z. B. `light.tokens.json`).
- Läuft in Node und im Figma-Sandbox-JS: keine Node-APIs, keine Laufzeit-Abhängigkeiten.
- Ausgeliefert als gebautes JS + `.d.ts` in `dist/`, im Tag eingecheckt (keine `prepare`-Builds bei der Installation).
- Die bestehenden Tests aus `figma-design-kit` ziehen mit um.

**Kit-Repos** (`figma-design-kit`, `tiqo-design-kit`, künftige Kopien):
- `"token-check": "github:d56de/token-check#v1.0.0"`.
- `scripts/check/` und die reinen Teile von `load.ts` werden gelöscht. Im Repo bleiben nur Datei lesen, `check.config.json`
  laden und die Konsolen-/JSON-Ausgabe (`check-kit.ts`, `report.ts`).
- **Abnahme:** `npm run check` liefert vorher und nachher exakt dieselbe Ausgabe (Master: 0 Fehler / 160 Warnungen,
  TIQO: 156 Warnungen).

**Plugin** (`figma-token-export`):
- Neuer Tab **„Prüfen“**: `collect()` → `buildExport()` → `checkFiles(files, config)`. So prüft das Plugin genau die
  Dateien, die es exportieren würde.
- `check.config.json` (Paare, Flächen, Ausnahmen) wird über das Datei-Ziel (`gitTarget`) aus dem Repo geladen.
  Ohne Ziel oder offline: Prüfung ohne Konfiguration, mit Hinweis „ohne check.config.json – Ausnahmen fehlen“.
- Liste nach Schwere (Fehler, Warnung), dann Regel. Je Zeile: Token, Mode, Meldung, Hinweis. Klick auf den
  Token-Namen wählt die Variable aus, sofern Figma das zulässt (sonst wird der Name in die Zwischenablage kopiert).
- Beim Commit: gibt es Fehler, zeigt das Plugin vorher die Anzahl mit „Trotzdem committen“. Warnungen unterbrechen nicht.

## Dem Umsetzer überlassen

Wie der Tab aussieht und wo die Zahlen stehen, Wortlaut der Meldungen im UI, Ordnerstruktur im Paket.
