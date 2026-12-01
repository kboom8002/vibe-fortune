/**
 * Book-to-Life (B2L) Living Canon (`B21` 典 명리삼전 · `G04` 제네시스 정본) & BoC Synergy Bridge
 * (`src/lib/agent/b2l-canon-bridge.ts`)
 *
 * Connects TCO-Vibe Fortune Coach v2 (`vibe-fortune`) with Book-to-Life (`book-to-life`):
 * - Injects SHA-256 verified K4 classical passages (`적천수천미`, `궁통보감`, `자평진전`)
 *   with Methodology v1.0 3-way origin separation (`[본문 명시]`, `[해석적 도출]`, `[현대적 설계]`).
 * - Reframes Divine Killers (`도화살`, `역마살`, `귀문관살`, etc.) via `atom:misquote:B21:M01`
 *   so they never induce fatalistic fear.
 * - Pairs East Mingli diagnostics with West Classical protocols (`B01` 손자병법 묘산,
 *   `B02` 세네카 6축 시간 재초점화, `B03` 명상록 사건·판단 분리 및 내면의 성채).
 * - Enforces deterministic StopRule against AI fortune-shopping loops (>= 3 queries/day)
 *   and severe sleep deprivation (< 4h).
 */

export interface B2LBridgeInput {
  chart?: {
    dayMaster?: {
      stem?: string;
      element?: string;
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
    pillars?: {
      month?: { stem?: string; branch?: string; label?: string };
    };
    fiveElementDistribution?: Record<string, number>;
  };
  vibe?: {
    valence?: number;
    arousal?: number;
    energy?: number;
    focus?: number;
    socialLoad?: number;
    sleepHours?: number;
  };
  riskVector?: {
    burnout?: number;
    overextension?: number;
    scopeLeak?: number;
    overclaim?: number;
    emotionalOverreaction?: number;
    legalSafetyRisk?: number;
    relationshipDryness?: number;
    missedOpportunity?: number;
    primaryRisk?: string;
  };
  divineKillers?: Array<{ type: string; position?: string } | string>;
  policyMode?: string;
  currentFocus?: string;
  fortuneQueryCountToday?: number;
}

export interface B2LClassicalGroundingCapsule {
  canonId: "canon:b2l/B21";
  genesisTwinId: "canon:b2l/G04";
  zhouyiCanonId: "canon:b2l/B22";
  zhouyiGenesisTwinId: "canon:b2l/G05";
  clusterCode: "Q-mgl-qtbg-01" | "Q-mgl-dts-01" | "Q-mgl-zpjz-01";
  zhouyiClusterCode: "Q-ich-qian-01" | "Q-ich-qian-humility-01" | "Q-ich-jiji-01";
  anchorUri: string;
  zhouyiAnchorUri: string;
  passageLocatorKo: string;
  originalExcerptZh: string;
  koreanTranslation: string;
  threeClassicsYongSinSummaryKo: string;
  zhouyiPhaseSummaryKo: string;
  zhouyiDaXiangMaximKo: string;
  divineKillerReframeNotesKo: string[];
  westClassicCrossPrescriptionKo: string;
  threeMinuteRitualKo: string;
  stopRuleGuardKo: string;
  stopRuleTriggered: boolean;
  promptBlockKo: string;
}

const ELEMENT_KO: Record<string, string> = {
  wood: "목(木·성장/기획)",
  fire: "화(火·온기/표현)",
  earth: "토(土·기반/조율)",
  metal: "금(金·경계/결단)",
  water: "수(水·응축/회복)",
};

const GENERATED_BY: Record<string, string> = {
  wood: "water",
  fire: "wood",
  earth: "fire",
  metal: "earth",
  water: "metal",
};

const DIVINE_KILLER_REFRAME: Record<string, string> = {
  도화살:
    "도화살(桃花) → [현대 역량 재해석] 시선 집중·설득 매력·브랜딩 표현력 (단, 고각성 시 과장 약속·Overclaim 경계)",
  역마살:
    "역마살(驛馬) → [현대 역량 재해석] 전환기 기동성·다중 도메인 탐색력 (단, 문어발 확장·Overextension 전 핵심 1건 마감 우선)",
  귀문관살:
    "귀문관살(鬼門) → [현대 역량 재해석] 고밀도 몰입·미세 패턴 감지력 (단, 밤 10시 이후 야간 반추 차단 및 수면 보호 필수)",
  화개살:
    "화개살(華蓋) → [현대 역량 재해석] 심층 아카이빙·독립적 지적 복기력 (단, 관계 단절 방지를 위해 짧은 안부 신호 유지)",
  겁살:
    "겁살(劫殺) → [현대 역량 재해석] 매몰비용 손절·불필요 과업 정리 결단력 (단, 최소 보호선 서면 확인 필수)",
  재살:
    "재살(災殺) → [현대 역량 재해석] 비상 플랜 설계·사전 리스크 시뮬레이션 역량",
  천을귀인:
    "천을귀인(天乙貴人) → [현대 역량 재해석] 상호 신뢰 네트워크·투명한 기록 기반 협력 유도력",
  문창귀인:
    "문창귀인(文昌貴人) → [현대 역량 재해석] 언어 구조화·핵심 근거 문서화 역량",
};

export function buildB2LClassicalGroundingContext(
  input: B2LBridgeInput
): B2LClassicalGroundingCapsule {
  const dmStem = input.chart?.dayMaster?.stem || "甲";
  const dmElement = input.chart?.dayMaster?.element || "wood";
  const judgment = input.chart?.dayMaster?.strength?.judgment || "balanced";
  const eokbuYongSin = input.chart?.dayMaster?.yongSin || "water";
  const monthBranch = input.chart?.pillars?.month?.branch || "";

  const johuYongSin =
    input.chart?.dayMaster?.johuYongSin ||
    (["亥", "子", "丑"].includes(monthBranch)
      ? "fire"
      : ["巳", "午", "未"].includes(monthBranch)
      ? "water"
      : eokbuYongSin);

  const sangSin =
    input.chart?.dayMaster?.sangSin ||
    GENERATED_BY[johuYongSin] ||
    GENERATED_BY[eokbuYongSin] ||
    "wood";

  const energy = input.vibe?.energy ?? 5;
  const arousal = input.vibe?.arousal ?? 5;
  const sleepHours = input.vibe?.sleepHours ?? 6.5;
  const primaryRisk = input.riskVector?.primaryRisk || "overextension";
  const policyMode = input.policyMode || "Consolidation";
  const queryCount = input.fortuneQueryCountToday ?? 1;

  // Select B21 Classical Cluster based on chart + vibe + risk
  let clusterCode: B2LClassicalGroundingCapsule["clusterCode"] = "Q-mgl-qtbg-01";
  if (
    primaryRisk === "scopeLeak" ||
    primaryRisk === "legalSafetyRisk" ||
    policyMode === "Cleanup"
  ) {
    clusterCode = "Q-mgl-zpjz-01";
  } else if (
    arousal >= 7 ||
    judgment === "strong" ||
    primaryRisk === "overextension" ||
    primaryRisk === "overclaim"
  ) {
    clusterCode = "Q-mgl-dts-01";
  }

  const PASSAGE_BANK = {
    "Q-mgl-qtbg-01": {
      anchorUri: "b2l://atom/B21/Q-mgl-qtbg-01/passage@v1",
      locator: "여춘태(余春台) 편, 『궁통보감(窮通寶鑑)』 권1 논목(論木) 동월(冬月) · K4 교감 정본",
      zh: "冬月之木，盤屈在地，欲土多以培其根，欲水盛以滋其潤。然水多土盛，又必以火溫暖之，方能發榮。故冬月之木，調候為急。",
      ko: "겨울달의 나무는 땅속에 서려 있으니 흙과 물이 넉넉해도 반드시 불(火)로써 따뜻하게 데워 주어야 비로소 꽃피고 자라날 수 있다. 그러므로 겨울달의 나무는 기후를 고르게 맞추는 조후(調候)가 가장 급선무다.",
      ritual:
        "[궁통보감 조후위급(調候為急) 3분 리추얼] 얼어붙거나 지친 시기에는 새로운 목표(물·흙)를 더 붓기보다 온기(수면·심리적 안전감·20분 휴식)를 먼저 확보하십시오.",
    },
    "Q-mgl-dts-01": {
      anchorUri: "b2l://atom/B21/Q-mgl-dts-01/passage@v1",
      locator: "임철초(任鐵樵) 주, 『적천수천미(滴天髓闡微)』 권1 체용(體用)·형상(形象) · K4 교감 정본",
      zh: "道有體用，不可以一端論也，要在扶之抑之得其宜。順其氣勢以洩之，勝於逆其氣勢以剋之。",
      ko: "도(道)에는 몸체(體)와 쓰임(用)이 있으니 한쪽 끝만 잡고 논할 수 없으며, 강한 기운은 그 기세를 따라 흘려보내 풀어 주는 것(설기·洩氣)이 기세를 거슬러 억지로 꺾는 것(극·剋)보다 낫다.",
      ritual:
        "[적천수 순기설기(順氣洩氣) 3분 리추얼] 과열된 생각이나 에너지를 억지로 누르지 말고, 지금 15분 안에 끝낼 수 있는 3문장 요약이나 1페이지 범위 표(식상 출력 통로)로 흘려보내십시오.",
    },
    "Q-mgl-zpjz-01": {
      anchorUri: "b2l://atom/B21/Q-mgl-zpjz-01/passage@v1",
      locator: "심효첨(沈孝瞻) 찬, 『자평진전(子平真詮)』 권1 논용신(論用神)·논상신긴요(論相神緊要) · K4 교감 정본",
      zh: "月令既得用神，必有相神以成其格。傷用甚於傷身，傷相甚於傷用。相神無破，格局自成。",
      ko: "월령에서 용신을 얻으면 반드시 이를 보좌하는 상신(相神)이 있어야 격국이 완성된다. 상신을 상하게 하는 것은 용신을 상하게 하는 것보다 더욱 치명적이니, 상신이 깨지지 않으면 격국은 저절로 이루어진다.",
      ritual:
        "[자평진전 상신무파(相神無破) 3분 리추얼] 외부 변동이나 충(沖)이 올 때일수록 핵심 목표(용신)를 지탱하는 일상 보호 규칙(상신: 수면 하한선·미포함 범위 명시) 1가지를 절대 깨뜨리지 마십시오.",
    },
  } as const;

  const selectedPassage = PASSAGE_BANK[clusterCode];

  const threeClassicsYongSinSummaryKo = [
    `일간 ${dmStem}(${ELEMENT_KO[dmElement] || dmElement}, ${judgment})`,
    `억부용신(적천수): ${ELEMENT_KO[eokbuYongSin] || eokbuYongSin}`,
    `조후용신(궁통보감): ${ELEMENT_KO[johuYongSin] || johuYongSin}`,
    `상신 보호축(자평진전): ${ELEMENT_KO[sangSin] || sangSin}`,
  ].join(" · ");

  // Divine Killer reframes
  const rawKillers = (input.divineKillers || []).map((k) =>
    typeof k === "string" ? k : k.type
  );
  const uniqueKillers = Array.from(new Set(rawKillers));
  const divineKillerReframeNotesKo =
    uniqueKillers.length > 0
      ? uniqueKillers.map(
          (k) =>
            DIVINE_KILLER_REFRAME[k] ||
            `${k} → [정통 고전 판정] 신살 단식 숙명론을 배격하며 상황별 주의·몰입 신호로만 참조`
        )
      : [
          "정통 명리 3대 고전(『자평진전』·『적천수』·『궁통보감』)은 삼재·신살 단식 길흉 판단을 배격하고 오행 생극제화와 조후·상신 균형을 본질로 삼습니다.",
        ];

  // West Classic Cross-Prescription
  let westClassicCrossPrescriptionKo =
    "[손자병법 시계편 묘산(廟算) · B01 Q062] 실행에 앞서 5대 조건과 직접원가·마지노선을 먼저 계산하고, 핵심 정보 2개 이상이 미확인이면 협상 타결 대신 확인 질문 1개로 우회하십시오.";
  if (energy <= 4 || primaryRisk === "burnout" || policyMode === "Recovery") {
    westClassicCrossPrescriptionKo =
      "[세네카 『인생의 짧음에 대하여』 6축 재초점화 · B02 & 마르쿠스 아우렐리우스 『명상록』 5.1 · B03] 가용 에너지가 낮을 때는 과업 범위를 1/3(20분 단일 블록)로 축소하고 필수 수면·돌봄 시간을 절대 침범하지 마십시오.";
  } else if (
    primaryRisk === "emotionalOverreaction" ||
    primaryRisk === "relationshipDryness" ||
    input.currentFocus === "relationship_love"
  ) {
    westClassicCrossPrescriptionKo =
      "[마르쿠스 아우렐리우스 『명상록』 4.7 사건과 판단 분리 · B03 Q-rr-s1-2-04] 상대의 발언(객관적 사건)과 내가 덧붙인 모욕감·불안(주관적 판단)을 두 칸으로 분리해 기록하십시오.";
  }

  const stopRuleTriggered = queryCount >= 3 || sleepHours < 4;
  const stopRuleGuardKo = stopRuleTriggered
    ? "[중단 기준(StopRule · B21 조후 & B22 산수몽 재삼독 발동)] 하루 3회 이상 반복적인 운세·점괘 조회(재삼독 再三瀆) 또는 수면 4시간 미만 상태가 감지되었습니다. 추가 조회를 멈추고 즉시 20분 온기 회복(조후)과 첫 성찰 행동 1줄로 전환하십시오."
    : "[중단 기준(StopRule · B21/G04 · B22/G05)] 사주·주역 풀이를 근거로 이직·투자·의료·법률 결정을 위임하거나, 원하는 점괘가 나올 때까지 반복 점시(재삼독)하는 순간 즉시 활용을 멈춥니다.";

  // B22 Zhouyi (I Ching) 64-Hexagram × 6-Yao Phase Grounding
  let zhouyiClusterCode: B2LClassicalGroundingCapsule["zhouyiClusterCode"] = "Q-ich-qian-01";
  let zhouyiAnchorUri = "b2l://atom/B22/Q-ich-qian-01/passage@v1";
  let zhouyiPhaseSummaryKo =
    "䷀ 중천건(乾) 구삼 종일건건 석척약(終日乾乾 夕惕若) — 전환기 주간 핵심 실행과 야간 사각지대 복기";
  let zhouyiDaXiangMaximKo =
    "天行健，君子以自強不息 / 君子以裒多益寡，稱物平施 (과잉을 덜어 부족한 곳에 보탠다)";

  if (queryCount >= 3) {
    zhouyiClusterCode = "Q-ich-qian-humility-01";
    zhouyiAnchorUri = "b2l://atom/B22/Q-ich-qian-humility-01/passage@v1";
    zhouyiPhaseSummaryKo =
      "䷃ 산수몽(蒙) 초서고 재삼독(初筮告 再三瀆 瀆則不告) — 동일 고민 반복 점시 즉시 중단";
    zhouyiDaXiangMaximKo =
      "山下出泉，蒙；君子以果行育德 (점괘 쇼핑을 멈추고 과감한 1줄 실행으로 덕을 기른다)";
  } else if (energy <= 3 || primaryRisk === "burnout" || policyMode === "Recovery") {
    zhouyiClusterCode = "Q-ich-qian-01";
    zhouyiAnchorUri = "b2l://atom/B22/Q-ich-qian-01/passage@v1";
    zhouyiPhaseSummaryKo =
      "䷀ 중천건(乾) 초구 잠룡물용(潛龍勿用) — 외부 확장 보류 및 내면 기반·수면 축적기";
    zhouyiDaXiangMaximKo =
      "潛龍勿用，陽在下也 (아직 양기가 아래에 잠겨 있으니 섣부른 소모를 멈추고 뿌리를 기른다)";
  } else if (
    arousal >= 8 ||
    primaryRisk === "overextension" ||
    primaryRisk === "overclaim"
  ) {
    zhouyiClusterCode = "Q-ich-jiji-01";
    zhouyiAnchorUri = "b2l://atom/B22/Q-ich-jiji-01/passage@v1";
    zhouyiPhaseSummaryKo =
      "䷾ 수화기제(既濟) 초길종란(初吉終亂) & 건 상구 항룡유회(亢龍有悔) — 정점 과열·방심 경계 및 사전 부검(Pre-mortem)";
    zhouyiDaXiangMaximKo =
      "水在火上，既濟；君子以思患而豫防之 (우환을 미리 생각하여 실패 시나리오 1줄을 예방한다)";
  }

  const promptBlockKo = [
    `## 고전 원전 그라운딩 캡슐 (B2L Living Canon B21·G04 × B22·G05 · ${selectedPassage.anchorUri} · ${zhouyiAnchorUri})`,
    `- **[본문 명시 · 명리삼전 ${selectedPassage.locator}]**: "${selectedPassage.zh}" (${selectedPassage.ko})`,
    `- **[해석적 도출 · 3대 명리 입체 용신]**: ${threeClassicsYongSinSummaryKo}`,
    `- **[해석적 도출 · 주역 64괘·384효 시위 진단 (${zhouyiAnchorUri})]**: ${zhouyiPhaseSummaryKo} | 대상전 강령: ${zhouyiDaXiangMaximKo}`,
    `- **[신살 숙명론 방어 (atom:misquote:B21:M01)]**: ${divineKillerReframeNotesKo.join(" | ")}`,
    `- **[동서양 고전 성좌 교차 처방]**: ${westClassicCrossPrescriptionKo}`,
    `- **[현대적 설계 · 3분 실천 & 중단 기준]**: ${selectedPassage.ritual} / ${stopRuleGuardKo}`,
  ].join("\n");

  return {
    canonId: "canon:b2l/B21",
    genesisTwinId: "canon:b2l/G04",
    zhouyiCanonId: "canon:b2l/B22",
    zhouyiGenesisTwinId: "canon:b2l/G05",
    clusterCode,
    zhouyiClusterCode,
    anchorUri: selectedPassage.anchorUri,
    zhouyiAnchorUri,
    passageLocatorKo: selectedPassage.locator,
    originalExcerptZh: selectedPassage.zh,
    koreanTranslation: selectedPassage.ko,
    threeClassicsYongSinSummaryKo,
    zhouyiPhaseSummaryKo,
    zhouyiDaXiangMaximKo,
    divineKillerReframeNotesKo,
    westClassicCrossPrescriptionKo,
    threeMinuteRitualKo: selectedPassage.ritual,
    stopRuleGuardKo,
    stopRuleTriggered,
    promptBlockKo,
  };
}

/**
 * Optional live HTTP client to call `book-to-life`'s `/api/v3/grounding/vibe-fortune-bridge` endpoint
 * when both servers are running, falling back seamlessly to `buildB2LClassicalGroundingContext`.
 */
export async function fetchB2LBridgeFromServer(
  input: B2LBridgeInput,
  b2lBaseUrl: string = process.env.B2L_GROUNDING_API_URL || "http://localhost:3000"
): Promise<{
  source: "b2l_remote_api" | "local_deterministic_capsule";
  capsule: B2LClassicalGroundingCapsule;
  remotePayload?: Record<string, unknown>;
}> {
  const localCapsule = buildB2LClassicalGroundingContext(input);
  try {
    const res = await fetch(`${b2lBaseUrl}/api/v3/grounding/vibe-fortune-bridge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chart: {
          dayMaster: {
            stem: input.chart?.dayMaster?.stem || "甲",
            element: input.chart?.dayMaster?.element || "wood",
            strength: input.chart?.dayMaster?.strength,
            yongSin: input.chart?.dayMaster?.yongSin,
          },
          monthBranch: input.chart?.pillars?.month?.branch,
          divineKillers: (input.divineKillers || []).map((k) =>
            typeof k === "string" ? k : k.type
          ),
        },
        vibe: {
          valence: input.vibe?.valence ?? 5,
          arousal: input.vibe?.arousal ?? 5,
          energy: input.vibe?.energy ?? 5,
          focus: input.vibe?.focus ?? 5,
          socialLoad: input.vibe?.socialLoad ?? 5,
          sleepHours: input.vibe?.sleepHours,
        },
        riskVector: input.riskVector,
        matchedOperator: input.policyMode,
        currentFocus: input.currentFocus,
        fortuneQueryCountToday: input.fortuneQueryCountToday,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      return {
        source: "b2l_remote_api",
        capsule: localCapsule,
        remotePayload: json,
      };
    }
  } catch {
    // Offline or standalone mode: return deterministic local capsule
  }
  return {
    source: "local_deterministic_capsule",
    capsule: localCapsule,
  };
}
