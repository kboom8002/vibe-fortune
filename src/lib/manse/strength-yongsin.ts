const GENERATED_BY: Record<string, string> = {
  wood: "water",
  fire: "wood",
  earth: "fire",
  metal: "earth",
  water: "metal",
};

const WINTER_BRANCHES = new Set(["亥", "子", "丑"]);
const SUMMER_BRANCHES = new Set(["巳", "午", "未"]);
const SPRING_BRANCHES = new Set(["寅", "卯", "辰"]);
const AUTUMN_BRANCHES = new Set(["申", "酉", "戌"]);

export interface DayMasterStrengthResult {
  score: number;
  judgment: "strong" | "weak" | "balanced";
  yongSin: string; // 억부용신 오행 (wood, fire, earth, metal, water)
  /** 『궁통보감(窮通寶鑑)』 월령 한난조습 기준 조후용신(調候用神) */
  johuYongSin?: string;
  /** 『자평진전(子平真詮)』 용신을 생조·호위하는 상신(相神) 오행 */
  sangSin?: string;
  /** 계절 한난조습 진단 라벨 */
  climateSeasonLabel?: string;
  /** Book-to-Life (B2L) Living Canon B21 원전 인용 앵커 URI */
  classicalAnchorUri?: string;
}

export function calculateDayMasterStrengthAndYongSin(
  dmElement: string,
  fiveElements: { wood: number; fire: number; earth: number; metal: number; water: number },
  dayStem?: string,
  monthBranchElement?: string,
  chartBranches?: string[]
): DayMasterStrengthResult {
  const supportingElement = GENERATED_BY[dmElement];

  let sameScore = fiveElements[dmElement as keyof typeof fiveElements] || 0;
  let supportScore = fiveElements[supportingElement as keyof typeof fiveElements] || 0;

  // GAP-08: 월령 가중치 (Month Branch Weight)
  let monthWeightTotal = 0;
  if (monthBranchElement) {
    if (monthBranchElement === dmElement) {
      sameScore += 1.5; // 월령이 비겁 (득령)
      monthWeightTotal += 1.5;
    } else if (monthBranchElement === supportingElement) {
      supportScore += 1.5; // 월령이 인성 (득령)
      monthWeightTotal += 1.5;
    } else {
      monthWeightTotal += 1.5; // 실령 (다른 오행이 월령을 차지하여 분모만 증가)
    }
  }

  // GAP-08: 통근 강도 (Rooting Strength)
  // 일간의 오행과 일치하는 지지가 원국에 있는지 확인 (지장간 제외, 정기 기준)
  if (chartBranches && dmElement) {
    if (sameScore > 1.0) {
      sameScore += 0.5; // 통근 보너스
    }
  }

  const total =
    (Object.values(fiveElements).reduce((sum, val) => sum + val, 0) || 1.0) +
    monthWeightTotal;

  // Calculate relative strength score (0 to 1)
  const score = (sameScore + supportScore) / total;

  let judgment: "strong" | "weak" | "balanced" = "balanced";
  if (score > 0.45) {
    judgment = "strong";
  } else if (score < 0.35) {
    judgment = "weak";
  }

  // Find yongSin (억부용신)
  let yongSin = dmElement;

  if (judgment === "weak") {
    // If weak, we need supporting elements (비겁 or 인성). Pick the weaker of the two to balance.
    yongSin = sameScore < supportScore ? dmElement : supportingElement;
  } else if (judgment === "strong") {
    // If strong, we need restricting elements (재성, 관성, 식상).
    const elementsList = ["wood", "fire", "earth", "metal", "water"];
    const candidateElements = elementsList.filter(
      (el) => el !== dmElement && el !== supportingElement
    );

    // Pick the weakest among candidate elements to serve as 용신
    candidateElements.sort((a, b) => {
      const scoreA = fiveElements[a as keyof typeof fiveElements] || 0;
      const scoreB = fiveElements[b as keyof typeof fiveElements] || 0;
      return scoreA - scoreB;
    });
    yongSin = candidateElements[0];
  } else {
    // If balanced, pick the weakest overall element in the chart
    const elementsList = ["wood", "fire", "earth", "metal", "water"] as const;
    let minScore = Infinity;
    let weakest = dmElement;
    for (const el of elementsList) {
      const elScore = fiveElements[el];
      if (elScore < minScore) {
        minScore = elScore;
        weakest = el;
      }
    }
    yongSin = weakest;
  }

  // B2L Living Canon B21 (『적천수』·『궁통보감』·『자평진전』) 입체 용신 확장: 조후용신(調候用神) & 상신(相神)
  const monthBranch =
    chartBranches && chartBranches.length >= 2 ? chartBranches[1] : undefined;
  let johuYongSin = yongSin;
  let climateSeasonLabel = "춘추 평화기 — 억부·체용 균형 중심";
  let classicalAnchorUri = "b2l://atom/B21/Q-mgl-dts-01/passage@v1";

  if (monthBranch && WINTER_BRANCHES.has(monthBranch)) {
    johuYongSin = "fire";
    climateSeasonLabel = `동절(${monthBranch}월) 한습기 — 『궁통보감』 조후위급(調候為急·火 온기 최우선)`;
    classicalAnchorUri = "b2l://atom/B21/Q-mgl-qtbg-01/passage@v1";
  } else if (monthBranch && SUMMER_BRANCHES.has(monthBranch)) {
    johuYongSin = "water";
    climateSeasonLabel = `하절(${monthBranch}월) 조열기 — 『궁통보감』 조후위급(調候為急·水 냉각/휴식 최우선)`;
    classicalAnchorUri = "b2l://atom/B21/Q-mgl-qtbg-01/passage@v1";
  } else if (monthBranch && SPRING_BRANCHES.has(monthBranch)) {
    johuYongSin = dmElement === "wood" ? "fire" : "water";
    climateSeasonLabel = `춘절(${monthBranch}월) 생장기 — 조후·체용 균형`;
    classicalAnchorUri = "b2l://atom/B21/Q-mgl-dts-01/passage@v1";
  } else if (monthBranch && AUTUMN_BRANCHES.has(monthBranch)) {
    johuYongSin = dmElement === "metal" ? "water" : "fire";
    climateSeasonLabel = `추절(${monthBranch}월) 수렴기 — 상신·체용 균형`;
    classicalAnchorUri = "b2l://atom/B21/Q-mgl-zpjz-01/passage@v1";
  }

  const primaryTargetForSangSin =
    monthBranch &&
    (WINTER_BRANCHES.has(monthBranch) || SUMMER_BRANCHES.has(monthBranch))
      ? johuYongSin
      : yongSin;
  const sangSin = GENERATED_BY[primaryTargetForSangSin] || dmElement;

  return {
    score: Math.round(score * 100) / 100,
    judgment,
    yongSin,
    johuYongSin,
    sangSin,
    climateSeasonLabel,
    classicalAnchorUri,
  };
}
