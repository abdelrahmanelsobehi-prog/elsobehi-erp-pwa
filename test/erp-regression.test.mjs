import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PluginRegistry } from '../public/js/core/plugin-registry.js';
import { MemoryKVStore, MultiTenantAuthManager, SUPER_ADMIN_EMAIL } from '../public/js/core/tenant-auth.js';
import { evaluateContentQualityGate, evaluateExecutionDecision } from '../public/js/core/quality-gate.js';
import {
  ResumableChunkUploadManager,
  buildFfmpegNormalizationPlan,
  classifyIngestedFile,
  evaluateMediaDimensions,
  extractDocumentPreview,
  inspectMp4FaststartBytes,
} from '../public/js/modules/ingestion-engine.js';
import {
  auditQuestionBank,
  buildCarouselPostPackage,
  buildImagePostPackage,
  buildScheduledStoryPackage,
  buildTextPostPackage,
  buildTikTokDirectPostRequest,
  formatJobAsPublishingQueueTsvRow,
  generateMcqReachBoosterPost,
  generateSeasonalCampaignSchedule,
} from '../public/js/modules/omnichannel-engine.js';
import {
  analyzeChannelIntelligence,
  generateViralContentIdeas,
} from '../public/js/modules/content-intelligence.js';
import {
  analyzePipelineBottlenecks,
  computePostUtilityScore,
  recommendOptimalCairoSlots,
} from '../public/js/modules/or-optimizer.js';
import {
  MAX_ASSISTED_BATCH_SIZE,
  SafeDistributionCircuitBreaker,
  buildSafeGroupDistributionPlan,
  evaluateNightBlackout,
} from '../public/js/modules/safe-group-distributor.js';
import { createErpServer } from '../server/local-studio-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTION_BANK_PATH = path.resolve(__dirname, '..', 'public', 'data', 'lesson-1-1-question-bank-ar.json');
const CLOSING = 'البرمجة في أمان مع المهندس عبدالرحمن';

test('1. Modular Plugin Registry isolates crashing plugins so existing modules never break', async () => {
  const reg = new PluginRegistry();
  reg.register({
    id: 'core.healthy',
    name: 'Healthy Module',
    version: '2.2.2',
    handlers: { ping: () => 'PONG_OK' },
  });
  reg.register({
    id: 'ext.faulty',
    name: 'Faulty External Module',
    version: '0.1.0',
    init: () => {
      throw new Error('Simulated init crash');
    },
    handlers: {
      boom: () => {
        throw new Error('Runtime crash');
      },
    },
  });

  const report = await reg.activateAll();
  assert.equal(report.find((r) => r.id === 'core.healthy').status, 'ACTIVE');
  assert.equal(report.find((r) => r.id === 'ext.faulty').status, 'ISOLATED_FAULT');

  const okCall = await reg.invoke('core.healthy', 'ping');
  assert.equal(okCall.ok, true);
  assert.equal(okCall.data, 'PONG_OK');

  const faultCall = await reg.invoke('ext.faulty', 'boom');
  assert.equal(faultCall.ok, false);
  assert.equal(faultCall.isolated, true);
});

test('2. Multi-Tenant Isolation & Strict Auth Gate enforce Super Admin and block cross-tenant data leakage', () => {
  const auth = new MultiTenantAuthManager({ storage: new MemoryKVStore() });

  // Unauthorized intruder is strictly blocked
  const denied = auth.authenticate({ email: 'intruder@unknown.com' });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'E_AUTH_DENIED');

  // Super Admin login succeeds and sees default tenants
  const adminRes = auth.authenticate({ email: SUPER_ADMIN_EMAIL });
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.session.role, 'SUPER_ADMIN');

  auth.writeTenantCollection('queue', [{ jobId: 'BAC-JOB-1' }]);
  assert.equal(auth.readTenantCollection('queue').length, 1);

  // Create external SaaS client tenant and verify 100% isolated storage
  const clientTenant = auth.createTenant({
    tenantId: 'client_cairo_stem',
    nameAr: 'أكاديمية القاهرة للعلوم',
    ownerEmail: 'ceo@cairostem.edu.eg',
  });
  assert.equal(clientTenant.tenantId, 'client_cairo_stem');

  // Log in as external client admin: can access own tenant, CANNOT switch to proj_bac_2027!
  const clientLogin = auth.authenticate({ email: 'ceo@cairostem.edu.eg' });
  assert.equal(clientLogin.ok, true);
  assert.equal(clientLogin.session.role, 'TENANT_ADMIN');
  assert.equal(auth.readTenantCollection('queue', []).length, 0);
  assert.throws(() => auth.switchTenant('proj_bac_2027'), /E_TENANT_ISOLATION_VIOLATION/);
});

