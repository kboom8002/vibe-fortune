"use client";

import { useState, useEffect } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { TrendingUp, Shield, Sparkles, AlertTriangle, Calendar, Target, BarChart3, Lightbulb, Layers } from "lucide-react";
import { GapAnalysisPanel } from "@/components/gap-analysis-panel";
import { VibePrescriptionPanel } from "@/components/vibe-prescription-panel";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import { calculateDailyLuckRange } from "@/lib/manse";
import { TrialUpgradeBanner } from "@/components/TrialUpgradeBanner";

// ── Types for 4-week breakdown ──
type FiveElement = "wood" | "fire" | "earth" | "metal" | "water";
type DomainKey = "career" | "finance" | "relationship" | "health" | "creativity" | "learning";

interface WeekBreakdown {
  weekLabel: string;
  dominantElement: FiveElement;
  elementEmoji: string;
  theme: string;
  strategy: string;
  domains: { key: DomainKey; label: string; energy: "high" | "medium" | "low" }[];
}

const ENERGY_COLORS: Record<string, string> = {
  high: "bg-emerald-500/60",
  medium: "bg-blue-500/40",
  low: "bg-zinc-700/40",
};

const ELEMENT_BG: Record<FiveElement, string> = {
  wood: "from-emerald-950/40 to-emerald-900/20",
  fire: "from-rose-950/40 to-rose-900/20",
  earth: "from-amber-950/40 to-amber-900/20",
  metal: "from-zinc-800/40 to-zinc-700/20",
  water: "from-blue-950/40 to-blue-900/20",
};

const ELEMENT_THEME: Record<FiveElement, string> = {
  wood: "성장·확장", fire: "표현·실행", earth: "안정·축적",
  metal: "정리·최적화", water: "회복·전략",
};

const ELEMENT_EMOJI: Record<FiveElement, string> = {
  wood: "🌿", fire: "🔥", earth: "⛰️", metal: "⚙️", water: "💧",
};

const ELEMENT_STRATEGY: Record<FiveElement, string> = {
  wood: "새로운 기회를 탐색하고 성장 동력을 확보하세요",
  fire: "적극적으로 표현하고 핵심 프로젝트를 추진하세요",
  earth: "기반을 다지고 안정적인 루틴을 유지하세요",
  metal: "불필요한 것을 정리하고 효율을 극대화하세요",
  water: "충분히 쉬며 전략적 사고에 시간을 투자하세요",
};

const DOMAINS: DomainKey[] = ["career", "finance", "relationship", "health", "creativity", "learning"];
const DOMAIN_LABELS: Record<DomainKey, string> = {
  career: "커리어", finance: "재무", relationship: "관계",
  health: "건강", creativity: "창의", learning: "학습",
};

const DOMAIN_ELEMENT_AFFINITY: Record<DomainKey, Record<FiveElement, "high" | "medium" | "low">> = {
  career:       { wood: "high",   fire: "high",   earth: "medium", metal: "medium", water: "low" },
  finance:      { wood: "low",    fire: "low",    earth: "high",   metal: "high",   water: "medium" },
  relationship: { wood: "medium", fire: "high",   earth: "medium", metal: "low",    water: "high" },
  health:       { wood: "high",   fire: "medium", earth: "high",   metal: "low",    water: "high" },
  creativity:   { wood: "high",   fire: "high",   earth: "low",    metal: "medium", water: "high" },
  learning:     { wood: "high",   fire: "medium", earth: "medium", metal: "high",   water: "high" },
};

const STEM_ELEMENT_MAP: Record<string, FiveElement> = {
  "甲": "wood", "乙": "wood", "丙": "fire", "丁": "fire",
  "戊": "earth", "己": "earth", "庚": "metal", "辛": "metal",
  "壬": "water", "癸": "water",
};

// ─────────────────────────────────────────────────────────

