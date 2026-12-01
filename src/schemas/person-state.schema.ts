import { z } from "zod";

export const AXIS_SCHEMA_VERSION_REGEX = /^[0-9]+\.[0-9]+-(candidate|confirmed)-[0-9]+$/;

export const AxisKey = z.enum([
  "v1", "v2", "v3",
  "s1", "s2", "s3",
  "d1", "d2", "d3",
  "c1", "c2", "c3",
]);

export const AxisDist = z.object({
  mean: z.number().min(-1).max(1),
  sd: z.number().min(0).max(1),
  n: z.number().int().min(1),
  source: z
    .enum([
      "panel",
      "general_raters",
      "llm_calibrated",
      "physical",
      "fused",
      "self_declared",
      "design_value",
    ])
    .optional(),
});

export const VibeVectorV2 = z.object({
  axisSchemaVersion: z.string().regex(AXIS_SCHEMA_VERSION_REGEX),
  domainContext: z.string().optional(),
  axes: z.record(z.string(), AxisDist),
  conformanceLevel: z.enum(["L1", "L2", "L3"]),
  measurementRef: z.string().optional(),
  crosswalkApplied: z.string().optional(),
});

const AxisMap = z.record(AxisKey, z.number().min(-1).max(1));

export const PersonStateSchema = z.object({
  userRef: z.string(),
  vector: VibeVectorV2.extend({ domainContext: z.literal("person") }),
  vBar: AxisMap,
  deltaV: AxisMap,
  sigmaDiag: z.record(AxisKey, z.number().min(0).max(1)),
  crosswalkVersion: z.string().nullable(),
  baselineSource: z.enum(["vbti_import", "population", "none"]).optional(),
  estimatedAt: z.string().datetime({ offset: true }),
  exportable: z.literal(false),
});

export type AxisKeyType = z.infer<typeof AxisKey>;
export type VibeVectorV2Type = z.infer<typeof VibeVectorV2>;
export type PersonState = z.infer<typeof PersonStateSchema>;
