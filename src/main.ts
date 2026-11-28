import { emit, on, showUI } from "@create-figma-plugin/utilities";
import { buildExport } from "./export";
import { collect } from "./collect";
import { selectProvider } from "./git/select";
import { CommitError, type GitFile } from "./git/provider";
import {
  gitTarget, LEGACY_SETTINGS_KEY, LEGACY_TOKEN_KEY, normalizePath, type Settings, settingsKey, targetLabel, tokenKey, validateSettings, withDefaults,
} from "./settings";
import { buildPlan, type ImportPlan } from "./diff";
import { applyPlan } from "./figma-write";
import { type ImportFile, parse } from "./parse";
import { configPath, runPluginCheck } from "./check";



const get = async <T,>(key: string): Promise<T | undefined> => (await figma.clientStorage.getAsync(key)) as T | undefined;

async function fileSettings(): Promise<Settings | undefined> {
  return figma.fileKey ? get<Settings>(settingsKey(figma.fileKey)) : undefined;
}

async function loadSettings() {
  const own = await fileSettings();
  // Without own settings the legacy global values are only a suggestion for the form.
  const legacy = await get<Settings>(LEGACY_SETTINGS_KEY);
  const settings = own ? withDefaults(own) : legacy ? withDefaults(legacy) : null;
  const token = settings ? await get<string>(tokenKey(settings)) : undefined;
  return {
    settings,
    tokenSet: Boolean(token),
    configured: Boolean(own),
    label: targetLabel(own ? withDefaults(own) : null),
    fileName: figma.root.name,
  };
}

async function resolveTarget() {
  const own = await fileSettings();
  const token = own ? await get<string>(tokenKey(withDefaults(own))) : undefined;
  return gitTarget(figma.fileKey, own, token);
}

// Config read failures never block the check; they are reported as a notice.
async function loadCheckConfig(): Promise<string | null | Error> {
  const target = await resolveTarget();
  if (!target.ok) return new Error(target.message);
  const { settings, token } = target;
  try {
    return await selectProvider(settings).readText({
      owner: settings.owner,
      repo: settings.repo,
      branch: settings.branch,
      filePath: configPath(normalizePath(settings.path)),
      token,
    });
  } catch (err) {
    return err instanceof Error ? err : new Error(String(err));
  }
}

async function checkSummary() {
  const { files } = buildExport(await collect());
  const { result, notice, error } = runPluginCheck(files, await loadCheckConfig());
  const findings = result ? [...result.findings].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1)) : [];
  return {
    findings,
    errorCount: findings.filter((f) => f.severity === "error").length,
    warnCount: findings.filter((f) => f.severity === "warn").length,
    tokenCount: result?.tokenCount ?? 0,
    ...(notice ? { notice } : {}),
    ...(error ? { error } : {}),
  };
}

function planSummary(plan: ImportPlan) {
  return {
    creates: plan.creates.length,
    updates: plan.updates.length,
    unchanged: plan.unchangedCount,
    collectionsToCreate: plan.collectionsToCreate,
    modesToAdd: plan.modesToAdd,
    createNames: plan.creates.map((c) => `${c.collection}/${c.name}`),
    updateNames: plan.updates.map((c) => `${c.collection}/${c.name}`),
    warnings: plan.warnings,
  };
}

function importError(err: unknown): { kind: string; message: string } {
  if (err instanceof CommitError) return { kind: err.kind, message: err.message };
  return { kind: "unexpected", message: err instanceof Error ? err.message : String(err) };
}

