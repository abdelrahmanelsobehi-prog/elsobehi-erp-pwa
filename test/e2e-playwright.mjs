import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createErpServer } from '../server/local-studio-server.mjs';

const requireFromSkill = createRequire('D:/elsobehi-hq/.agents/skills/playwright-skill/package.json');
const { chromium } = requireFromSkill('playwright');

const ARTIFACT_DIR = 'C:/Users/m/.gemini/antigravity/brain/abcb5083-16bc-49ee-9435-49e5a817b51f';

async function runE2E() {
  const srv = createErpServer();
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, locale: 'ar-EG' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // 1. Verify Super Admin auto-authenticated & 65 questions loaded with 0 duplicates
    await page.waitForFunction(() => document.getElementById('statBankCount')?.textContent?.includes('65'));
    const roleText = await page.textContent('#activeRoleLabel');
    assert.equal(roleText.trim(), 'SUPER_ADMIN');
    const dupesText = await page.textContent('#statBankDupes');
    assert.ok(dupesText.includes('0 تكرار'));

    // Add quick task to Unified Agent_Tasks Bus
    await page.fill('#newTaskId', 'TASK-E2E-01');
    await page.fill('#newTaskBlocker', 'لا يوجد - فحص آلي');
    await page.click('#btnAddAgentTask');
    await page.waitForSelector('text=TASK-E2E-01');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-dashboard.png'), fullPage: true });

    // 2. Test Universal Ingestion Studio (Direct Paste + Audio Studio + Video Camera Studio)
    await page.click('#btn-tab-raw-ingestion');
    await page.fill('#pasteTitleInput', 'سكريبت-الدرس-1-2');
    await page.fill('#pasteBodyInput', 'مقدمة ريل الخوارزميات.\nالبرمجة في أمان مع المهندس عبدالرحمن');
    await page.click('#btnIngestPastedText');
    await page.click('#btnUploadRecordedAudio');
    await page.click('#btnUploadRecordedVideo');
    await page.waitForFunction(() => document.getElementById('ingestSummaryBadge')?.textContent?.includes('3 ملفات'));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-ingestion-studio.png'), fullPage: true });

    // 3. Test Omnichannel MCQ Reach Booster (أ/ب/ج/د), Carousel, Story & Seasonal Campaigns
    await page.click('#btn-tab-omnichannel');
    await page.selectOption('#mcqQuestionSelect', '1-1-ar-063');
    const mcqCaption = await page.inputValue('#mcqGeneratedCaption');
    assert.ok(mcqCaption.includes('(أ)') && mcqCaption.includes('البرمجة في أمان مع المهندس عبدالرحمن'));
    await page.click('#btnQueueMcqPost');
    await page.click('#btnBuildCarousel');
    // Schedule a pure TEXT_POST via Universal Multi-Format Composer
    await page.selectOption('#compFormatSelect', 'TEXT_POST');
    await page.click('#btnScheduleMultiFormat');
    await page.selectOption('#seasonalTemplateSelect', 'ramadan');
    await page.click('#btnGenerateSeasonal');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-omnichannel-mcq.png'), fullPage: true });

    // 3.5 Test Phase 4 Content Intelligence & Viral Idea Generator + 1-Click Schedule
    await page.click('#btn-tab-content-intel');
    await page.fill('#intelCustomTrendInput', 'وكلاء الذكاء الاصطناعي وامتحان الجمعة');
    await page.click('#btnGenerateViralIdeas');
    await page.waitForSelector('[data-oneclick-idea="0"]');
    const ideasText = await page.textContent('#viralIdeasGrid');
    assert.ok(ideasText.includes('وكلاء الذكاء الاصطناعي وامتحان الجمعة'));
    assert.ok(ideasText.includes('Quality Gate: 100%'));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-content-intelligence.png'), fullPage: true });
    await page.click('[data-oneclick-idea="0"]');

    // Verify 1-click Viral Idea + Text Post landed in Publishing_Queue with 100% Gate
    await page.click('#btn-tab-dashboard');
    const queueText = await page.textContent('#publishingQueueBody');
    assert.ok(queueText.includes('JOB-VIRAL-'));
    assert.ok(queueText.includes('TEXT_POST'));

    // 4. Test Operations Research Timing Optimizer
    await page.click('#btn-tab-or-optimizer');
    await page.selectOption('#orRegimeSelect', 'ramadan');
    await page.click('#btnRunOrOptimizer');
    const recHtml = await page.textContent('#orRecommendedCards');
    assert.ok(recHtml.includes('22:30'));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-or-optimizer.png'), fullPage: true });

    // 4.5 Test Phase 5 Safe Group Distributor & 48h Anti-Ban Circuit Breaker
    await page.click('#btn-tab-safe-groups');
    await page.waitForSelector('#groupsRegistryTableBody tr');
    const adminCardsText = await page.textContent('#adminNativeScheduleBox');
    assert.ok(adminCardsText.includes('GRP-BAC-01'));
    const batchesText = await page.textContent('#assistedStagingBatchesBox');
    assert.ok(batchesText.includes('الدفعة #1'));
    assert.ok(batchesText.includes('الدفعة #2'));
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'erp-v2-safe-group-distributor.png'), fullPage: true });

    // Mark GRP-BAC-02 as UNCERTAIN -> verify skippedGroupsContainer activates
    await page.click('[data-mark-uncertain="GRP-BAC-02"]');
    const skippedText = await page.textContent('#skippedGroupsBox');
    assert.ok(skippedText.includes('E_UNCERTAIN_NO_RETRY'));

    // Trigger Automated Behavior Warning -> verify 48h Circuit Breaker lock activates
    await page.click('#btnReportAutoWarning');
    const cbBadgeText = await page.textContent('#circuitStatusBadge');
    assert.ok(cbBadgeText.includes('CIRCUIT_OPEN_48H'));
    await page.click('#btnResetCircuitBreaker');
    const cbResetText = await page.textContent('#circuitStatusBadge');
    assert.equal(cbResetText.trim(), 'HEALTHY_CLOSED');

    // 5. Test Quality Gate & Multi-Tenant SaaS Provisioning
    await page.click('#btn-tab-autopilot');
    const pluginsStat = await page.textContent('#statPluginsActive');
    assert.equal(pluginsStat.trim(), '8 / 8 ACTIVE');
    await page.click('#btnRunQualityGate');
    const gateRes = await page.textContent('#gateResult');
    assert.ok(gateRes.includes('100%'));

    await page.fill('#newTenantIdInput', 'tenant_alex_2027');
    await page.fill('#newTenantNameInput', 'أكاديمية الإسكندرية الرقمية');
    await page.fill('#newTenantEmailInput', 'admin@alexdigital.eg');
    await page.click('#btnCreateSaaSTenant');
    await page.selectOption('#tenantSwitcher', 'tenant_alex_2027');
    await page.click('#btn-tab-dashboard');
    const isolatedQueueText = await page.textContent('#publishingQueueBody');
    assert.ok(isolatedQueueText.includes('طابور النشر فارغ لهذا المستأجر'));

    assert.equal(pageErrors.length, 0, `Unexpected browser runtime errors: ${pageErrors.join('; ')}`);
    console.log('E2E_PLAYWRIGHT_PASS: All 8 SaaS ERP modules verified in headless Chromium with 0 runtime errors!');
  } finally {
    await browser.close();
    await new Promise((resolve) => srv.close(resolve));
  }
}

runE2E().catch((err) => {
  console.error('E2E_FAILED:', err);
  process.exitCode = 1;
});
