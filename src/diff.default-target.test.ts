import { describe, expect, it } from "vitest";
import { buildPlan } from "./diff";
import type { CollectedData } from "./export";
import type { ParsedModel } from "./parse";

// A proposal that aliases `color/white/DEFAULT` (the export-side collision key)
// without shipping the primitives file must still hit Figma's `color/white`.
const current = (names: string[]): CollectedData => ({
  collections: [
    {
      id: "C1",
      name: "primitives/color",
      defaultModeId: "M1",
      modes: [{ modeId: "M1", name: "Mode 1" }],
      variables: names.map((name, i) => ({
        id: `V${i}`, name, resolvedType: "COLOR" as const, scopes: [], collectionId: "C1",
        valuesByMode: { M1: { r: 1, g: 1, b: 1, a: 1 } },
      })),
    },
  ],
});

const proposal = (targetName: string): ParsedModel => ({
  warnings: [],
  collections: [
    {
      name: "semantic/theme",
      modeNames: ["light"],
      variables: [
        { collectionName: "semantic/theme", name: "color/layout/brand/text", resolvedType: "COLOR", scopes: [],
          valuesByModeName: { light: { kind: "alias", targetCollection: "primitives/color", targetName } } },
      ],
    },
  ],
});

describe("buildPlan — DEFAULT alias targets", () => {
  it("maps …/DEFAULT to the bare Figma variable when only that exists", () => {
    const plan = buildPlan(proposal("color/white/DEFAULT"), current(["color/white", "color/white/alpha/white-60"]));
    expect(plan.ops.find((o) => o.kind === "setAlias")).toMatchObject({ targetName: "color/white", targetCollection: "primitives/color" });
  });

  it("keeps …/DEFAULT when a variable with that exact name exists", () => {
    const plan = buildPlan(proposal("color/white/DEFAULT"), current(["color/white", "color/white/DEFAULT"]));
    expect(plan.ops.find((o) => o.kind === "setAlias")).toMatchObject({ targetName: "color/white/DEFAULT" });
  });
});
