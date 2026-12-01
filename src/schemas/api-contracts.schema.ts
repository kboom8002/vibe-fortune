import { z } from "zod";
import { BirthProfileSchema } from "./birth-profile.schema";
import { GenderSchema } from "./common.schema";
import { ManseChartSchema } from "./manse-chart.schema";
import { VibeCheckInSchema } from "./vibe-checkin.schema";
import { ForecastFocusSchema } from "./context-tensor.schema";
import { ForecastOutputSchema, DailyForecastOutputSchema, VibePrescriptionSchema } from "./forecast-output.schema";
import { RunReceiptSchema } from "./run-receipt.schema";
import { SafetyFlagSchema, AgentWarningSchema } from "./agent-state.schema";
import { PersonalContextSchema } from "./personal-context.schema";
import { AXIS_SCHEMA_VERSION_REGEX } from "./person-state.schema";

// POST /api/profile/birth
export const BirthProfileRequestSchema = z.object({
  name: z.string().min(1),
  birthDateTime: z.string().datetime({ offset: true }),
  timezone: z.string().min(1),
  gender: GenderSchema,
  birthLocation: z.string().optional(),
  providedChart: z.object({
    yearPillar: z.string().optional(),
    monthPillar: z.string().optional(),
    dayPillar: z.string().optional(),
    hourPillar: z.string().optional(),
  }).optional(),
});

export const BirthProfileResponseSchema = z.object({
  birthProfile: BirthProfileSchema,
  chart: ManseChartSchema,
  majorLuck: z.unknown(), // we will type this fully when we implement major luck
  warnings: z.array(AgentWarningSchema),
});

// POST /api/vibe-checkin
export const VibeCheckinRequestSchema = z.object({
  valence: z.number().min(0).max(10),
  arousal: z.number().min(0).max(10),
  energy: z.number().min(0).max(10),
  focus: z.number().min(0).max(10),
  socialLoad: z.number().min(0).max(10),
  sleepHours: z.number().min(0).max(24).optional(),
  oneLineEvent: z.string().max(500).optional(),
  axisSchemaVersion: z.string().regex(AXIS_SCHEMA_VERSION_REGEX).optional(),
  formVersion: z.string().min(1).default("1.0").optional(),
});

export const VibeCheckinResponseSchema = z.object({
  vibeCheckIn: VibeCheckInSchema,
});

// POST /api/forecast/daily
export const DailyForecastRequestSchema = z.object({
  birthProfileId: z.string().optional(),
  birthProfile: BirthProfileSchema.partial().optional(),
  providedChart: z.object({
    yearPillar: z.string().optional(),
    monthPillar: z.string().optional(),
    dayPillar: z.string().optional(),
    hourPillar: z.string().optional(),
  }).optional(),
  personalContext: PersonalContextSchema.optional(),
  recentRunReceipts: z.array(RunReceiptSchema.partial()).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vibeCheckInId: z.string().optional(),
  vibeCheckIn: VibeCheckinRequestSchema.partial().optional(),
  currentFocus: z.array(ForecastFocusSchema),
  userMessage: z.string().optional(),
});

export const DailyForecastResponseSchema = z.object({
  status: z.enum(["ok", "blocked", "onboarding_required", "partial"]),
  forecastOutput: ForecastOutputSchema.optional(),
  // 풍부한 일일 예보 (richOutput 존재 시 DailyForecastOutputSchema 사용)
  richOutput: DailyForecastOutputSchema.partial().optional(),
  estimatedVibe: VibeCheckInSchema.optional(),
  warnings: z.array(AgentWarningSchema),
  safetyFlags: z.array(SafetyFlagSchema),
});

// POST /api/forecast/weekly
export const WeeklyForecastRequestSchema = z.object({
  birthProfileId: z.string().optional(),
  birthProfile: BirthProfileSchema.partial().optional(),
  personalContext: PersonalContextSchema.optional(),
  recentRunReceipts: z.array(RunReceiptSchema.partial()).optional(),
  targetWeekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vibeCheckInId: z.string().optional(),
  vibeCheckIn: VibeCheckinRequestSchema.partial().optional(),
  currentFocus: z.array(ForecastFocusSchema),
  userMessage: z.string().optional(),
});

export const WeeklyForecastResponseSchema = z.object({
  status: z.enum(["ok", "blocked", "onboarding_required", "partial"]),
  forecastOutput: ForecastOutputSchema.optional(),
  estimatedVibe: VibeCheckInSchema.optional(),
  warnings: z.array(AgentWarningSchema),
  safetyFlags: z.array(SafetyFlagSchema),
});

