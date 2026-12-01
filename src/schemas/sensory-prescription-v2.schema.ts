import { z } from "zod";
import { AXIS_SCHEMA_VERSION_REGEX, VibeVectorV2 } from "./person-state.schema";

export const SensoryCandidateSchema = z.object({
  stimulusRef: z.string(),
  modality: z.enum([
    "audio",
    "scent",
    "taste",
    "space",
    "venue-seat",
    "light",
    "image",
    "product",
  ]),
  conformanceLevel: z.enum(["L2", "L3"]), // L1 / LLM coordinates forbidden in prescription candidates (ADR F-03)
  n: z.number().int().min(10),
  energy: z.number().min(0).optional(),
  explanation: z.object({
    axes: z
      .array(
        z.object({
          axisKey: z.string(),
          mean: z.number(),
          sd: z.number(),
        })
      )
      .min(1)
      .max(3),
    text: z.string().max(140),
  }),
});

export const SensoryPrescriptionV2Schema = z.object({
  actionPolicyRef: z.string(),
  mode: z.enum(["Expansion", "Consolidation", "Cleanup", "Recovery"]),
  targetVector: VibeVectorV2.extend({ conformanceLevel: z.literal("L1") }),
  candidates: z.array(SensoryCandidateSchema).max(3),
  legacyText: z
    .object({
      color: z.string().optional(),
      light: z.string().optional(),
      space: z.string().optional(),
      rhythm: z.string().optional(),
      ritual: z.string().optional(),
    })
    .optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const PrescriptionEventSchema = z.discriminatedUnion("eventType", [
  z
    .object({
      eventType: z.literal("shown"),
      prescriptionRef: z.string(),
      stimulusRef: z.string(),
      occurredAt: z.string().datetime({ offset: true }),
    })
    .strict(),
  z
    .object({
      eventType: z.literal("decline"),
      prescriptionRef: z.string(),
      stimulusRef: z.string(),
      occurredAt: z.string().datetime({ offset: true }),
    })
    .strict(),
  z
    .object({
      eventType: z.literal("confirm"),
      prescriptionRef: z.string(),
      stimulusRef: z.string(),
      occurredAt: z.string().datetime({ offset: true }),
      preferenceDelta: z.record(z.string(), z.number().min(-0.3).max(0.3)).optional(),
    })
    .strict(),
]);

export const EffectObservationSchema = z
  .object({
    prescriptionRef: z.string(),
    stimulusRef: z.string(),
    vHatBefore: z.record(z.string(), z.number().min(-1).max(1)),
    vHatAfter: z.record(z.string(), z.number().min(-1).max(1)).nullable().optional(),
    hoursBetween: z.number().min(0).max(36).nullable(),
    receiptCompleted: z.boolean().optional(),
    feedbackRating: z.number().int().min(1).max(5).nullable().optional(),
    confirmed: z.boolean(),
    axisSchemaVersion: z.string().regex(AXIS_SCHEMA_VERSION_REGEX),
  })
  .strict(); // Identifiers (userId, birthProfile, email, etc.) strictly forbidden

export type SensoryCandidate = z.infer<typeof SensoryCandidateSchema>;
export type SensoryPrescriptionV2 = z.infer<typeof SensoryPrescriptionV2Schema>;
export type PrescriptionEvent = z.infer<typeof PrescriptionEventSchema>;
export type EffectObservation = z.infer<typeof EffectObservationSchema>;