test('3. Hardened Quality Gate & Dual Mode (Human Confirm vs Conditional Auto-Pilot 100%)', () => {
  const doubleMeem = ['البرم', 'مجة'].join('');
  const validItem = {
    contentType: 'REEL_SHORT',
    platform: 'instagram',
    title: 'ريل 5 — الفرق بين AR وVR',
    videoDriveId: '1J6krZ6F9U3D6VjRThDmeYTvCeDXAhmhS',
    thumbDriveId: '1ac5dFMn_1AOiuwOVl5f-NOMnZ9pgUGp9',
    pinnedComment: 'جرّبت نضارة VR قبل كده؟ 👇',
    caption: `شرح مبسط لتانية بكالوريا.\n\n${CLOSING}`,
    scheduledAtCairo: '2026-12-17T16:00:00+02:00',
  };

  const passGate = evaluateContentQualityGate(validItem);
  assert.equal(passGate.ok, true);
  assert.equal(passGate.score, 100);

  // Blocks empty pinnedComment, missing thumbDriveId, and double-meem spelling
  assert.equal(evaluateContentQualityGate({ ...validItem, pinnedComment: '  ' }).ok, false);
  assert.equal(evaluateContentQualityGate({ ...validItem, thumbDriveId: '' }).ok, false);
  assert.equal(evaluateContentQualityGate({ ...validItem, title: `درس ${doubleMeem}` }).ok, false);

  // Human Confirm Mode blocks until all 4 stages + founderFinalApproved
  const humanPending = evaluateExecutionDecision({
    item: validItem,
    executionMode: 'HUMAN_CONFIRM',
    humanConfirmedStages: ['STAGE_1_RAW', 'STAGE_2_EDIT'],
    founderFinalApproved: false,
  });
  assert.equal(humanPending.canPublish, false);
  assert.equal(humanPending.nextStatus, 'AWAITING_HUMAN_CONFIRM');

  const humanApproved = evaluateExecutionDecision({
    item: validItem,
    executionMode: 'HUMAN_CONFIRM',
    humanConfirmedStages: ['STAGE_1_RAW', 'STAGE_2_EDIT', 'STAGE_3_COPY', 'STAGE_4_READY'],
    founderFinalApproved: true,
  });
  assert.equal(humanApproved.canPublish, true);
  assert.equal(humanApproved.nextStatus, 'APPROVED_QUEUED');

  // Conditional Auto-Pilot publishes when Gate == 100%, blocks automatically if Gate < 100%
  const autoPass = evaluateExecutionDecision({
    item: validItem,
    executionMode: 'CONDITIONAL_AUTOPILOT',
  });
  assert.equal(autoPass.canPublish, true);
  assert.equal(autoPass.nextStatus, 'ARMED_AUTOPILOT');

  const autoBlocked = evaluateExecutionDecision({
    item: { ...validItem, pinnedComment: '' },
    executionMode: 'CONDITIONAL_AUTOPILOT',
  });
  assert.equal(autoBlocked.canPublish, false);
  assert.equal(autoBlocked.nextStatus, 'BLOCKED_QUALITY_GATE');
});