// POST /api/forecast/monthly
export const MonthlyForecastRequestSchema = z.object({
  birthProfileId: z.string().optional(),
  birthProfile: BirthProfileSchema.partial().optional(),
  personalContext: PersonalContextSchema.optional(),
  recentRunReceipts: z.array(RunReceiptSchema.partial()).optional(),
  targetMonth: z.string().regex(/^\d{4}-\d{2}$/),
  vibeCheckInId: z.string().optional(),
  vibeCheckIn: VibeCheckinRequestSchema.partial().optional(),
  currentFocus: z.array(ForecastFocusSchema),
  userMessage: z.string().optional(),
});

export const MonthlyForecastResponseSchema = z.object({
  status: z.enum(["ok", "blocked", "onboarding_required", "partial"]),
  forecastOutput: ForecastOutputSchema.optional(),
  estimatedVibe: VibeCheckInSchema.optional(),
  warnings: z.array(AgentWarningSchema),
  safetyFlags: z.array(SafetyFlagSchema),
});

// GET /api/history
export const HistoryResponseSchema = z.object({
  forecasts: z.array(ForecastOutputSchema),
  receipts: z.array(RunReceiptSchema),
});

// POST /api/run-receipt
export const RunReceiptRequestSchema = z.object({
  forecastOutputId: z.string().min(1),
  whatIDid: z.string().min(1),
  whyIChoseIt: z.string().optional(),
  whatAIHelped: z.string().optional(),
  myJudgment: z.string().optional(),
  whatIDeferred: z.string().optional(),
  whatILearned: z.string().optional(),
  nextAction: z.string().optional(),
});

export const RunReceiptResponseSchema = z.object({
  runReceipt: RunReceiptSchema,
});

// GET /api/forecast/lifetime
export const LifetimeForecastResponseSchema = z.object({
  status: z.enum(["ok", "onboarding_required", "processing"]),
  outputMarkdown: z.string().optional(),
  outputJson: z.unknown().optional(),
  annualLuckYear: z.number().int().optional(),
  createdAt: z.string().optional(),
  warnings: z.array(AgentWarningSchema),
});

// PUT /api/profile/personal-context
export const PersonalContextUpdateRequestSchema = PersonalContextSchema;

export const PersonalContextUpdateResponseSchema = z.object({
  success: z.boolean(),
  personalContext: PersonalContextSchema,
  updatedAt: z.string(),
});

// POST /api/forecast/feedback
export const ForecastFeedbackRequestSchema = z.object({
  forecastOutputId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  feedbackTags: z.array(z.string()).default([]),
  comment: z.string().optional(),
});

export const ForecastFeedbackResponseSchema = z.object({
  success: z.boolean(),
  rlhfBias: z.object({
    intensity_offset: z.number(),
    risk_sensitivity: z.number(),
    tone_preference: z.string().nullable(),
    action_count_limit: z.number().nullable(),
  }),
});

export type BirthProfileRequest = z.infer<typeof BirthProfileRequestSchema>;
export type BirthProfileResponse = z.infer<typeof BirthProfileResponseSchema>;
export type VibeCheckinRequest = z.infer<typeof VibeCheckinRequestSchema>;
export type VibeCheckinResponse = z.infer<typeof VibeCheckinResponseSchema>;
export type DailyForecastRequest = z.infer<typeof DailyForecastRequestSchema>;
export type DailyForecastResponse = z.infer<typeof DailyForecastResponseSchema>;
export type WeeklyForecastRequest = z.infer<typeof WeeklyForecastRequestSchema>;
export type WeeklyForecastResponse = z.infer<typeof WeeklyForecastResponseSchema>;
export type MonthlyForecastRequest = z.infer<typeof MonthlyForecastRequestSchema>;
export type MonthlyForecastResponse = z.infer<typeof MonthlyForecastResponseSchema>;
export type RunReceiptRequest = z.infer<typeof RunReceiptRequestSchema>;
export type RunReceiptResponse = z.infer<typeof RunReceiptResponseSchema>;
export type LifetimeForecastResponse = z.infer<typeof LifetimeForecastResponseSchema>;
export type PersonalContextUpdateRequest = z.infer<typeof PersonalContextUpdateRequestSchema>;
export type PersonalContextUpdateResponse = z.infer<typeof PersonalContextUpdateResponseSchema>;
export type ForecastFeedbackRequest = z.infer<typeof ForecastFeedbackRequestSchema>;
export type ForecastFeedbackResponse = z.infer<typeof ForecastFeedbackResponseSchema>;

// Re-export for downstream consumers
export { VibePrescriptionSchema };
