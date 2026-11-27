# Repo-Einstellungen pro Datei – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ziel-Repo pro Figma-Datei (Schlüssel `figma.fileKey`), Token pro Repo, Zielanzeige im UI.

**Architecture:** Reine Schlüssel- und Entscheidungslogik in `src/settings.ts` (getestet); `src/main.ts` liest/schreibt
`clientStorage` nur über diese Funktionen; `src/ui.tsx` zeigt das Ziel und sperrt Git-Aktionen ohne Ziel.

**Tech Stack:** TypeScript, create-figma-plugin, Preact, Vitest. Build mit Node 22 (`fnm exec --using=22 npm run build`).

**Spec:** `docs/superpowers/specs/2026-11-27-per-file-settings-design.md`

## Global Constraints

- Einstellungen: `tokenexport.settings.file.<fileKey>`; Token: `tokenexport.token.repo.<provider>:<host|default>/<owner>/<repo>`.
- Alte Schlüssel `tokenexport.settings` / `tokenexport.token` nur noch als Vorbelegung bzw. einmalige Token-Übernahme.
- Ohne Ziel für die Datei: Commit und „Import from GitHub“ gesperrt. ZIP und lokaler Import bleiben frei.
- Token nie in der Datei speichern.

## Review Focus

1. Datei ohne eigene Einstellungen, aber mit alten globalen Werten → darf **nicht** committen (Test in Task 1: `gitTarget`).
2. `fileKey` undefined → Fehler statt Fallback auf global (Test in Task 1).
3. Gleiches Repo, anderer Host/Provider → eigener Token-Schlüssel (Test in Task 1: `tokenKey`).
4. Owner/Repo mit Leerzeichen am Rand → gleicher Token-Schlüssel wie getrimmt (Test in Task 1).
5. Speichern ohne Token-Eingabe, Repo hat noch keinen Token → alter globaler Token wird übernommen (manuell in Task 2 prüfen).

---

### Task 1: Schlüssel und Ziel-Entscheidung (`src/settings.ts`)

**Files:** Modify `src/settings.ts` · Test `src/settings.test.ts`

**Interfaces – Produces:**
- `LEGACY_SETTINGS_KEY = "tokenexport.settings"`, `LEGACY_TOKEN_KEY = "tokenexport.token"`
- `settingsKey(fileKey: string): string`
- `tokenKey(s: Settings): string`
- `targetLabel(s: Settings | null): string` → `"→ owner/repo · branch"` oder `"Kein Ziel für diese Datei"`
- `gitTarget(fileKey: string | undefined, fileSettings: Settings | undefined, token: string | undefined): { ok: true; settings: Settings; token: string } | { ok: false; kind: "no-file" | "no-target" | "auth"; message: string }`

- [ ] Tests schreiben: `settingsKey("abc") === "tokenexport.settings.file.abc"`; `tokenKey(gh) === "tokenexport.token.repo.github:default/me/tokens"`; `tokenKey(gl)` enthält `gitlab:https://gitlab.example.com/group/sub/tokens`; `tokenKey({...gh, owner:" me ", repo:" tokens "}) === tokenKey(gh)`; `targetLabel(gh) === "→ me/tokens · main"`, `targetLabel(null)` = „Kein Ziel …“; `gitTarget(undefined, gh, "t").kind === "no-file"`; `gitTarget("k", undefined, "t").kind === "no-target"`; `gitTarget("k", gh, undefined).kind === "auth"`; `gitTarget("k", gh, "t")` ok mit `withDefaults(gh)`.
- [ ] `npx vitest run src/settings.test.ts` → FAIL (Funktionen fehlen).
- [ ] Implementieren.
- [ ] `npx vitest run` → alle grün.

### Task 2: `main.ts` auf Datei/Repo-Schlüssel umstellen, UI

**Files:** Modify `src/main.ts`, `src/ui.tsx`, `package.json` (Flag bleibt)

- `loadSettings()` → `{ settings: Settings | null; tokenSet: boolean; configured: boolean; label: string; fileName: string }`; `settings` = Datei-Einstellungen, sonst alte globale als Vorbelegung (`configured: false`).
- `SAVE_SETTINGS`: unter `settingsKey(figma.fileKey)` speichern (ohne `fileKey` → `SETTINGS_ERROR`); Token aus Eingabe unter `tokenKey`, sonst falls dort leer den alten globalen Token kopieren.
- `COMMIT` / `IMPORT_GITHUB`: nur über `gitTarget(...)`; bei `ok: false` → `COMMIT_ERROR` / `IMPORT_ERROR` mit `kind`/`message`.
- Probelauf-`figma.notify` entfernen.
- UI: oben `label` + Dateiname; ist `configured` false, Hinweis „Noch nicht für diese Datei gespeichert“ und Commit-Button `disabled`.
- [ ] `npx tsc --noEmit`, `npx vitest run`, `fnm exec --using=22 npm run build` → grün.
- [ ] Manuell (Christian): Master und TIQO öffnen, Ziel je speichern, Anzeige prüfen; Commit in einer Datei ohne Ziel ist gesperrt.
- [ ] Commit.