test('4. Universal Ingestion Engine supports ALL audio/video/image/doc formats, DOCX/PDF extraction, MP4 faststart, and Chunked Upload + Ticket', async () => {
  const formats = [
    ['voice.mp3', 'audio'], ['outro.m4a', 'audio'], ['raw.wav', 'audio'], ['note.ogg', 'audio'], ['clip.aac', 'audio'],
    ['reel.mp4', 'video'], ['cam.mov', 'video'], ['studio.webm', 'video'], ['capture.mkv', 'video'],
    ['cover.jpg', 'image'], ['slide.png', 'image'], ['card.webp', 'image'],
    ['script.txt', 'document'], ['notes.md', 'document'], ['lesson.docx', 'document'], ['handout.pdf', 'document'], ['bank.json', 'document'],
  ];

  for (const [name, expectedCat] of formats) {
    const res = classifyIngestedFile({ name, size: 2048 });
    assert.equal(res.supported, true, `Expected ${name} to be supported`);
    assert.equal(res.category, expectedCat);
  }

  // Binary MP4 faststart check
  const makeBox = (fourcc) => {
    const b = new Uint8Array(16);
    b[3] = 16;
    for (let i = 0; i < 4; i++) b[4 + i] = fourcc.charCodeAt(i);
    return b;
  };
  const concat = (...arrs) => {
    const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
    let o = 0;
    for (const a of arrs) { out.set(a, o); o += a.length; }
    return out;
  };
  assert.equal(inspectMp4FaststartBytes(concat(makeBox('ftyp'), makeBox('moov'), makeBox('mdat'))).faststartOk, true);
  assert.equal(inspectMp4FaststartBytes(concat(makeBox('ftyp'), makeBox('mdat'), makeBox('moov'))).needsFaststart, true);

  // Dimension & safe-zone check + non-destructive FFmpeg plan
  const dim = evaluateMediaDimensions({ width: 1080, height: 1920, targetProfile: 'VERTICAL_9_16', durationSec: 58 });
  assert.equal(dim.ok, true);
  const plan = buildFfmpegNormalizationPlan({ fileName: 'raw.mov', category: 'video', extension: 'mov' });
  assert.equal(plan.preservesOriginal, true);
  assert.equal(plan.outputFileName, 'raw.norm.mp4');

  // Pure-JS DOCX (stored ZIP entry word/document.xml) & PDF text/page extractor
  const xmlBytes = new TextEncoder().encode('<w:document><w:body><w:p><w:r><w:t>البرمجة في أمان</w:t></w:r></w:p></w:body></w:document>');
  const entryName = new TextEncoder().encode('word/document.xml');
  const zipHeader = new Uint8Array(30 + entryName.length + xmlBytes.length);
  zipHeader.set([0x50, 0x4b, 0x03, 0x04], 0);
  zipHeader[8] = 0; // method = 0 (stored)
  zipHeader[18] = xmlBytes.length & 0xff;
  zipHeader[19] = (xmlBytes.length >> 8) & 0xff;
  zipHeader[26] = entryName.length;
  zipHeader.set(entryName, 30);
  zipHeader.set(xmlBytes, 30 + entryName.length);
  const docxPreview = await extractDocumentPreview({ name: 'script.docx', bytes: zipHeader });
  assert.equal(docxPreview.format, 'docx');
  assert.ok(docxPreview.extractedText.includes('البرمجة في أمان'));

  const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n(Lesson 1-2) Tj');
  const pdfPreview = await extractDocumentPreview({ name: 'notes.pdf', bytes: pdfBytes });
  assert.equal(pdfPreview.pageCount, 2);

  // Resumable Chunked Upload pause -> resume -> ticket creation
  const mgr = new ResumableChunkUploadManager({ chunkSizeBytes: 100 });
  const payload = new Uint8Array(350); // 4 chunks
  const sess = mgr.createSession({ tenantId: 'proj_bac_2027', lessonCode: '1-2', fileName: 'voiceover.m4a', mimeType: 'audio/mp4', bytes: payload });
  assert.equal(sess.totalChunks, 4);

  mgr.pauseSession(sess.sessionId);
  assert.equal(sess.status, 'PAUSED');

  await mgr.runOrResume(sess.sessionId);
  assert.equal(sess.status, 'COMPLETED');
  assert.equal(sess.uploadedChunks, 4);
  assert.ok(sess.ticket.ticketId.startsWith('TCK-1-2-'));
  assert.equal(sess.ticket.assignedDesk, 'misho');
});

