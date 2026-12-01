import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.MANUAL_BASE_URL || "https://vibe-fortune-phi.vercel.app";
const REPO_ASSETS_DIR = path.resolve(process.cwd(), "docs", "assets", "manual");
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || "C:\\Users\\User\\.gemini\\antigravity\\brain\\73b35fd1-58f1-4cf2-912b-c8c7258051c6";

fs.mkdirSync(REPO_ASSETS_DIR, { recursive: true });
if (fs.existsSync( path.dirname(ARTIFACT_DIR) )) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

async function saveShot(page, filename, options = {}) {
  const repoPath = path.join(REPO_ASSETS_DIR, filename);
  await page.screenshot({ path: repoPath, ...options });
  console.log(`[Captured] ${repoPath}`);
  try {
    const artifactPath = path.join(ARTIFACT_DIR, filename);
    fs.copyFileSync(repoPath, artifactPath);
  } catch (err) {
    console.warn(`[Copy skipped] ${err.message}`);
  }
}

async function main() {
  console.log(`Starting Playwright screenshot capture against ${BASE_URL}...`);
  const browser = await chromium.launch({ headless: true });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    deviceScaleFactor: 1.5,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  });

  // Set guest auth cookie so /app/* routes don't redirect to /auth/sign-in
  const urlObj = new URL(BASE_URL);
  await context.addCookies([
    {
      name: "sb-guest-auth-token",
      value: "demo-manual-capture",
      domain: urlObj.hostname,
      path: "/",
    },
  ]);

  const page = await context.newPage();

  // 1. Landing Page (Hero + Example Daily Board Preview)
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await saveShot(page, "01_landing_hero_and_preview.png", { fullPage: false });

  // Seed localStorage with sample profile & chart for subsequent screens
  await page.evaluate(() => {
    const sampleProfile = {
      id: "sample-profile-id",
      userId: "local-user",
      name: "김지훈 (창업자)",
      birthDate: "1990-05-01",
      birthTime: "14:30",
      birthDateTime: "1990-05-01T14:30:00+09:00",
      timezone: "Asia/Seoul",
      gender: "male",
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem("user-birth-profile", JSON.stringify(sampleProfile));
    localStorage.setItem(
      "personal-context",
      JSON.stringify({
        occupation: "AI 스타트업 대표 / 프로덕트 리드",
        interests: ["비즈니스 전략", "제품 아키텍처", "러닝"],
        currentFocus: "신규 B2B 엔터프라이즈 계약 협상 및 팀 번아웃 예방",
      })
    );
  });

  // 2. Onboarding Hub (/app/onboarding)
  await page.goto(`${BASE_URL}/app/onboarding`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await saveShot(page, "02_onboarding_hub.png", { fullPage: false });

  // 3. Birth Profile Page with Live 4-Pillar Preview (/app/onboarding/birth)
  await page.goto(`${BASE_URL}/app/onboarding/birth`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await saveShot(page, "03_birth_live_4pillar_preview.png", { fullPage: false });

  // 4. Birth Profile Page with Provided Chart Accordion Expanded
  const accordionBtn = page.locator("button", { hasText: "이미 알고 있는 사주 명식" });
  if ((await accordionBtn.count()) > 0) {
    await accordionBtn.first().click();
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => window.scrollBy(0, 320));
  await page.waitForTimeout(300);
  await saveShot(page, "04_chart_consistency_notice.png", { fullPage: false });

  // 5. Daily Vibe Check-in Top (1-Tap Presets + Sliders)
  await page.goto(`${BASE_URL}/app/daily`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const flowPreset = page.locator("button", { hasText: "몰입·최상" });
  if ((await flowPreset.count()) > 0) {
    await flowPreset.first().click();
    await page.waitForTimeout(300);
  }
  await saveShot(page, "05_daily_vibe_presets.png", { fullPage: false });

  // 6. Daily Vibe Check-in Bottom (Focus Domains + 1-Click Context Chips)
  const chipBtn = page.locator("button", { hasText: "중요한 계약·협상 미팅" });
  if ((await chipBtn.count()) > 0) {
    await chipBtn.first().click();
    await page.waitForTimeout(200);
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  await saveShot(page, "06_daily_focus_and_context_chips.png", { fullPage: false });

  // Submit Daily Check-in or navigate to Result Page
  await page.evaluate(() => {
    const vibeCheckIn = {
      valence: 8,
      arousal: 6,
      energy: 8,
      focus: 9,
      socialLoad: 4,
      sleepHours: 7.5,
      oneLineEvent: "중요한 계약·협상 미팅 앞두고 있음",
      currentFocus: ["business_finance", "risk_legal_safety"],
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem("last-vibe-checkin", JSON.stringify(vibeCheckIn));
    localStorage.setItem(
      "last-forecast-request",
      JSON.stringify({
        id: "demo-manual-1",
        type: "daily",
        vibeCheckIn,
        sleepHours: 7.5,
        currentFocus: ["business_finance", "risk_legal_safety"],
        createdAt: new Date().toISOString(),
      })
    );
  });

  // 7. Daily Result Board — Above-the-Fold Hero Card + Tab 1 (Action Board)
  await page.goto(`${BASE_URL}/app/result/demo-manual-1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  // Check the first action checkbox to show 50% progress
  const firstCheckbox = page.locator('input[type="checkbox"]').first();
  if ((await firstCheckbox.count()) > 0) {
    await firstCheckbox.check();
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await saveShot(page, "07_result_hero_and_tab1_action.png", { fullPage: false });

  // 8. Daily Result Board — Tab 2 (6 Domains & Vibe Prescription)
  const tab2Btn = page.locator("button", { hasText: "6대 영역 & 바이브 처방" });
  if ((await tab2Btn.count()) > 0) {
    await tab2Btn.first().click();
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => window.scrollTo(0, 220));
  await page.waitForTimeout(400);
  await saveShot(page, "08_result_tab2_domains_and_vibe.png", { fullPage: false });

  // 9. Daily Result Board — Tab 3 (Saju Prior, TCO Trace & RLHF)
  const tab3Btn = page.locator("button", { hasText: "사주 원국 & 추론 근거" });
  if ((await tab3Btn.count()) > 0) {
    await tab3Btn.first().click();
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => window.scrollTo(0, 220));
  await page.waitForTimeout(400);
  await saveShot(page, "09_result_tab3_prior_and_rlhf.png", { fullPage: false });

  // 10. Fortune Coach Chat Panel Opened
  await page.evaluate(() => window.scrollTo(0, 0));
  const chatToggleBtn = page.locator('button[aria-label*="코치"], button:has-text("운세 코치"), button.fixed.bottom-6.right-6');
  if ((await chatToggleBtn.count()) > 0) {
    await chatToggleBtn.first().click();
    await page.waitForTimeout(500);
  }
  await saveShot(page, "10_fortune_coach_chat.png", { fullPage: false });

  // 11. Run-Receipt Page (10-Second Auto-Prefill & Chips)
  await page.goto(`${BASE_URL}/app/run-receipt/demo-manual-1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await saveShot(page, "11_run_receipt_10sec_chips.png", { fullPage: false });

  // 12. 8-Axis Risk Dashboard (/app/risk)
  await page.goto(`${BASE_URL}/app/risk`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await saveShot(page, "12_risk_dashboard_8axis.png", { fullPage: false });

  // 13. Weekly Strategy & Rhythm Review (/app/weekly)
  await page.goto(`${BASE_URL}/app/weekly`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await saveShot(page, "13_weekly_and_monthly_strategy.png", { fullPage: false });

  // 14. Mobile Viewport: App Home & 6-Icon Bottom Dock (/app)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE_URL}/app`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await saveShot(page, "14_app_home_and_mobile_dock.png", { fullPage: false });

  await browser.close();
  console.log("All 14 manual screenshots captured successfully!");
}

main().catch((err) => {
  console.error("Screenshot capture failed:", err);
  process.exit(1);
});
