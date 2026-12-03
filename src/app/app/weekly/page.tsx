"use client";

import { useState, useEffect } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { TrendingUp, Target, AlertTriangle, Sparkles, ArrowUpRight, ArrowDownRight, Minus, ShieldAlert, Lightbulb, RefreshCw, Zap } from "lucide-react";
import { GapAnalysisPanel } from "@/components/gap-analysis-panel";
import { VibePrescriptionPanel } from "@/components/vibe-prescription-panel";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import { calculateDailyLuckRange } from "@/lib/manse";
import { TrialUpgradeBanner } from "@/components/TrialUpgradeBanner";

// ── Types & helpers for 7-day rhythm (client-side fallback) ──

type FiveElement = "wood" | "fire" | "earth" | "metal" | "water";

type DailyRhythmEntry = {
  date: string;
  dayLabel: string;
  stem: string;
  branch: string;
  element: FiveElement;
  elementEmoji: string;
  energyLevel: "high" | "medium" | "low";
  focusArea: string;
};

const ELEMENT_EMOJI: Record<FiveElement, string> = {
  wood: "🌿", fire: "🔥", earth: "⛰️", metal: "⚙️", water: "💧",
};

const ELEMENT_FOCUS: Record<FiveElement, string> = {
  wood: "성장·학습", fire: "표현·네트워킹", earth: "안정·실행",
  metal: "정리·마감", water: "회복·전략",
};

// Fallback element mapping for stems (Korean → element)
const STEM_ELEMENT_MAP: Record<string, FiveElement> = {
  "甲": "wood", "乙": "wood", "丙": "fire", "丁": "fire",
  "戊": "earth", "己": "earth", "庚": "metal", "辛": "metal",
  "壬": "water", "癸": "water",
};

const GENERATING: Record<FiveElement, FiveElement> = {
  wood: "fire", fire: "earth", earth: "metal", metal: "water", water: "wood",
};

function getEnergyLevel(dmElement: FiveElement, dayElement: FiveElement): "high" | "medium" | "low" {
  if (dmElement === dayElement) return "medium";
  if (GENERATING[dmElement] === dayElement || GENERATING[dayElement] === dmElement) return "high";
  return "low";
}

const ENERGY_VALUE: Record<string, number> = { high: 3, medium: 2, low: 1 };

// ─────────────────────────────────────────────────────────

