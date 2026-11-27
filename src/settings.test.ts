// src/settings.test.ts
import { describe, expect, it } from "vitest";
import { normalizeHost, normalizePath, validateSettings, withDefaults, type Settings } from "./settings";

const gh: Settings = { provider: "github", owner: "me", repo: "tokens", branch: "main", path: "tokens", host: "" };
const gl: Settings = { provider: "gitlab", owner: "group/sub", repo: "tokens", branch: "main", path: "tokens", host: "https://gitlab.example.com" };

describe("validateSettings", () => {
  it("accepts valid github settings", () => {
    expect(validateSettings(gh)).toEqual([]);
  });
  it("accepts valid gitlab settings (with host)", () => {
    expect(validateSettings(gl)).toEqual([]);
  });
  it("accepts gitlab settings with an empty host (defaults to gitlab.com)", () => {
    expect(validateSettings({ ...gl, host: "" })).toEqual([]);
  });
  it("rejects empty owner/repo/branch with field-named errors", () => {
    const errs = validateSettings({ ...gh, owner: " ", repo: "", branch: "" });
    expect(errs.some((e) => /owner/i.test(e))).toBe(true);
    expect(errs.some((e) => /repo/i.test(e))).toBe(true);
    expect(errs.some((e) => /branch/i.test(e))).toBe(true);
  });
  it("rejects a gitlab host without an http(s) scheme", () => {
    const errs = validateSettings({ ...gl, host: "gitlab.example.com" });
    expect(errs.some((e) => /host/i.test(e))).toBe(true);
  });
  it("allows an empty path (repo root)", () => {
    expect(validateSettings({ ...gh, path: "" })).toEqual([]);
  });
});

describe("normalizePath", () => {
  it("strips leading and trailing slashes", () => {
    expect(normalizePath("/tokens/")).toBe("tokens");
    expect(normalizePath("a/b/")).toBe("a/b");
  });
  it("returns empty string unchanged", () => {
    expect(normalizePath("")).toBe("");
    expect(normalizePath("   ")).toBe("");
  });
});

describe("normalizeHost", () => {
  it("trims and strips trailing slashes", () => {
    expect(normalizeHost(" https://gitlab.com/ ")).toBe("https://gitlab.com");
    expect(normalizeHost("https://gl.example.com//")).toBe("https://gl.example.com");
    expect(normalizeHost("")).toBe("");
  });
});

describe("withDefaults", () => {
  it("fills missing provider and host on legacy stored settings", () => {
    expect(withDefaults({ owner: "me", repo: "tokens", branch: "main", path: "tokens" })).toEqual({
      provider: "github", owner: "me", repo: "tokens", branch: "main", path: "tokens", host: "",
    });
  });
  it("preserves gitlab provider and host", () => {
    expect(withDefaults(gl)).toEqual(gl);
  });
  it("defaults branch to main and path/host to empty when absent", () => {
    expect(withDefaults({})).toEqual({ provider: "github", owner: "", repo: "", branch: "main", path: "", host: "" });
  });
});

import { gitTarget, settingsKey, targetLabel, tokenKey } from "./settings";

describe("per-file keys", () => {
  it("keys settings by file", () => {
    expect(settingsKey("abc")).toBe("tokenexport.settings.file.abc");
  });
  it("keys tokens by provider, host and repo", () => {
    expect(tokenKey(gh)).toBe("tokenexport.token.repo.github:default/me/tokens");
    expect(tokenKey(gl)).toBe("tokenexport.token.repo.gitlab:https://gitlab.example.com/group/sub/tokens");
  });
  it("ignores surrounding whitespace in owner and repo", () => {
    expect(tokenKey({ ...gh, owner: " me ", repo: " tokens " })).toBe(tokenKey(gh));
  });
  it("labels the target", () => {
    expect(targetLabel(gh)).toBe("→ me/tokens · main");
    expect(targetLabel(null)).toBe("Kein Ziel für diese Datei");
  });
});

describe("gitTarget", () => {
  it("refuses without a file key", () => {
    expect(gitTarget(undefined, gh, "t")).toMatchObject({ ok: false, kind: "no-file" });
  });
  it("refuses a file without its own settings", () => {
    expect(gitTarget("k", undefined, "t")).toMatchObject({ ok: false, kind: "no-target" });
  });
  it("refuses without a token for the repo", () => {
    expect(gitTarget("k", gh, undefined)).toMatchObject({ ok: false, kind: "auth" });
  });
  it("returns settings and token when both exist", () => {
    expect(gitTarget("k", gh, "t")).toEqual({ ok: true, settings: withDefaults(gh), token: "t" });
  });
});