test('5. Omnichannel Engine audits real 65-question bank (0 duplicates), generates MCQ أ/ب/ج/د, Carousel, Stories, Seasonal Campaigns & TikTok API v2', async () => {
  const bankRaw = await fs.readFile(QUESTION_BANK_PATH, 'utf8');
  const bank = JSON.parse(bankRaw);
  const audit = auditQuestionBank(bank);
  assert.equal(audit.totalQuestions, 65);
  assert.equal(audit.duplicates.length, 0);
  assert.equal(audit.ok, true);

  const q63 = bank.questions.find((q) => q.id === '1-1-ar-063');
  const mcqPost = generateMcqReachBoosterPost(q63, { revealAnswerInComment: true });
  assert.ok(mcqPost.caption.includes('(أ)'));
  assert.ok(mcqPost.caption.includes('(ب)'));
  assert.ok(mcqPost.caption.includes('(ج)'));
  assert.ok(mcqPost.caption.includes('(د)'));
  assert.ok(mcqPost.caption.includes(CLOSING));
  assert.equal(
    evaluateContentQualityGate({
      ...mcqPost,
      scheduledAtCairo: '2026-12-18T14:30:00+02:00',
    }).ok,
    true
  );

  const carousel = buildCarouselPostPackage({
    title: 'ملخص تطور الحاسب',
    slides: [{ headline: 'الصمامات المفرغة' }, { headline: 'الحاسوب الشخصي' }, { headline: 'السحابة والذكاء الاصطناعي' }],
  });
  assert.equal(carousel.slideCount, 3);
  assert.equal(evaluateContentQualityGate(carousel).ok, true);

  const story = buildScheduledStoryPackage({ headline: 'امتحان الجمعة الساعة 4 عصراً' });
  assert.equal(evaluateContentQualityGate(story).ok, true);

  for (const tplId of ['ramadan', 'eid_adha', 'exam_marathon', 'term2_launch']) {
    const campaign = generateSeasonalCampaignSchedule({ templateId: tplId, startDateIso: '2027-02-18' });
    assert.ok(campaign.totalJobs >= 1);
    for (const job of campaign.jobs) {
      const gate = evaluateContentQualityGate(job);
      assert.equal(gate.ok, true, `Seasonal job ${job.jobId} failed quality gate: ${gate.errors.join('; ')}`);
    }
  }

  const tiktokReq = buildTikTokDirectPostRequest({
    job: { caption: `ريل تيك توك\n${CLOSING}`, pinnedComment: 'كومنت أول' },
    videoSizeBytes: 25 * 1024 * 1024, // 25 MB -> 2 chunks of 10 MB per TikTok API v2 floor spec
  });
  assert.equal(tiktokReq.payload.source_info.source, 'FILE_UPLOAD');
  assert.equal(tiktokReq.payload.source_info.total_chunk_count, 2);
});