export default function (): void {
  showUI({ width: 320, height: 640 });

  loadSettings().then((s) => emit("SETTINGS_LOADED", s));

  on("SAVE_SETTINGS", async function (payload: { settings: Settings; token?: string }) {
    const errors = validateSettings(payload.settings);
    if (errors.length > 0) {
      emit("SETTINGS_ERROR", errors.join("; "));
      return;
    }
    if (!figma.fileKey) {
      emit("SETTINGS_ERROR", "Figma liefert keine Datei-ID – Einstellungen können nicht pro Datei gespeichert werden");
      return;
    }
    const normalized: Settings = { ...payload.settings, path: normalizePath(payload.settings.path) };
    await figma.clientStorage.setAsync(settingsKey(figma.fileKey), normalized);
    const key = tokenKey(normalized);
    if (payload.token && payload.token.trim()) {
      await figma.clientStorage.setAsync(key, payload.token.trim());
    } else if (!(await get<string>(key))) {
      // One-time migration: reuse the old global token for this repo.
      const legacy = await get<string>(LEGACY_TOKEN_KEY);
      if (legacy) await figma.clientStorage.setAsync(key, legacy);
    }
    emit("SETTINGS_LOADED", await loadSettings());
  });

  on("EXPORT_ZIP", async function () {
    try {
      emit("ZIP_FILES", buildExport(await collect()));
    } catch (err) {
      emit("COMMIT_ERROR", { kind: "unexpected", message: err instanceof Error ? err.message : String(err) });
    }
  });

  let lastImportFiles: ImportFile[] | null = null;

  on("IMPORT_GITHUB", async function () {
    const target = await resolveTarget();
    if (!target.ok) {
      emit("IMPORT_ERROR", { kind: target.kind, message: target.message });
      return;
    }
    const { settings, token } = target;
    try {
      const read = await selectProvider(settings).readFiles({
        owner: settings.owner,
        repo: settings.repo,
        branch: settings.branch,
        path: normalizePath(settings.path),
        token,
      });
      const files: ImportFile[] = read.map((r) => ({ filename: r.filename, json: r.content }));
      lastImportFiles = files;
      const plan = buildPlan(parse(files), await collect());
      emit("IMPORT_PLAN", planSummary(plan));
    } catch (err) {
      emit("IMPORT_ERROR", importError(err));
    }
  });

  on("IMPORT_LOCAL", async function (payload: { files: ImportFile[] }) {
    try {
      lastImportFiles = payload.files;
      const plan = buildPlan(parse(payload.files), await collect());
      emit("IMPORT_PLAN", planSummary(plan));
    } catch (err) {
      emit("IMPORT_ERROR", importError(err));
    }
  });

  on("IMPORT_APPLY", async function () {
    if (!lastImportFiles) {
      emit("IMPORT_ERROR", { kind: "unexpected", message: "Nothing to apply — preview first" });
      return;
    }
    try {
      const plan = buildPlan(parse(lastImportFiles), await collect());
      const summary = await applyPlan(plan);
      emit("IMPORT_DONE", summary);
    } catch (err) {
      emit("IMPORT_ERROR", importError(err));
    }
  });

  on("RUN_CHECK", async function () {
    try {
      emit("CHECK_RESULT", await checkSummary());
    } catch (err) {
      emit("CHECK_RESULT", { findings: [], errorCount: 0, warnCount: 0, tokenCount: 0, error: err instanceof Error ? err.message : String(err) });
    }
  });

  on("COMMIT", async function (payload: { message?: string; force?: boolean }) {
    const target = await resolveTarget();
    if (!target.ok) {
      emit("COMMIT_ERROR", { kind: target.kind, message: target.message });
      return;
    }
    if (!payload.force) {
      // A failing check never blocks the commit; only contrast/alias errors ask first.
      const check = await checkSummary().catch(() => null);
      if (check) emit("CHECK_RESULT", check);
      if (check && check.errorCount > 0) {
        emit("COMMIT_NEEDS_CONFIRM", { errorCount: check.errorCount });
        return;
      }
    }
    const { settings, token } = target;
    try {
      const { files } = buildExport(await collect());
      const path = normalizePath(settings.path);
      const gitFiles: GitFile[] = files.map((f) => ({
        path: path ? `${path}/${f.filename}` : f.filename,
        content: f.json,
      }));
      const message =
        payload.message && payload.message.trim()
          ? payload.message.trim()
          : `Update design tokens (${files.length} files) — ${new Date().toISOString()}`;
      const result = await selectProvider(settings).commit({
        owner: settings.owner,
        repo: settings.repo,
        branch: settings.branch,
        message,
        files: gitFiles,
        token,
      });
      emit("COMMIT_RESULT", { commitUrl: result.commitUrl });
    } catch (err) {
      if (err instanceof CommitError) {
        emit("COMMIT_ERROR", { kind: err.kind, message: err.message });
      } else {
        emit("COMMIT_ERROR", { kind: "unexpected", message: err instanceof Error ? err.message : String(err) });
      }
    }
  });
}
