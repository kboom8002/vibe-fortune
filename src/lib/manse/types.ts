import { Pillar } from "@/schemas/common.schema";
import { MansePolicy } from "@/schemas/birth-profile.schema";
import { ManseWarning } from "@/schemas/manse-chart.schema";

export type CalculateChartInput = {
  birthDateTime: string;
  timezone: string;
  gender?: "male" | "female" | "other" | "unspecified";
  birthLocation?: string;
  policy?: MansePolicy;
};

export type ChartResult = {
  id: string;
  userId: string;
  birthProfileId: string;
  birthDateTime: string;
  timezone?: string;
  pillars: {
    year: Pillar;
    month: Pillar;
    day: Pillar;
    hour: Pillar;
  };
  dayMaster: {
    stem: "甲" | "乙" | "丙" | "丁" | "戊" | "己" | "庚" | "辛" | "壬" | "癸";
    element: "wood" | "fire" | "earth" | "metal" | "water";
    polarity: "yin" | "yang";
    strength?: {
      score: number;
      judgment: "strong" | "weak" | "balanced";
    };
    yongSin?: string;
    johuYongSin?: string;
    sangSin?: string;
    climateSeasonLabel?: string;
    classicalAnchorUri?: string;
  };
  tenGods: Record<string, string>;
  hiddenStems: Record<string, string[]>;
  fiveElementDistribution: {
    wood: number;
    fire: number;
    earth: number;
    metal: number;
    water: number;
  };
  chartConsistency?: {
    status: "matched" | "mismatched" | "not_provided" | "calculation_failed";
    mismatchedFields?: ("year" | "month" | "day" | "hour")[];
    canonicalSource: "calculated" | "user_provided";
    note?: string;
  };
  calculationPolicy: MansePolicy;
  warnings: ManseWarning[];
  createdAt: string;
};

export type CalculateMajorLuckInput = {
  chart: ChartResult;
  gender: "male" | "female" | "other" | "unspecified";
  timezone?: string;
  policy?: MansePolicy;
};

export type MajorLuckCycle = {
  index?: number;
  ageFrom?: number;
  ageTo?: number;
  dateFrom?: string;
  dateTo?: string;
  pillar?: Pillar;
  stem: string;
  branch: string;
  ganzhi: string;
  stemElement?: "wood" | "fire" | "earth" | "metal" | "water";
  branchElement?: "wood" | "fire" | "earth" | "metal" | "water";
  startAge: number;
  endAge?: number;
  startDate?: string;
};

export type MajorLuckResult = {
  id: string;
  userId: string;
  birthProfileId: string;
  chartId?: string;
  direction: "forward" | "backward";
  startAge: number;
  startDate?: string;
  cycles: MajorLuckCycle[];
  periods?: MajorLuckCycle[];
  calculationPolicy: MansePolicy;
  warnings: ManseWarning[];
  createdAt: string;
};

export type CalculateAnnualLuckInput = {
  year: number;
  month?: number; // 1~12 (when provided with day, enforces Lichun solar term boundary)
  day?: number;   // 1~31
};

export type AnnualLuckResult = {
  year: number;
  pillar: Pillar;
};

export type CalculateDailyLuckRangeInput = {
  from: string;
  to: string;
  timezone: string;
};

export type DailyLuckRangeResult = {
  days: {
    date: string;
    pillar: Pillar;
  }[];
};

export type CalculateMonthlyLuckInput = {
  year: number;
  month: number; // 1~12
  day?: number; // 1~31 (default 15)
};

export type MonthlyLuckResult = {
  year: number;
  month: number;
  pillar: Pillar;
};
