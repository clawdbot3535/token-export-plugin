# Token-Prüfung im Plugin – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prüfregeln aus `figma-design-kit/scripts/check` in ein Paket `token-check` verschieben, das beide Kit-Repos und das Plugin benutzen; im Plugin ein Tab „Prüfen“.

**Architecture:** `token-check` enthält nur reine Funktionen (kein `node:*`). Kit-Repos behalten Dateizugriff und Ausgabe. Das Plugin prüft `buildExport(collect()).files` und lädt `check.config.json` über das Datei-Ziel.

**Tech Stack:** TypeScript, Vitest, tsx (Kits), create-figma-plugin/Preact (Plugin). Plugin-Build mit `fnm exec --using=22 npm run build`.

**Spec:** `docs/superpowers/specs/2026-11-28-token-check-design.md`

## Global Constraints

- Paket-Repo `d56de/token-check`, privat; Einbindung `"token-check": "github:d56de/token-check#v1.0.0"`.
- Paket ohne Node-APIs und ohne Laufzeit-Abhängigkeiten; `dist/` (JS + `.d.ts`) im Tag eingecheckt.
- `npm run check` vorher = nachher, Zeichen für Zeichen (Master 0 Fehler / 160 Warnungen, TIQO 156 Warnungen).
- Plugin sperrt nie: Fehler → Rückfrage „Trotzdem committen“, Warnungen → keine Rückfrage.
- Commits macht Christian im eigenen Terminal (Signieren); Claude stellt Dateien bereit und schreibt die Nachricht nach Scratchpad.

## Review Focus

1. Export-Dateien des Plugins weichen vom Repo ab (zusätzliche Datei wie `wireframe-meta.tokens.json`, fehlende Datei) → unbekannte ignorieren, fehlende als klare `TokenError`-Meldung (Test in Task 1).
2. `check.config.json` fehlt (404) oder Netzwerkfehler → Prüfung ohne Konfiguration plus Hinweis, Tab bleibt nutzbar (Test in Task 4).
3. Konfiguration nennt Tokens, die es in der Datei nicht gibt (`ConfigError`) → Meldung im Tab statt leerer Liste (Test in Task 4).
4. Paket-Bundle enthält `node:`-Import → Plugin-Build bricht (Test in Task 1).
5. Gleiche Tokens, gleiche Befunde: Plugin-Ergebnis für die exportierten Dateien = `npm run check` auf denselben Dateien (manuell in Task 4).

---

### Task 1: Paket `token-check`

**Files:** neues Repo `~/Dev/token-check`: `src/` (aus `figma-design-kit/scripts/check/{color,context,finding,resolve-mode,config}.ts`, `rules/*`, reine Teile aus `scripts/tokens/load.ts`, `runCheck` + `computeStats`/`countOf` aus `check-kit.ts`/`report.ts`), `src/index.ts`, `test/` (aus `figma-design-kit/test/check/*` außer `check-kit.test.ts`, plus `load.test.ts` für `flattenFile`), `package.json`, `tsconfig.json`

**Interfaces – Produces** (Export aus `src/index.ts`):
- unverändert übernommen: `Token`, `TokenFile`, `TOKEN_FILES`, `LAYOUT_FILES`, `layerOf`, `flattenFile`, `TokenError`, `CheckConfig`, `EMPTY_CONFIG`, `parseConfig`, `ConfigError`, `Finding`, `Severity`, `CheckResult`, `runCheck(tokens, config): CheckResult`, `countOf`, `computeStats`, `MODES`, `Mode`
- neu: `checkFiles(files: readonly { name: string; json: unknown }[], config?: CheckConfig): CheckResult` – Name `<file>.tokens.json`; unbekannte Namen ignorieren; fehlt eine aus `TOKEN_FILES` → `TokenError("Token-Datei fehlt: <name>")`; `config` default `EMPTY_CONFIG`.
- `loadConfig`/`loadTokens`/`readJson` (fs) gehören **nicht** ins Paket.

