import { describe, expect, it } from "vitest";
import { configPath, runPluginCheck } from "./check";
import type { ExportFile } from "./export";

const color = (hex: string) => ({ colorSpace: "srgb", components: [0, 0, 0], alpha: 1, hex });
const leaf = (type: string, value: unknown, collection: string) => ({
  $type: type,
  $value: value,
  $extensions: { "com.figma.collectionName": collection, "com.figma.scopes": ["TEXT_FILL"] },
});
const FILES = ["color", "dimension", "typography", "light", "dark", "global", "layout-mobile", "layout-tablet", "layout-desktop"];

// Light text on a light surface: one contrast error per mode.
function files(): ExportFile[] {
  const body = (f: string) =>
    f === "light" || f === "dark"
      ? { color: { bg: { base: leaf("color", color("#FFFFFF"), "semantic/theme") } } }
      : f === "global"
        ? { card: { text: leaf("color", color("#EEEEEE"), "components/global") } }
        : {};
  return FILES.map((f) => ({ filename: `${f}.tokens.json`, json: JSON.stringify(body(f)) }));
}

describe("configPath", () => {
  it("puts check.config.json next to the token folder", () => {
    expect(configPath("tokens")).toBe("check.config.json");
    expect(configPath("kit/tokens")).toBe("kit/check.config.json");
    expect(configPath("/kit/tokens/")).toBe("kit/check.config.json");
    expect(configPath("")).toBe("check.config.json");
  });
});

describe("runPluginCheck", () => {
  it("checks without config and says so when the repo has none", () => {
    const r = runPluginCheck(files(), null);
    expect(r.notice).toMatch(/ohne check\.config\.json/);
    expect(r.result?.findings.filter((f) => f.rule === "contrast" && f.severity === "error")).toHaveLength(2);
  });

  it("treats an unreachable config like a missing one", () => {
    const r = runPluginCheck(files(), new Error("offline"));
    expect(r.notice).toMatch(/ohne check\.config\.json/);
    expect(r.result).toBeDefined();
  });

  it("applies the config when it is there", () => {
    const config = JSON.stringify({ ignore: [{ rule: "contrast", token: "card/*", reason: "test" }] });
    const r = runPluginCheck(files(), config);
    expect(r.notice).toBeUndefined();
    expect(r.result?.findings.filter((f) => f.rule === "contrast")).toHaveLength(0);
  });

  it("reports invalid config JSON instead of a result", () => {
    const r = runPluginCheck(files(), "{");
    expect(r.result).toBeUndefined();
    expect(r.error).toMatch(/check\.config\.json/);
  });

  it("reports a config that names unknown tokens", () => {
    const r = runPluginCheck(files(), JSON.stringify({ pairs: [{ fg: "nope/text", bg: "nope/bg" }] }));
    expect(r.result).toBeUndefined();
    expect(r.error).toMatch(/check\.config\.json/);
  });

  it("reports a missing token file", () => {
    const r = runPluginCheck(files().filter((f) => f.filename !== "dark.tokens.json"), null);
    expect(r.error).toMatch(/dark\.tokens\.json/);
  });
});