/** 7-Day Energy Rhythm Bar Chart (pure SVG, no external libs) */
function DailyRhythmChart({ rhythm }: { rhythm: DailyRhythmEntry[] }) {
  if (!rhythm || rhythm.length === 0) return null;

  const maxEnergy = 3;
  const barWidth = 40;
  const barGap = 16;
  const chartWidth = rhythm.length * (barWidth + barGap) - barGap;
  const chartHeight = 120;
  const bottomPadding = 56;
  const topPadding = 24;
  const svgHeight = chartHeight + bottomPadding + topPadding;
  const svgWidth = chartWidth + 32;

  const highDays = rhythm.filter(r => r.energyLevel === "high");

  const barColor = (level: string) => {
    if (level === "high") return "#10b981";   // emerald-500
    if (level === "medium") return "#3b82f6"; // blue-500
    return "#71717a";                          // zinc-500
  };

  return (
    <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
      <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
        <Zap className="w-4 h-4 text-emerald-400" />
        이번 주 7일 에너지 리듬
      </h3>

      {highDays.length > 0 && (
        <div className="px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-900/30">
          <p className="text-xs text-emerald-400 font-medium">
            ✨ 이번 주 최적 행동일: {highDays.map(d => d.dayLabel).join(", ")}
          </p>
        </div>
      )}

      <div className="overflow-x-auto">
        <svg
          width={svgWidth}
          height={svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="mx-auto"
        >
          {rhythm.map((entry, i) => {
            const x = 16 + i * (barWidth + barGap);
            const val = ENERGY_VALUE[entry.energyLevel] || 1;
            const barH = (val / maxEnergy) * chartHeight;
            const y = topPadding + (chartHeight - barH);
            const color = barColor(entry.energyLevel);
            const isHigh = entry.energyLevel === "high";

            return (
              <g key={i}>
                {/* Bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={6}
                  fill={color}
                  opacity={isHigh ? 1 : 0.7}
                />
                {/* Glow effect for high energy */}
                {isHigh && (
                  <rect
                    x={x - 2}
                    y={y - 2}
                    width={barWidth + 4}
                    height={barH + 4}
                    rx={8}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={1}
                    opacity={0.4}
                  />
                )}
                {/* Energy level label on top */}
                <text
                  x={x + barWidth / 2}
                  y={y - 6}
                  textAnchor="middle"
                  fontSize={10}
                  fill={color}
                  fontWeight={600}
                >
                  {entry.energyLevel === "high" ? "▲" : entry.energyLevel === "medium" ? "●" : "▽"}
                </text>
                {/* Day label */}
                <text
                  x={x + barWidth / 2}
                  y={topPadding + chartHeight + 16}
                  textAnchor="middle"
                  fontSize={13}
                  fill={isHigh ? "#10b981" : "#a1a1aa"}
                  fontWeight={isHigh ? 700 : 500}
                >
                  {entry.dayLabel}
                </text>
                {/* Element emoji */}
                <text
                  x={x + barWidth / 2}
                  y={topPadding + chartHeight + 34}
                  textAnchor="middle"
                  fontSize={14}
                >
                  {entry.elementEmoji}
                </text>
                {/* Focus keyword */}
                <text
                  x={x + barWidth / 2}
                  y={topPadding + chartHeight + 50}
                  textAnchor="middle"
                  fontSize={8}
                  fill="#71717a"
                >
                  {entry.focusArea}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────

interface LocalReceiptLike { whatIDid?: string; whatIDeferred?: string; whatILearned?: string; }
interface WeeklyDataLike {
  conclusion: string;
  coreConcept: { name: string; state: string; confidence: number };
  gapAnalysis: string;
  targets: { evidence: string[]; boundary: string[]; conversion: string[] };
  riskTrajectory: Array<{ day: string; level: string; primaryRisk?: string }>;
  actionPolicy?: { required: string[]; forbidden: string[] };
  runReceiptSummary: { completedCount: number; deferredCount: number; repeatedPatterns: string[] };
  reflection: string;
}

export default function WeeklyPage() {
  const [data, setData] = useState<WeeklyDataLike | null>(null);
  const [richData, setRichData] = useState<{ gapAnalysis?: Parameters<typeof GapAnalysisPanel>[0]["gapAnalysis"]; vibePrescription?: Parameters<typeof VibePrescriptionPanel>[0] } | null>(null);
  const [dailyRhythm, setDailyRhythm] = useState<DailyRhythmEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trialBanner, setTrialBanner] = useState<{ message: string; upgradeUrl: string } | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const now = new Date();
        const from = now.toISOString().split("T")[0];

        let personalContext: Record<string, unknown> | undefined = undefined;
        let birthProfile: Record<string, unknown> | undefined = undefined;
        let recentRunReceipts: LocalReceiptLike[] = [];
        try {
          const storedCtx = localStorage.getItem("personal-context");
          if (storedCtx) personalContext = JSON.parse(storedCtx);
        } catch { /* ignore */ }
        try {
          const storedProfile = localStorage.getItem("user-birth-profile");
          if (storedProfile) birthProfile = JSON.parse(storedProfile);
        } catch { /* ignore */ }
        try {
          const storedReceipts = localStorage.getItem("user-run-receipts") || localStorage.getItem("run-receipts");
          if (storedReceipts) recentRunReceipts = JSON.parse(storedReceipts);
        } catch { /* ignore */ }

        const res = await fetch("/api/forecast/weekly", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetWeekStart: from,
            currentFocus: ["business_finance"],
            birthProfile,
            personalContext,
            recentRunReceipts,
          }),
        });

        if (res.ok) {
          const apiData = await res.json();

          // Capture dailyRhythm from API or generate fallback
          if (apiData.dailyRhythm && apiData.dailyRhythm.length > 0) {
            setDailyRhythm(apiData.dailyRhythm);
          } else {
            generateLocalDailyRhythm();
          }

          const fo = apiData.forecastOutput;
          const wr = apiData.weeklyReview || (fo && (fo.outputJson || fo)) || null;
          if (wr || fo) {
            const src = { ...(fo || {}), ...((fo && fo.outputJson) || {}), ...(apiData.weeklyReview || {}) };
            const completedFromLocal = recentRunReceipts.filter((r: LocalReceiptLike) => Boolean(r.whatIDid)).length;
            const deferredFromLocal = recentRunReceipts.filter((r: LocalReceiptLike) => Boolean(r.whatIDeferred && r.whatIDeferred !== "N/A")).length;
            const rawSummary = src.runReceiptSummary;
            const normalizedReceiptSummary =
              rawSummary && typeof rawSummary === "object"
                ? {
                    completedCount: rawSummary.completedCount ?? completedFromLocal,
                    deferredCount: rawSummary.deferredCount ?? deferredFromLocal,
                    repeatedPatterns: Array.isArray(rawSummary.repeatedPatterns) && rawSummary.repeatedPatterns.length > 0
                      ? rawSummary.repeatedPatterns
                      : ["핵심 과제 집중 후 에너지 관리 패턴 점검 필요"],
                  }
                : {
                    completedCount: completedFromLocal,
                    deferredCount: deferredFromLocal,
                    repeatedPatterns:
                      typeof rawSummary === "string" && rawSummary
                        ? [rawSummary]
                        : recentRunReceipts.length > 0
                          ? recentRunReceipts.slice(0, 2).map((r: LocalReceiptLike) => r.whatILearned || r.whatIDid).filter(Boolean)
                          : ["최근 7일 실행 기록을 축적하여 주간 패턴을 추적합니다"],
                  };

            const mapped = {
              conclusion: src.oneLineConclusion || src.conclusion || src.summary || fo?.outputMarkdown?.substring(0, 200) || "",
              coreConcept: {
                name: String(src.weeklyCoreConcept || src.coreConcept || "정리·통합 (Consolidation)"),
                state: src.weeklyCoreConcept || src.conceptState || "consolidation",
                confidence: 0.85,
              },
              gapAnalysis: String(src.weeklyPrimaryGap || src.gapAnalysis || "근거 확보와 경계 설정을 병행하여 주간 실행 밀도를 높이세요."),
              targets: {
                evidence: Array.isArray(src.weeklyEvidenceTarget) ? src.weeklyEvidenceTarget.map(String) : [String(src.weeklyEvidenceTarget || "핵심 과제 2건 완료 및 검증")],
                boundary: Array.isArray(src.weeklyBoundaryTarget) ? src.weeklyBoundaryTarget : [src.weeklyBoundaryTarget || "과도한 야근 및 무리한 확약 주의"],
                conversion: Array.isArray(src.weeklyConversionTarget) ? src.weeklyConversionTarget : [src.weeklyConversionTarget || "아이디어를 주간 실행 체크리스트로 전환"],
              },
              riskTrajectory: Array.isArray(src.riskTrajectory) && src.riskTrajectory.length > 0
                ? src.riskTrajectory.map((rt: { day?: string; level?: string; riskLevel?: string; primaryRisk?: string }, idx: number) => ({
                    day: rt.day || ["월", "화", "수", "목", "금", "토", "일"][idx] || `D+${idx}`,
                    level: rt.level || rt.riskLevel || "medium",
                    primaryRisk: rt.primaryRisk,
                  }))
                : [
                    { day: "월", level: "low" }, { day: "화", level: "medium" }, { day: "수", level: "medium" },
                    { day: "목", level: "high" }, { day: "금", level: "medium" }, { day: "토", level: "low" }, { day: "일", level: "low" },
                  ],
              actionPolicy: {
                required: src.actionPolicy?.requiredActions || src.requiredActions || ["기존 핵심 프로젝트 마감 우선", "주간 우선순위 3건 외 신규 확장 보류"],
                forbidden: src.actionPolicy?.forbiddenActions || src.forbiddenActions || ["검증 없는 대규모 투자·계약 확약", "피로 누적 상태에서의 감정적 의사결정"],
                reviewQuestions: src.actionPolicy?.reviewQuestions || [],
              },
              runReceiptSummary: normalizedReceiptSummary,
              reflection: src.recompositionGoal || src.reflectionQuestion || "지난 주 보류했던 의사결정 중, 이번 주에 완료하거나 정리할 수 있는 것은 무엇인가요?",
            };

            if (!mapped.conclusion) {
              generateLocalWeekly(recentRunReceipts);
            } else {
              localStorage.setItem("weekly-forecast-cache", JSON.stringify(mapped));
              setData(mapped);
              if (apiData.richOutput) {
                setRichData(apiData.richOutput);
              }
            }
          } else {
            generateLocalWeekly(recentRunReceipts);
          }
        } else {
          if (res.status === 403) {
            const errJson = await res.json().catch(() => ({}));
            if (errJson?.code === "TRIAL_LIMIT_REACHED") {
              setTrialBanner({
                message: errJson.error || "무료 1회 체험이 완료되었습니다. 회원가입으로 기존 기록을 승계하고 심층 주간 리뷰를 이어서 보세요.",
                upgradeUrl: errJson.upgradeUrl || "/auth/sign-up?upgrade=1",
              });
            }
          }
          generateLocalWeekly(recentRunReceipts);
          generateLocalDailyRhythm();
        }
      } catch {
        generateLocalWeekly([]);
        generateLocalDailyRhythm();
      } finally {
        setLoading(false);
      }
    };

    /** Generate local 7-day rhythm using deterministic Manse engine fallback */
    const generateLocalDailyRhythm = () => {
      try {
        const storedChart = localStorage.getItem("user-manse-chart");
        if (!storedChart) return;

        const chart = JSON.parse(storedChart);
        const dmElement: FiveElement = (chart.dayMaster?.element as FiveElement) || "earth";

        const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
        const now = new Date();
        const day = now.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        const monday = new Date(now);
        monday.setDate(now.getDate() + diff);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);

        const toYmd = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

        const range = calculateDailyLuckRange({
          from: toYmd(monday),
          to: toYmd(sunday),
          timezone: "Asia/Seoul",
        });

        const rhythm: DailyRhythmEntry[] = range.days.slice(0, 7).map((entry, i) => {
          const stem = entry.pillar.stem;
          const element = STEM_ELEMENT_MAP[stem] || "earth";
          return {
            date: entry.date,
            dayLabel: DAY_LABELS[i] || "",
            stem,
            branch: entry.pillar.branch,
            element,
            elementEmoji: ELEMENT_EMOJI[element],
            energyLevel: getEnergyLevel(dmElement, element),
            focusArea: ELEMENT_FOCUS[element],
          };
        });
        setDailyRhythm(rhythm);
      } catch {
        // Ignore fallback generation errors
      }
    };

    const generateLocalWeekly = (recentReceipts: LocalReceiptLike[] = []) => {
      const storedChart = localStorage.getItem("user-manse-chart");
      let dmInfo = "토(earth)";
      if (storedChart) {
        try {
          const chart = JSON.parse(storedChart);
          dmInfo = `${chart.dayMaster?.stem || ""}(${chart.dayMaster?.element || "토"})`;
        } catch { /* ignore */ }
      }

      const completedCount = recentReceipts.filter((r: LocalReceiptLike) => Boolean(r.whatIDid)).length;
      const deferredCount = recentReceipts.filter((r: LocalReceiptLike) => Boolean(r.whatIDeferred && r.whatIDeferred !== "N/A")).length;

      const weeklyData = {
        conclusion: `이번 주는 일간 ${dmInfo}의 기류 아래, 확장보다는 정리와 점검에 적합한 주간입니다. 충동적 결정을 유보하고, 기존 프로젝트의 완결도를 높이는 데 집중하세요.`,
        coreConcept: { name: "정리", state: "consolidation", confidence: 0.82 },
        gapAnalysis: "근거(Evidence) 확보 수준이 낮습니다. 데이터 기반 의사결정을 강화하세요.",
        targets: {
          evidence: ["고객 피드백 3건 이상 수집", "경쟁사 분석 리포트 업데이트"],
          boundary: ["과도한 야근 주의", "SNS 노출 최소화"],
          conversion: ["리드 2건 → 미팅 전환", "제안서 1건 발송"],
        },
        riskTrajectory: [
          { day: "월", level: "low" }, { day: "화", level: "medium" }, { day: "수", level: "medium" },
          { day: "목", level: "high" }, { day: "금", level: "medium" }, { day: "토", level: "low" }, { day: "일", level: "low" },
        ],
        actionPolicy: {
          required: ["기존 프로젝트 마감 우선", "데이터 백업 및 정리"],
          forbidden: ["신규 대규모 투자 결정", "감정적 대응 (특히 목요일)"],
        },
        runReceiptSummary: {
          completedCount,
          deferredCount,
          repeatedPatterns:
            recentReceipts.length > 0
              ? recentReceipts.slice(0, 2).map((r: LocalReceiptLike) => r.whatILearned || r.whatIDid || "").filter((x): x is string => Boolean(x))
              : ["오전 집중 블록에서 실행 완료율이 높고, 오후 늦은 시간대 결정 보류가 유리함"],
        },
        reflection: "지난 주 보류했던 의사결정 중, 이번 주에 처리할 수 있는 것은 무엇인가요?",
      };
      localStorage.setItem("weekly-forecast-cache", JSON.stringify(weeklyData));
      setData(weeklyData);

      const storedChartForRich = localStorage.getItem("user-manse-chart");
      const chart = storedChartForRich ? JSON.parse(storedChartForRich) : null;
      if (chart) {
        const dm = chart.dayMaster;
        setRichData({
          gapAnalysis: {
            conceptGaps: ['이번 주 핵심 프로젝트의 중간 점검이 필요합니다'],
            evidenceGaps: ['주간 성과 기록을 정리하여 다음 주 계획에 반영하세요'],
            boundaryGaps: ['업무와 개인 시간의 경계를 명확히 하세요'],
            conversionGaps: ['이번 주 계획을 구체적 행동 항목 3개로 전환하세요'],
          },
          vibePrescription: {
            homomorphic: {
              element: dm?.element === '목' || dm?.element === '木' ? 'wood' : dm?.element === '화' || dm?.element === '火' ? 'fire' : 'earth',
              label: '이번 주 기운을 증폭하는 처방',
              rationale: `일간 ${dm?.stem || '?'}(${dm?.element || '?'})의 에너지와 조화하여 이번 주의 핵심 흐름을 극대화하세요.`,
              actions: ['주간 핵심 과제 1개 정의', '매일 15분 성찰 시간 확보'],
              sensory: { color: '일간 친화 색상', light: '자연광', space: '집중 가능한 공간', rhythm: '집중 음악', ritual: '주 시작 계획 세우기' },
            },
            complementary: {
              element: 'water',
              label: '부족한 기운을 보충하는 처방',
              rationale: '유연성과 회복의 에너지를 보충하여 주간 피로를 관리하세요.',
              actions: ['주 중 1회 가벼운 산책', '충분한 수분 섭취'],
              sensory: { color: '남색', light: '간접 조명', space: '조용한 공간', rhythm: '잔잔한 음악', ritual: '주말 리셋 시간' },
            },
          },
        });
      }
    };

    fetchData();
  }, []);

  const mockData = data || {
    conclusion: "",
    coreConcept: { name: "", state: "consolidation", confidence: 0 },
    gapAnalysis: "",
    targets: { evidence: [], boundary: [], conversion: [] },
    riskTrajectory: [],
    actionPolicy: { required: [], forbidden: [] },
    runReceiptSummary: { completedCount: 0, deferredCount: 0, repeatedPatterns: [] },
    reflection: "",
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-50 flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 flex flex-col relative overflow-x-hidden font-sans">
      <Navbar />
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-900/10 blur-glow pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-900/10 blur-glow pointer-events-none" />

      <div className="max-w-4xl mx-auto w-full px-6 py-12 relative z-10 flex-1">
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent mb-3">
            주간 운영 리뷰
          </h1>
        </div>

        {error && (
          <div role="alert" className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl text-xs text-red-400 text-center mb-6">
            {error}
          </div>
        )}

        <TrialUpgradeBanner banner={trialBanner} />

        <div className="space-y-6">
          {/* 7-Day Energy Rhythm (BEFORE conclusion) */}
          <DailyRhythmChart rhythm={dailyRhythm} />

          {/* Conclusion */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md">
            <p className="text-lg text-zinc-200 leading-relaxed font-medium">{mockData.conclusion}</p>
          </div>

          {/* Core Concept */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              핵심 컨셉 상태
            </h3>
            <div className="flex items-center gap-4">
              <span className="text-2xl font-bold text-indigo-400">{String(mockData.coreConcept.name)}</span>
              <span className="text-xs px-2 py-1 rounded-full bg-indigo-950/30 border border-indigo-900/30 text-indigo-400">
                {mockData.coreConcept.state}
              </span>
              <span className="text-xs text-zinc-500">신뢰도 {Math.round(mockData.coreConcept.confidence * 100)}%</span>
            </div>
          </div>

          {/* Gap Analysis */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              갭 분석
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">{String(mockData.gapAnalysis)}</p>
          </div>

          {/* Targets */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 space-y-3">
              <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">근거 확보 목표</h4>
              <ul className="space-y-2">
                {mockData.targets.evidence.map((t: string, i: number) => (
                  <li key={i} className="text-xs text-zinc-400 flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 mt-1.5" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 space-y-3">
              <h4 className="text-xs font-semibold text-amber-400 uppercase tracking-wider">경계선 목표</h4>
              <ul className="space-y-2">
                {mockData.targets.boundary.map((t: string, i: number) => (
                  <li key={i} className="text-xs text-zinc-400 flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 space-y-3">
              <h4 className="text-xs font-semibold text-purple-400 uppercase tracking-wider">전환 목표</h4>
              <ul className="space-y-2">
                {mockData.targets.conversion.map((t: string, i: number) => (
                  <li key={i} className="text-xs text-zinc-400 flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0 mt-1.5" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* WeeklyActionPolicyCard (Required & Forbidden Actions) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-400" />
                이번 주 필수 행동 (Required Actions)
              </h3>
              <ul className="space-y-3">
                {(mockData.actionPolicy?.required || []).map((act: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-zinc-300">
                    <span className="w-5 h-5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                이번 주 금지 행동 (Forbidden Actions)
              </h3>
              <ul className="space-y-3">
                {(mockData.actionPolicy?.forbidden || []).map((act: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-zinc-300">
                    <span className="w-5 h-5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5">
                      !
                    </span>
                    <span className="leading-relaxed">{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* RunReceiptSummaryCard (완료한 실행, 보류한 결정, 반복 패턴) */}
          {mockData.runReceiptSummary && (
            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-5">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-purple-400" />
                최근 실행 기록 요약 (Run-Receipt Summary)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/70">
                  <span className="text-xs text-zinc-500 block mb-1">완료한 실행</span>
                  <span className="text-2xl font-bold text-emerald-400">
                    {mockData.runReceiptSummary.completedCount ?? 0}건
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/70">
                  <span className="text-xs text-zinc-500 block mb-1">보류한 결정</span>
                  <span className="text-2xl font-bold text-amber-400">
                    {mockData.runReceiptSummary.deferredCount ?? 0}건
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1 p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/70">
                  <span className="text-xs text-zinc-500 block mb-1">관찰된 반복 패턴</span>
                  <ul className="space-y-1">
                    {(mockData.runReceiptSummary.repeatedPatterns || []).map((pat: string, idx: number) => (
                      <li key={idx} className="text-xs text-zinc-300 leading-relaxed">
                        • {pat}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Risk Trajectory */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-rose-400" />
              주간 리스크 궤적
            </h3>
            <div className="grid grid-cols-7 gap-2">
              {mockData.riskTrajectory.map((d, i: number) => (
                <div key={i} className="text-center space-y-2">
                  <span className="text-xs text-zinc-500 font-medium">{d.day}</span>
                  <div className={`mx-auto w-8 h-8 rounded-lg flex items-center justify-center ${
                    d.level === "high" ? "bg-rose-500/20 text-rose-400" :
                    d.level === "medium" ? "bg-amber-500/20 text-amber-400" :
                    "bg-emerald-500/20 text-emerald-400"
                  }`}>
                    {d.level === "high" ? <ArrowUpRight className="w-4 h-4" /> :
                     d.level === "medium" ? <Minus className="w-4 h-4" /> :
                     <ArrowDownRight className="w-4 h-4" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Reflection / Recomposition Goal */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-400" />
              주간 재구성 목표 & 성찰 질문
            </h3>
            <p className="text-sm text-zinc-400 italic leading-relaxed">&ldquo;{mockData.reflection}&rdquo;</p>
          </div>

          {/* GAP Analysis (from richOutput) */}
          {richData?.gapAnalysis && (
            <GapAnalysisPanel gapAnalysis={richData.gapAnalysis} />
          )}

          {/* Vibe Prescription (from richOutput) */}
          {richData?.vibePrescription && (
            <VibePrescriptionPanel {...richData.vibePrescription} />
          )}

          {/* 면책 조항 */}
          <DisclaimerBanner levels={['general']} />
        </div>
      </div>
    </div>
  );
}