test('6. Operations Research Timing Optimizer & Local Studio Server health endpoint work end-to-end', async () => {
  const std = recommendOptimalCairoSlots({
    historicalPosts: [
      { hourCairo: '19:30', views: 5000, avgWatchPct: 80, comments: 120, shares: 180, saves: 90, likes: 500 },
    ],
    regime: 'standard',
    isFriday: false,
    count: 2,
    minSpacingMinutes: 150,
  });
  assert.equal(std.recommendedSlots.length, 2);
  assert.equal(std.recommendedSlots[0].slot, '19:30');
  assert.equal(std.recommendedSlots[1].slot, '16:00');

  const ramadan = recommendOptimalCairoSlots({ regime: 'ramadan', count: 2, minSpacingMinutes: 150 });
  assert.equal(ramadan.recommendedSlots[0].slot, '22:30');

  const utility = computePostUtilityScore({ views: 4000, avgWatchPct: 75, comments: 80, shares: 100, saves: 40, likes: 320 });
  assert.ok(utility > 70 && utility <= 100);

  const bn = analyzePipelineBottlenecks({
    queueRows: [{ approval_status: 'APPROVED', pinned_comment: '' }],
    tickets: [],
    historicalPosts: [],
  });
  assert.equal(bn.healthy, false);
  assert.equal(bn.bottlenecks[0].code, 'BN_MISSING_FIRST_COMMENT');

  // Verify local Studio HTTP server & FFmpeg availability
  const srv = createErpServer();
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.ffmpegAvailable, true);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('7. Phase 4 Multi-Format Packages (Text, Image, Carousel, MCQ) & Content Intelligence Viral Idea Generator pass 100% Quality Gate', async () => {
  const bankRaw = await fs.readFile(QUESTION_BANK_PATH, 'utf8');
  const bank = JSON.parse(bankRaw);

  // 7a: Text Post & Image Post builders + 20-column TSV serializer
  const txtPkg = buildTextPostPackage({
    title: 'سؤال نقاشي لأبطال بكالوريا',
    body: 'إيه أكتر جزئية في الدرس الأول محتاجة مثال إضافي؟',
    platform: 'facebook',
  });
  assert.equal(evaluateContentQualityGate(txtPkg).ok, true);
  assert.equal(evaluateContentQualityGate({ ...txtPkg, platform: 'instagram' }).ok, false);

  const imgPkg = buildImagePostPackage({
    title: 'إنفوجرافيك الفرق بين AR وVR',
    body: 'مقارنة بصرية حاسمة في جدول واحد.',
    thumbDriveId: 'drv_info_ar_vr',
    platform: 'instagram',
  });
  assert.equal(evaluateContentQualityGate(imgPkg).ok, true);

  const tsv = formatJobAsPublishingQueueTsvRow({ jobId: 'JOB-TXT-01', ...txtPkg });
  assert.equal(tsv.split('\t').length, 20);
  assert.ok(tsv.includes('TEXT_POST'));

  // 7b: Content Intelligence & Viral Idea Generator fuses channel top performer + trends across all 5 formats
  const sampleHistory = [
    { label: 'ريل 2 — قانون مور', hourCairo: '19:30', views: 5420, avgWatchPct: 79, comments: 118, shares: 170, saves: 92, likes: 510 },
    { label: 'ريل 1 — خمس مراحل', hourCairo: '16:00', views: 3850, avgWatchPct: 71, comments: 64, shares: 95, saves: 40, likes: 310 },
  ];

  const intel = analyzeChannelIntelligence(sampleHistory);
  assert.equal(intel.topPerformer.label, 'ريل 2 — قانون مور');
  assert.equal(intel.winningHourCairo, '19:30');

  const batch = generateViralContentIdeas({
    historicalPosts: sampleHistory,
    customTrendKeyword: 'وكلاء الذكاء الاصطناعي وامتحان الجمعة',
    targetFormat: 'ALL',
    questionBank: bank,
    targetDateIso: '2026-12-18',
  });

  assert.equal(batch.ideas.length, 5);
  const formatsGenerated = new Set(batch.ideas.map((i) => i.formatType));
  assert.deepEqual(formatsGenerated, new Set(['SHORT_9_16', 'CAROUSEL_POST', 'TEXT_POST', 'IMAGE_POST', 'MCQ_POST']));

  for (const idea of batch.ideas) {
    assert.ok(idea.hookAr.length > 10);
    assert.ok(idea.predictedViralScore >= 80 && idea.predictedViralScore <= 99);
    const gate = evaluateContentQualityGate({
      contentType: idea.formatType,
      platform: idea.platform,
      title: idea.title,
      caption: idea.caption,
      pinnedComment: idea.pinnedComment,
      videoDriveId: idea.videoDriveId,
      thumbDriveId: idea.thumbDriveId,
      scheduledAtCairo: idea.scheduledAtCairo,
    });
    assert.equal(gate.ok, true, `Generated viral idea ${idea.formatType} failed Quality Gate: ${gate.errors.join('; ')}`);
    assert.equal(gate.score, 100);
  }
});

test('8. Phase 5 Safe Group Distributor enforces unique per-group copy, link-in-comment-only, batches of 5, night blackout (22:00-07:00), UNCERTAIN lock, and 48h Circuit Breaker', () => {
  const sampleGroups = [
    { groupId: 'G-ADM-1', groupName: 'جروب هبسطهالك الرسمي', url: 'https://www.facebook.com/groups/g1', role: 'Admin', linkPolicy: 'جدولة أصلية', status: 'ACTIVE' },
    { groupId: 'G-MEM-1', groupName: 'جروب بكالوريا القاهرة', url: 'https://www.facebook.com/groups/g2', role: 'Member', linkPolicy: 'الرابط في أول كومنت', status: 'ACTIVE' },
    { groupId: 'G-MEM-2', groupName: 'جروب بكالوريا الجيزة', url: 'https://www.facebook.com/groups/g3', role: 'Member', linkPolicy: 'بدون روابط دعائية', status: 'ACTIVE' },
    { groupId: 'G-MEM-3', groupName: 'جروب بكالوريا الإسكندرية', url: 'https://www.facebook.com/groups/g4', role: 'Member', linkPolicy: 'الرابط في أول تعليق', status: 'ACTIVE' },
    { groupId: 'G-MEM-4', groupName: 'جروب بكالوريا الدلتا', url: 'https://www.facebook.com/groups/g5', role: 'Member', linkPolicy: 'الرابط في أول كومنت', status: 'ACTIVE' },
    { groupId: 'G-MEM-5', groupName: 'جروب بكالوريا الصعيد', url: 'https://www.facebook.com/groups/g6', role: 'Member', linkPolicy: 'الرابط في أول كومنت', status: 'ACTIVE' },
    { groupId: 'G-MEM-6', groupName: 'جروب مسار الهندسة والحاسب', url: 'https://www.facebook.com/groups/g7', role: 'Member', linkPolicy: 'الرابط في أول كومنت', status: 'ACTIVE' },
  ];

  // 8a: Daytime Cairo (16:30+02:00) allows staging, separates Admin vs Member, batches Member into max 5 + 1, and produces unique zero-link bodies
  const daytimeCairo = new Date('2026-12-17T16:30:00+02:00');
  const cb = new SafeDistributionCircuitBreaker();
  const plan = buildSafeGroupDistributionPlan({
    groups: sampleGroups,
    reelUrl: 'https://www.facebook.com/reel/1782745596778035',
    circuitBreaker: cb,
    now: daytimeCairo,
  });

  assert.equal(plan.nightBlackout.inBlackout, false);
  assert.equal(plan.adminNativePackages.length, 1);
  assert.equal(plan.adminNativePackages[0].mode, 'NATIVE_ADMIN_SCHEDULE');
  assert.equal(plan.assistedBatches.length, 2);
  assert.equal(plan.assistedBatches[0].groupCount, MAX_ASSISTED_BATCH_SIZE); // 5
  assert.equal(plan.assistedBatches[1].groupCount, 1);
  assert.equal(plan.assistedBatches[0].canStageNow, true);

  assert.equal(plan.uniquenessAudit.totalGenerated, 7);
  assert.equal(plan.uniquenessAudit.zeroCopyPasteVerified, true);
  assert.equal(plan.uniquenessAudit.zeroLinksInPostBodyVerified, true);

  // Verify zero exact duplicates, brand spelling & closing in every post body, and link isolated to firstComment (unless group forbids all links)
  const allDrafts = [...plan.adminNativePackages, ...plan.assistedBatches.flatMap((b) => b.items)];
  const uniqueBodies = new Set(allDrafts.map((d) => d.postBody));
  assert.equal(uniqueBodies.size, 7);
  for (const d of allDrafts) {
    assert.equal(/https?:\/\//i.test(d.postBody), false, 'Post body must NEVER contain URLs');
    assert.ok(d.postBody.endsWith(CLOSING));
    if (d.groupId === 'G-MEM-2') {
      assert.equal(/https?:\/\//i.test(d.firstComment), false, 'No-links group must omit URL even in comment');
    } else {
      assert.ok(d.firstComment.includes('https://www.facebook.com/reel/1782745596778035'));
    }
  }

  // 8b: Nighttime Blackout (23:15 Cairo & 03:30 Cairo) strictly blocks Assisted Staging
  const nightLate = new Date('2026-12-17T23:15:00+02:00');
  const nightEarly = new Date('2026-12-18T03:30:00+02:00');
  assert.equal(evaluateNightBlackout(nightLate).inBlackout, true);
  assert.equal(evaluateNightBlackout(nightEarly).inBlackout, true);
  const nightPlan = buildSafeGroupDistributionPlan({ groups: sampleGroups, circuitBreaker: cb, now: nightLate });
  assert.equal(nightPlan.assistedBatches[0].canStageNow, false);

  // 8c: UNCERTAIN state permanently skips retries until manual verification
  cb.recordEvent({ type: 'POST_UNCERTAIN', groupId: 'G-MEM-1', now: daytimeCairo });
  assert.equal(cb.canDistributeToGroup(sampleGroups[1], daytimeCairo).allowed, false);
  assert.equal(cb.canDistributeToGroup(sampleGroups[1], daytimeCairo).code, 'E_UNCERTAIN_NO_RETRY');
  const planWithUncertain = buildSafeGroupDistributionPlan({ groups: sampleGroups, circuitBreaker: cb, now: daytimeCairo });
  assert.equal(planWithUncertain.skippedGroups.length, 1);
  assert.equal(planWithUncertain.skippedGroups[0].groupId, 'G-MEM-1');

  cb.recordEvent({ type: 'MANUAL_RESOLVE_UNCERTAIN', groupId: 'G-MEM-1', now: daytimeCairo });
  assert.equal(cb.canDistributeToGroup(sampleGroups[1], daytimeCairo).allowed, true);

  // 8d: 3 consecutive group rejections open 48h Circuit Breaker; auto-recovers after 48h+1m
  cb.recordEvent({ type: 'GROUP_REJECTED', groupId: 'G-MEM-1', now: daytimeCairo });
  cb.recordEvent({ type: 'GROUP_REJECTED', groupId: 'G-MEM-2', now: daytimeCairo });
  assert.equal(cb.isCircuitOpen(daytimeCairo), false);
  cb.recordEvent({ type: 'GROUP_REJECTED', groupId: 'G-MEM-3', now: daytimeCairo });
  assert.equal(cb.isCircuitOpen(daytimeCairo), true);
  assert.equal(cb.getStatus(daytimeCairo).remainingHours, 48);

  const lockedPlan = buildSafeGroupDistributionPlan({ groups: sampleGroups, circuitBreaker: cb, now: daytimeCairo });
  assert.equal(lockedPlan.skippedGroups.length, 7);
  assert.equal(lockedPlan.skippedGroups[0].code, 'E_CIRCUIT_OPEN_48H');

  const after49Hours = new Date(daytimeCairo.getTime() + 49 * 3600 * 1000);
  assert.equal(cb.isCircuitOpen(after49Hours), false);

  // 8e: Single Automated Behavior Warning immediately triggers 48h Circuit Breaker lock
  cb.recordEvent({ type: 'AUTOMATED_BEHAVIOR_WARNING', now: after49Hours });
  assert.equal(cb.isCircuitOpen(after49Hours), true);
  assert.equal(cb.getStatus(after49Hours).statusLabel, 'CIRCUIT_OPEN_48H');
});


