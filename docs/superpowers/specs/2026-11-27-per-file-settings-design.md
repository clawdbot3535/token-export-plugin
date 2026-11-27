# Repo-Einstellungen pro Figma-Datei

**Stand:** 27.11.2026 · **Status:** Entwurf

## Warum

Repo-Ziel und Token liegen heute einmal pro Benutzer in `figma.clientStorage` (`tokenexport.settings`,
`tokenexport.token`). Seit es eine Kopie des Kits pro Projekt gibt (TIQO), teilen sich Master und Kopie dieses
Ziel. Wer in der TIQO-Datei auf `tiqo-design-kit` umstellt und vergisst zurückzustellen, exportiert aus dem Master
in das TIQO-Repo oder umgekehrt und überschreibt fremde Tokens.

## Ziel

- Jede Figma-Datei hat ihr eigenes Ziel (Provider, Owner, Repo, Branch, Pfad, Host).
- Der Token wird **pro Repo** gemerkt und nur einmal je Repo eingegeben.
- Das Plugin zeigt immer, wohin es schreibt.

**Nicht-Ziele:** Einstellungen mit anderen Personen teilen. Token in der Datei speichern.
**Darf nicht passieren:** Eine Datei ohne eigene Einstellungen exportiert in das Repo einer anderen Datei.

## Ansätze

| Ansatz | Trade-off | Entscheidung |
|---|---|---|
| A: `clientStorage` mit `figma.fileKey` im Schlüssel | braucht `enablePrivatePluginApi`; Kopien starten leer | **gewählt** (Probelauf: `fileKey` kommt in Master und TIQO an) |
| B: Einstellungen in der Datei (`figma.root.setPluginData`) | Kopien erben das Ziel des Originals, also genau der TIQO-Fehler | verworfen |
| C: global lassen, nur Ziel anzeigen | verhindert den Fehler nicht, macht ihn nur sichtbar | verworfen |

## Entwurf

- Manifest: `enablePrivatePluginApi: true` (in `package.json` → `figma-plugin`).
- Schlüssel:
  - Einstellungen: `tokenexport.settings.file.<fileKey>`
  - Token: `tokenexport.token.repo.<provider>:<host|default>/<owner>/<repo>`
  - Reine Hilfsfunktionen `settingsKey(fileKey)` und `tokenKey(settings)` in `src/settings.ts`, mit Tests.
- **Datei ohne eigene Einstellungen:** Commit und „Import from GitHub“ sind gesperrt und melden „Diese Datei hat
  noch kein Ziel“. Das Formular ist mit den bisherigen globalen Werten vorbelegt, gilt aber erst nach „Save“.
- **Token:** Fehlt für das Repo ein Token, wird beim ersten Speichern der bisherige globale Token übernommen
  (Migration). Danach wird nur noch der Repo-Token gelesen. Die alten globalen Schlüssel bleiben, werden aber nicht
  mehr zum Exportieren benutzt.
- **Ohne `fileKey`** (sollte nicht vorkommen): Git-Aktionen gesperrt, Meldung mit Hinweis. ZIP-Export und lokaler
  Import („Preview from file…“) funktionieren immer, sie brauchen kein Ziel.
- **Anzeige:** oben im Plugin `→ owner/repo · branch` bzw. „kein Ziel für diese Datei“.
- Den Hinweis aus dem Probelauf (`figma.notify` mit `fileKey`) wieder entfernen.

## Dem Umsetzer überlassen

Formulierung der Meldungen, genaue Platzierung der Zielanzeige im UI.
