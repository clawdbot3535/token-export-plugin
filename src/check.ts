// Runs the shared kit check (token-check) on the files the plugin would export.
import { type CheckResult, ConfigError, TokenError, checkFiles, parseConfig } from "token-check";
import type { ExportFile } from "./export";

export const NO_CONFIG_NOTICE = "ohne check.config.json – Ausnahmen und eigene Paare fehlen";

/** check.config.json sits in the repo folder above the token folder. */
export function configPath(tokenPath: string): string {
  const parts = tokenPath.split("/").filter(Boolean);
  return [...parts.slice(0, -1), "check.config.json"].join("/");
}

export interface PluginCheck {
  readonly result?: CheckResult;
  readonly notice?: string;
  readonly error?: string;
}

/** rawConfig: file content, null when the repo has none, Error when it could not be read. */
export function runPluginCheck(files: readonly ExportFile[], rawConfig: string | null | Error): PluginCheck {
  const hasConfig = typeof rawConfig === "string";
  try {
    const config = hasConfig ? parseConfig(parseJson(rawConfig)) : undefined;
    const result = checkFiles(files.map((f) => ({ name: f.filename, json: JSON.parse(f.json) })), config);
    return hasConfig ? { result } : { result, notice: NO_CONFIG_NOTICE };
  } catch (err) {
    if (err instanceof ConfigError || err instanceof TokenError) return { error: err.message };
    throw err;
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new ConfigError(`check.config.json: ungültiges JSON (${(e as Error).message})`);
  }
}
