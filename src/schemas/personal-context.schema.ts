import { z } from "zod";

export const CAREER_STAGE_VALUES = [
  "student",
  "early",
  "mid",
  "senior",
  "executive",
  "founder",
  "freelance",
  "transition",
  "retired",
] as const;

export const RELATIONSHIP_STATUS_VALUES = [
  "single",
  "dating",
  "married",
  "divorced",
  "separated",
  "complicated",
] as const;

export const PersonalContextSchema = z.object({
  occupation: z.string().optional(),
  industry: z.string().optional(),
  careerStage: z.enum(CAREER_STAGE_VALUES).optional(),
  financialGoal: z.string().optional(),
  financialConcern: z.string().optional(),
  relationshipStatus: z.enum(RELATIONSHIP_STATUS_VALUES).optional(),
  relationshipFocus: z.string().optional(),
  healthConcern: z.string().optional(),
  exerciseHabit: z.string().optional(),
  learningGoal: z.string().optional(),
  currentProject: z.string().optional(),
  brandingGoal: z.string().optional(),
  lifePhilosophy: z.string().optional(),
  biggestChallenge: z.string().optional(),
});

export type PersonalContext = z.infer<typeof PersonalContextSchema>;

const LEGACY_CAREER_STAGE_MAP: Record<string, (typeof CAREER_STAGE_VALUES)[number]> = {
  entry: "early",
  growth: "mid",
};

/**
 * Heals legacy browser-stored PersonalContext payloads:
 * - maps deprecated enum strings ("entry" -> "early", "growth" -> "mid")
 * - maps plural keys (healthConcerns, financialGoals, learningGoals) to canonical singular keys
 * - strips empty strings and unknown enum values rather than rejecting the whole forecast request
 */
export function normalizePersonalContext(raw: unknown): PersonalContext {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const src = raw as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};

  const pickString = (key: string, legacyKey?: string): string | undefined => {
    const val = src[key] ?? (legacyKey ? src[legacyKey] : undefined);
    if (typeof val !== "string") return undefined;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  };

  const stringFields: Array<[string, string?]> = [
    ["occupation"],
    ["industry"],
    ["financialGoal", "financialGoals"],
    ["financialConcern"],
    ["relationshipFocus"],
    ["healthConcern", "healthConcerns"],
    ["exerciseHabit"],
    ["learningGoal", "learningGoals"],
    ["currentProject"],
    ["brandingGoal"],
    ["lifePhilosophy"],
    ["biggestChallenge"],
  ];

  for (const [key, legacyKey] of stringFields) {
    const val = pickString(key, legacyKey);
    if (val !== undefined) {
      cleaned[key] = val;
    }
  }

  if (typeof src.careerStage === "string" && src.careerStage.trim()) {
    const rawStage = src.careerStage.trim();
    const mapped = LEGACY_CAREER_STAGE_MAP[rawStage] ?? rawStage;
    if ((CAREER_STAGE_VALUES as readonly string[]).includes(mapped)) {
      cleaned.careerStage = mapped;
    }
  }

  if (typeof src.relationshipStatus === "string" && src.relationshipStatus.trim()) {
    const rawRel = src.relationshipStatus.trim();
    if ((RELATIONSHIP_STATUS_VALUES as readonly string[]).includes(rawRel)) {
      cleaned.relationshipStatus = rawRel;
    }
  }

  const parsed = PersonalContextSchema.safeParse(cleaned);
  return parsed.success ? parsed.data : {};
}