- [ ] Tests verschieben, `import`-Pfade auf `../src/...` umstellen; neu: `checkFiles` mit Fixture-Dateien + Extradatei `wireframe-meta.tokens.json` = `runCheck(flatten…)`; fehlt `dark.tokens.json` → wirft `TokenError` mit „dark.tokens.json“; Test „dist enthält kein `node:`“ (liest `dist/**/*.js`).
- [ ] `npx vitest run` → FAIL (Quellen fehlen).
- [ ] Quellen übernehmen (Inhalt unverändert bis auf Imports), `checkFiles` ergänzen. `tsconfig`: `rewriteRelativeImportExtensions: true`, `declaration: true`, `outDir: dist`; Script `build: tsc -p .`.
- [ ] `npm run build && npx vitest run && npx tsc --noEmit` → grün.
- [ ] Christian: `gh repo create d56de/token-check --private --source . --push`, dann `git tag v1.0.0 && git push --tags`.

### Task 2: `figma-design-kit` auf das Paket umstellen

**Files:** Modify `package.json`, `scripts/check-kit.ts`, `scripts/check/report.ts` (bleibt, Imports aus `token-check`), `scripts/tokens/load.ts` (nur noch `loadTokens`/`readJson`, Rest re-exportiert aus `token-check`, damit `build-tokens.ts` unverändert bleibt), `scripts/check/config.ts` → nur `loadConfig`; Delete übrige `scripts/check/*`, `scripts/check/rules/`, verschobene Tests

**Interfaces – Consumes:** alles aus Task 1.

- [ ] Vorher: `npm run check > /tmp/…/check-before.txt`.
- [ ] Umstellen, `npm install`.
- [ ] `npm run build && npm run check > check-after.txt && diff check-before.txt check-after.txt` → kein Unterschied; `npx vitest run`, `npm run typecheck` → grün.
- [ ] Commit-Nachricht in Scratchpad; Christian committet.

### Task 3: `tiqo-design-kit` umstellen

Wie Task 2 im TIQO-Repo (gleiche Dateien, dort identische Kopie). Abnahme: `diff` leer, 156 Warnungen.

### Task 4: Plugin – Tab „Prüfen“ und Commit-Rückfrage

**Files:** Modify `package.json`, `src/git/provider.ts` (+ `github.ts`, `gitlab.ts`), `src/main.ts`, `src/ui.tsx`; Create `src/check.ts`, `src/check.test.ts`, `src/ui/CheckPanel.tsx`

**Interfaces:**
- `GitProvider.readText(req: { owner; repo; branch; filePath; token; host? }): Promise<string | null>` – 404 → `null`, sonst Fehler werfen.
- `configPath(settingsPath: string): string` → Elternordner von `path` + `/check.config.json` (`"tokens"` → `"check.config.json"`, `"kit/tokens"` → `"kit/check.config.json"`).
- `runPluginCheck(files: ExportFile[], rawConfig: string | null | Error): { result?: CheckResult; notice?: string; error?: string }` in `src/check.ts`:
  - `null` oder `Error` → `checkFiles(files)`, `notice: "ohne check.config.json – Ausnahmen fehlen"`
  - ungültiges JSON / `ConfigError` / `TokenError` → `error: <message>`, kein `result`
- Nachrichten: UI → `RUN_CHECK`; main → `CHECK_RESULT { findings, errorCount, warnCount, notice?, error? }`. `COMMIT` mit `force?: boolean`: ohne `force` und `errorCount > 0` → `COMMIT_NEEDS_CONFIRM { errorCount }`.

- [ ] Tests (`src/check.test.ts`): `configPath` beide Fälle; `runPluginCheck` mit `null` → `notice` gesetzt, `result` vorhanden; mit `new Error("offline")` → gleich; mit `"{"` → `error`; mit Config, die unbekannten Token nennt → `error` enthält „check.config.json“; Provider-Test: 404 → `null`.
- [ ] `npx vitest run` → FAIL.
- [ ] Implementieren. Klick auf Token-Namen: Variable per Name suchen und auswählen, falls die API das zulässt; sonst Name kopieren.
- [ ] `npx tsc --noEmit`, `npx vitest run`, `fnm exec --using=22 npm run build` → grün.
- [ ] Manuell (Christian): Master-Kit öffnen → „Prüfen“ zeigt 0 Fehler / 160 Warnungen; TIQO-Datei → 156; einen Text-Token auf schwachen Kontrast stellen → Fehler erscheint, Commit fragt nach; zurückstellen.
- [ ] Commit-Nachricht in Scratchpad; Christian committet.