interface MonthlyDataLike {
  conclusion: string;
  conceptPortfolio: Array<{ name: string; weight: number; state: string }>;
  riskPortfolio: Array<{ domain: string; level: string; note: string }>;
  evidenceTarget: string[];
  boundaryPolicy: string[];
  threePillars: {
    revenue: { score: number; advice: string };
    relationship: { score: number; advice: string };
    recovery: { score: number; advice: string };
  };
  actionCalendar: Array<{ week: string; policyMode?: string; focus: string; forbiddenFocus?: string }>;
}

export default function MonthlyPage() {
  const [data, setData] = useState<MonthlyDataLike | null>(null);
  const [richData, setRichData] = useState<{ gapAnalysis?: Parameters<typeof GapAnalysisPanel>[0]["gapAnalysis"]; vibePrescription?: Parameters<typeof VibePrescriptionPanel>[0] } | null>(null);
  const [weeklyBreakdown, setWeeklyBreakdown] = useState<WeekBreakdown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trialBanner, setTrialBanner] = useState<{ message: string; upgradeUrl: string } | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const month = new Date().toISOString().substring(0, 7);

        let personalContext: Record<string, unknown> | undefined = undefined;
        let birthProfile: Record<string, unknown> | undefined = undefined;
        let recentRunReceipts: Array<Record<string, unknown>> | undefined = undefined;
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

        const res = await fetch("/api/forecast/monthly", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetMonth: month,
            currentFocus: ["business_finance"],
            birthProfile,
            personalContext,
            recentRunReceipts,
          }),
        });

        if (res.ok) {
          const apiData = await res.json();

          if (apiData.weeklyBreakdown && apiData.weeklyBreakdown.length > 0) {
            setWeeklyBreakdown(apiData.weeklyBreakdown);
          } else {
            generateLocalWeeklyBreakdown();
          }

          const fo = apiData.forecastOutput;
          const mp = apiData.monthlyPlan || (fo && (fo.outputJson || fo)) || null;
          if (mp || fo) {
            const src = { ...(fo || {}), ...((fo && fo.outputJson) || {}), ...(apiData.monthlyPlan || {}) };
            const conceptPort = Array.isArray(src.monthlyConceptPortfolio) && src.monthlyConceptPortfolio.length > 0
              ? src.monthlyConceptPortfolio.map((c: string | { name: string; weight: number; state: string }, i: number) =>
                  typeof c === "string"
                    ? {
                        name: c.split("(")[0]?.trim() || c,
                        weight: i === 0 ? 0.4 : 0.3,
                        state: c.toLowerCase().includes("consolidation")
                          ? "consolidation"
                          : c.toLowerCase().includes("expansion")
                            ? "expansion"
                            : "cleanup",
                      }
                    : c
                )
              : [
                  { name: "재정비", weight: 0.4, state: "cleanup" },
                  { name: "학습·축적", weight: 0.3, state: "expansion" },
                  { name: "관계 조율", weight: 0.3, state: "consolidation" },
                ];

            const riskPort = Array.isArray(src.monthlyRiskPortfolio) && src.monthlyRiskPortfolio.length > 0
              ? src.monthlyRiskPortfolio.map((r: string | { domain: string; level: string; note: string }) =>
                  typeof r === "string"
                    ? { domain: r.split(" ")[0] || "일반", level: "medium", note: r }
                    : r
                )
              : [
                  { domain: "재무", level: "medium", note: "불필요한 고정 지출 모니터링 필요" },
                  { domain: "건강", level: "low", note: "수면·회복 루틴 안정적 유지" },
                  { domain: "관계", level: "medium", note: "핵심 파트너십 경계선 재정립" },
                ];

            const mapped = {
              conclusion: src.oneLineConclusion || src.conclusion || src.summary || fo?.outputMarkdown?.substring(0, 200) || "",
              conceptPortfolio: conceptPort,
              riskPortfolio: riskPort,
              evidenceTarget: Array.isArray(src.evidenceTarget) && src.evidenceTarget.length > 0
                ? src.evidenceTarget
                : ["핵심 프로젝트 지표 2건 데이터화", "고객/파트너 피드백 5건 이상 문서화"],
              boundaryPolicy: Array.isArray(src.boundaryPolicy) && src.boundaryPolicy.length > 0
                ? src.boundaryPolicy
                : ["검증되지 않은 신규 확장 요청 24시간 보류", "주 2회 이상 야간 업무 금지 및 회복 시간 확보"],
              threePillars: {
                revenue: { score: 65, advice: (src.revenuePolicy || [])[0] || "기존 매출원 최적화 및 현금흐름 점검" },
                relationship: { score: 55, advice: (src.relationshipPolicy || [])[0] || "핵심 관계 3인에 집중, 무리한 네트워킹 자제" },
                recovery: { score: 75, advice: (src.recoveryPolicy || [])[0] || "규칙적 수면과 주 2회 유산소 회복 루틴" },
              },
              actionCalendar: Array.isArray(src.monthlyActionCalendar) && src.monthlyActionCalendar.length > 0
                ? src.monthlyActionCalendar.map((w: { week: string; policyMode?: string; recommendedFocus?: string; focus?: string; forbiddenFocus?: string }) => ({
                    week: w.week,
                    policyMode: w.policyMode || "Consolidation",
                    focus: w.recommendedFocus || w.focus || "",
                    forbiddenFocus: w.forbiddenFocus || "",
                  }))
                : [
                    { week: "1주차", policyMode: "Consolidation", focus: "현황 진단 및 우선순위 정리" },
                    { week: "2주차", policyMode: "Expansion", focus: "핵심 과제 집중 실행" },
                    { week: "3주차", policyMode: "Cleanup", focus: "관계 소통 및 미결 사항 정리" },
                    { week: "4주차", policyMode: "Recovery", focus: "월간 회고 및 다음 달 전략" },
                  ],
            };

            if (!mapped.conclusion) {
              generateLocalMonthly();
            } else {
              localStorage.setItem("monthly-forecast-cache", JSON.stringify(mapped));
              setData(mapped);
              if (apiData.richOutput) {
                setRichData(apiData.richOutput);
              }
            }
          } else {
            generateLocalMonthly();
          }
        } else {
          if (res.status === 403) {
            const errJson = await res.json().catch(() => ({}));
            if (errJson?.code === "TRIAL_LIMIT_REACHED") {
              setTrialBanner({
                message: errJson.error || "무료 1회 체험이 완료되었습니다. 회원가입으로 기존 기록을 승계하고 심층 월간 분석을 이어서 보세요.",
                upgradeUrl: errJson.upgradeUrl || "/auth/sign-up?upgrade=1",
              });
            }
          }
          generateLocalMonthly();
          generateLocalWeeklyBreakdown();
        }
      } catch {
        generateLocalMonthly();
        generateLocalWeeklyBreakdown();
      } finally {
        setLoading(false);
      }
    };

    const generateLocalWeeklyBreakdown = () => {
      try {
        const WEEK_LABELS = ["1주차", "2주차", "3주차", "4주차"];
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const lastDayOfMonth = new Date(year, month, 0).getDate();
        const breakdown: WeekBreakdown[] = [];

        for (let w = 0; w < 4; w++) {
          const midDay = Math.min(1 + w * 7 + 3, lastDayOfMonth);
          const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(midDay).padStart(2, "0")}`;
          const range = calculateDailyLuckRange({
            from: dateStr,
            to: dateStr,
            timezone: "Asia/Seoul",
          });
          const stem = range.days[0]?.pillar.stem || "戊";
          const element: FiveElement = STEM_ELEMENT_MAP[stem] || "earth";

          breakdown.push({
            weekLabel: WEEK_LABELS[w],
            dominantElement: element,
            elementEmoji: ELEMENT_EMOJI[element],
            theme: ELEMENT_THEME[element],
            strategy: ELEMENT_STRATEGY[element],
            domains: DOMAINS.map(dk => ({
              key: dk,
              label: DOMAIN_LABELS[dk],
              energy: DOMAIN_ELEMENT_AFFINITY[dk][element],
            })),
          });
        }
        setWeeklyBreakdown(breakdown);
      } catch {}
    };

    const generateLocalMonthly = () => {
      const storedChart = localStorage.getItem("user-manse-chart");
      let dmElement = "토";
      if (storedChart) {
        try { dmElement = JSON.parse(storedChart).dayMaster?.element || "토"; } catch { }
      }
      const elementMap: Record<string, string> = { "木": "목(木)", "火": "화(火)", "土": "토(土)", "金": "금(金)", "水": "수(水)", "목": "목(木)", "화": "화(火)", "토": "토(土)", "금": "금(金)", "수": "수(水)", "wood": "목(木)", "fire": "화(火)", "earth": "토(土)", "metal": "금(金)", "water": "수(水)" };

      const monthlyData = {
        conclusion: `이번 달은 일간 ${elementMap[dmElement] || "토(土)"}의 구조적 기류 아래, 내면 탐색과 중장기 전략 수립에 적합합니다.`,
        conceptPortfolio: [{ name: "재정비", weight: 0.4, state: "cleanup" }, { name: "학습", weight: 0.3, state: "expansion" }, { name: "관계정리", weight: 0.3, state: "consolidation" }],
        riskPortfolio: [{ domain: "재무", level: "medium", note: "불필요한 지출 모니터링 필요" }, { domain: "건강", level: "low", note: "수면 패턴 안정적" }, { domain: "관계", level: "high", note: "핵심 관계 재정립 시점" }],
        evidenceTarget: ["핵심 프로젝트 성과 지표 2건 데이터화", "주요 의사결정 전 체크리스트 3항목 검증"],
        boundaryPolicy: ["검증되지 않은 신규 확장 요청 24시간 보류", "주 2회 이상 야간 업무 금지 및 회복 시간 확보"],
        threePillars: { revenue: { score: 65, advice: "보수적 운영, 기존 매출원 최적화" }, relationship: { score: 45, advice: "핵심 인맥 3인에 집중, 확장 자제" }, recovery: { score: 80, advice: "규칙적 수면과 주 2회 운동 유지" } },
        actionCalendar: [{ week: "1주차", focus: "현황 진단" }, { week: "2주차", focus: "우선순위 재설정" }, { week: "3주차", focus: "관계 소통" }, { week: "4주차", focus: "회고" }],
      };
      localStorage.setItem("monthly-forecast-cache", JSON.stringify(monthlyData));
      setData(monthlyData);
    };

    fetchData();
  }, []);

  const mockData = data || {
    conclusion: "",
    conceptPortfolio: [],
    riskPortfolio: [],
    evidenceTarget: [],
    boundaryPolicy: [],
    threePillars: { revenue: { score: 0, advice: "" }, relationship: { score: 0, advice: "" }, recovery: { score: 0, advice: "" } },
    actionCalendar: [],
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
      <div className="max-w-4xl mx-auto w-full px-6 py-12 relative z-10 flex-1">
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent mb-3">
            월간 분석 포트폴리오
          </h1>
        </div>

        <TrialUpgradeBanner banner={trialBanner} />

        <div className="space-y-6">
          {/* 4-Week Strategy Calendar & Heatmap */}
          {weeklyBreakdown.length > 0 && (
            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-6">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                이번 달 4주 전략 캘린더
              </h3>

              <div className="grid grid-cols-2 gap-3">
                {weeklyBreakdown.map((w, i) => (
                  <div key={i} className={`p-4 rounded-2xl bg-gradient-to-br ${ELEMENT_BG[w.dominantElement]} border border-zinc-800/50 space-y-2`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-300">{w.weekLabel}</span>
                      <span className="text-lg">{w.elementEmoji}</span>
                    </div>
                    <p className="text-sm font-medium text-zinc-200">{w.theme}</p>
                    <p className="text-xs text-zinc-400 leading-relaxed">{w.strategy}</p>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">영역별 에너지 히트맵</h4>
                <div className="grid gap-1" style={{ gridTemplateColumns: '80px repeat(4, 1fr)' }}>
                  <div />
                  {weeklyBreakdown.map((w, i) => (
                    <div key={i} className="text-center text-[10px] text-zinc-500 font-medium pb-1">{w.weekLabel}</div>
                  ))}
                  {weeklyBreakdown[0]?.domains.map((domain, di) => (
                    <>
                      <div key={`label-${di}`} className="text-xs text-zinc-400 flex items-center">{domain.label}</div>
                      {weeklyBreakdown.map((w, wi) => {
                        const energy = w.domains[di]?.energy || 'low';
                        return (
                          <div
                            key={`${di}-${wi}`}
                            className={`h-6 rounded ${ENERGY_COLORS[energy]} flex items-center justify-center`}
                            title={`${domain.label} ${w.weekLabel}: ${energy}`}
                          >
                            <span className="text-[8px] text-zinc-300 font-medium">
                              {energy === 'high' ? '▲' : energy === 'medium' ? '●' : '▽'}
                            </span>
                          </div>
                        );
                      })}
                    </>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Conclusion */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md">
            <p className="text-lg text-zinc-200 leading-relaxed font-medium">{mockData.conclusion}</p>
          </div>

          {/* Concept Portfolio */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              컨셉 포트폴리오
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {mockData.conceptPortfolio.map((c, i: number) => (
                <div key={i} className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 hover:border-indigo-500/10 transition-all space-y-2">
                  <span className="text-lg font-bold text-indigo-400">{String(c.name)}</span>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${c.weight * 100}%` }} />
                    </div>
                    <span className="text-xs text-zinc-500">{Math.round(c.weight * 100)}%</span>
                  </div>
                  <span className="text-xs text-zinc-500">{c.state}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Risk Portfolio */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              리스크 포트폴리오
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {mockData.riskPortfolio.map((r, i: number) => (
                <div key={i} className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 hover:border-purple-500/10 transition-all space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-zinc-300">{String(r.domain)}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      r.level === "high" ? "bg-rose-500/20 text-rose-400" :
                      r.level === "medium" ? "bg-amber-500/20 text-amber-400" :
                      "bg-emerald-500/20 text-emerald-400"
                    }`}>{r.level}</span>
                  </div>
                  <p className="text-xs text-zinc-500">{String(r.note)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* EvidenceTargetCard & BoundaryPolicyCard (08_UI_UX_SPEC.md §5.8) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <Target className="w-4 h-4 text-emerald-400" />
                이번 달 근거 확보 목표 (Evidence Target)
              </h3>
              <ul className="space-y-3">
                {(mockData.evidenceTarget || []).map((item: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-3 text-xs text-zinc-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 mt-1.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
              <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400" />
                이번 달 경계선 정책 (Boundary Policy)
              </h3>
              <ul className="space-y-3">
                {(mockData.boundaryPolicy || []).map((item: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-3 text-xs text-zinc-300">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Three Pillars */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              3대 영역 조율
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { key: "revenue", label: "수익", icon: TrendingUp, color: "text-emerald-400" },
                { key: "relationship", label: "관계", icon: Target, color: "text-purple-400" },
                { key: "recovery", label: "회복", icon: Shield, color: "text-sky-400" },
              ].map(({ key, label, icon: Icon, color }) => {
                const pillar = mockData.threePillars[key as keyof typeof mockData.threePillars];
                return (
                  <div key={key} className="p-6 rounded-2xl bg-zinc-900/20 border border-zinc-800 hover:border-pink-500/10 transition-all space-y-2">
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className={`w-4 h-4 ${color}`} />
                      <span className="text-sm font-semibold text-zinc-300">{label}</span>
                      <span className="text-xs text-zinc-500 ml-auto">{pillar.score}점</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pillar.score}%` }} />
                    </div>
                    <p className="text-xs text-zinc-500 mt-2">{pillar.advice}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Calendar */}
          <div className="p-8 rounded-3xl bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md space-y-4">
            <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-400" />
              행동 캘린더
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {mockData.actionCalendar.map((a, i: number) => (
                <div key={i} className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-3">
                  <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">{a.week}</span>
                  <p className="text-xs text-zinc-400 leading-relaxed">{a.focus}</p>
                </div>
              ))}
            </div>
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
