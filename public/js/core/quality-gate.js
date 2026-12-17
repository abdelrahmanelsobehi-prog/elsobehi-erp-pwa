/**
 * Isomorphic Commercial SaaS Quality Gate & Dual-Mode Approval State Machine.
 * Enforces Zero-Silent-Failures, tenant-aware brand guardrails, and Dual Execution Mode:
 * - HUMAN_CONFIRM: requires explicit Confirm gates across stages (RAW -> EDIT -> COPY -> FOUNDER_APPROVE)
 * - CONDITIONAL_AUTOPILOT: auto-promotes & arms ONLY when Quality Gate score === 100%
 */
const FORBIDDEN_LEGACY_BRAND_CODES = [99, 111, 100, 101, 50, 119, 111, 114, 107]; // legacy brand guard
const FORBIDDEN_LEGACY_BRAND = String.fromCharCode(...FORBIDDEN_LEGACY_BRAND_CODES);
const MISSPELLED_BARMAJA_REGEX = /(?:ال)?برم(?:\u0651|م+)ج/u;
const VALID_DRIVE_ID_REGEX = /^[A-Za-z0-9_-]{3,}$/;
const PLACEHOLDER_REGEX = /^(null|undefined|none|n\/a|na|todo|tbd|-)$/i;
const SUPPORTED_PLATFORMS = new Set(['youtube', 'facebook', 'instagram', 'tiktok']);
const SUPPORTED_CONTENT_TYPES = new Set([
  'REEL_SHORT',
  'STATIC_POST',
  'CAROUSEL_POST',
  'MCQ_POLL',
  'STORY_9_16',
  'SEASONAL_CAMPAIGN',
]);

export const PIPELINE_STAGES = [
  { id: 'STAGE_1_RAW', labelAr: '1. استلام الخام', desk: 'eng' },
  { id: 'STAGE_2_EDIT', labelAr: '2. المونتاج والتصميم', desk: 'misho' },
  { id: 'STAGE_3_COPY', labelAr: '3. الكابشن والهوك', desk: 'gemini' },
  { id: 'STAGE_4_READY', labelAr: '4. الاعتماد والنشر', desk: 'antigravity' },
];

export function isValidAssetId(val) {
  const s = String(val ?? '').trim();
  if (!s || PLACEHOLDER_REGEX.test(s)) return false;
  return VALID_DRIVE_ID_REGEX.test(s);
}

export function evaluateContentQualityGate(item, tenantBrandRules = {}) {
  const rules = {
    enforceSingleMeemBarmaja: tenantBrandRules.enforceSingleMeemBarmaja ?? true,
    requiredClosing: tenantBrandRules.requiredClosing ?? 'البرمجة في أمان مع المهندس عبدالرحمن',
    forbiddenClosingSuffix: tenantBrandRules.forbiddenClosingSuffix ?? 'الصبيحي',
    requirePinnedComment: tenantBrandRules.requirePinnedComment ?? true,
    requireThumbDriveId: tenantBrandRules.requireThumbDriveId ?? true,
  };

  const checks = [];
  const addCheck = (code, labelAr, passed, errorMsg = '') => {
    checks.push({ code, labelAr, passed: Boolean(passed), error: passed ? null : errorMsg });
  };

  const contentType = String(item?.contentType || 'REEL_SHORT').trim().toUpperCase();
  const platform = String(item?.platform || '').trim().toLowerCase();
  const title = String(item?.title || '').trim();
  const caption = String(item?.caption || item?.caption_description || '').trim();
  const pinnedComment = String(item?.pinnedComment || item?.pinned_comment || '').trim();
  const videoDriveId = String(item?.videoDriveId || item?.video_drive_id || '').trim();
  const thumbDriveId = String(item?.thumbDriveId || item?.thumb_drive_id || '').trim();
  const scheduledAt = String(item?.scheduledAtCairo || item?.scheduled_at_cairo || '').trim();

  addCheck(
    'CHK_CONTENT_TYPE',
    'نوع المحتوى صالح',
    SUPPORTED_CONTENT_TYPES.has(contentType),
    `نوع محتوى غير مدعوم: ${contentType}`
  );

  addCheck(
    'CHK_PLATFORM',
    'المنصة المستهدفة مدعومة',
    SUPPORTED_PLATFORMS.has(platform),
    `منصة غير صالحة: ${platform || '(فارغ)'}`
  );

  const needsVideo = contentType === 'REEL_SHORT' || Boolean(item?.requiresVideo);
  if (needsVideo) {
    addCheck(
      'CHK_VIDEO_ASSET',
      'معرف الفيديو على Drive صالح ومتاح',
      isValidAssetId(videoDriveId) && item?.videoReachable !== false,
      `video_drive_id مفقود أو غير قابل للوصول: "${videoDriveId || '(فارغ)'}"`
    );
  }

  if (rules.requireThumbDriveId && contentType !== 'MCQ_POLL') {
    addCheck(
      'CHK_THUMB_ASSET',
      'معرف الغلاف/الثمبنيل على Drive صالح',
      isValidAssetId(thumbDriveId) && item?.thumbReachable !== false,
      `thumb_drive_id مفقود أو غير صالح: "${thumbDriveId || '(فارغ)'}"`
    );
  }

  addCheck(
    'CHK_TITLE',
    'العنوان معبأ وضمن الحدود',
    Boolean(title) && (platform !== 'youtube' || title.length < 100),
    !title ? 'العنوان مفقود' : `عنوان يوتيوب يتجاوز 99 حرفاً (${title.length})`
  );

  addCheck('CHK_CAPTION', 'نص المحتوى / الكابشن معبأ', Boolean(caption), 'الكابشن مفقود أو فارغ');

  if (rules.requirePinnedComment && contentType !== 'STORY_9_16') {
    addCheck(
      'CHK_PINNED_COMMENT',
      'التعليق الأول المثبت (pinned_comment) غير فارغ',
      Boolean(pinnedComment),
      'pinned_comment مفقود أو فارغ (حظر صارم لمنع النشر بدون تعليق أول)'
    );
  }

  const validDate = Boolean(scheduledAt) && /(?:Z|[+-]\d{2}:\d{2})$/i.test(scheduledAt) && !Number.isNaN(new Date(scheduledAt).getTime());
  addCheck(
    'CHK_SCHEDULE_TZ',
    'توقيت الجدولة صالح بتوقيت القاهرة (+02:00)',
    validDate,
    `scheduled_at_cairo غير صالح أو يفتقد فرق التوقيت: "${scheduledAt || '(فارغ)'}"`
  );

  if (rules.requiredClosing) {
    addCheck(
      'CHK_BRAND_CLOSING',
      'الجملة الختامية المعتمدة موجودة بدقة',
      caption.includes(rules.requiredClosing),
      `الكابشن يفتقد الجملة الختامية المعتمدة: «${rules.requiredClosing}»`
    );
  }

  const combinedText = [title, caption, pinnedComment, String(item?.tagsCsv || '')].join('\n');

  if (rules.requiredClosing && rules.forbiddenClosingSuffix) {
    const forbiddenClosing = `${rules.requiredClosing} ${rules.forbiddenClosingSuffix}`;
    addCheck(
      'CHK_NO_FORBIDDEN_SUFFIX',
      'عدم إضافة الاسم الأخير في الجملة الختامية',
      !combinedText.includes(forbiddenClosing),
      `تم رصد الجملة الختامية الخاطئة مع «${rules.forbiddenClosingSuffix}»`
    );
  }

  addCheck(
    'CHK_NO_LEGACY_BRAND',
    'خلو النص من العلامات القديمة المحظورة',
    !combinedText.toLowerCase().includes(FORBIDDEN_LEGACY_BRAND),
    'تم رصد اسم علامة قديمة محظورة'
  );

  if (rules.enforceSingleMeemBarmaja) {
    addCheck(
      'CHK_SINGLE_MEEM_BARMAJA',
      'كتابة «البرمجة» بميم واحدة دائماً',
      !MISSPELLED_BARMAJA_REGEX.test(combinedText),
      'مخالفة إملائية: يجب كتابة «البرمجة» بميم واحدة بدون تشديد أو تكرار الميم'
    );
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const totalCount = checks.length;
  const score = totalCount === 0 ? 100 : Math.round((passedCount / totalCount) * 100);
  const errors = checks.filter((c) => !c.passed).map((c) => c.error);
  const errorCodes = checks.filter((c) => !c.passed).map((c) => c.code);

  return {
    ok: errors.length === 0,
    score,
    passedCount,
    totalCount,
    checks,
    errors,
    errorCodes,
  };
}

/**
 * Dual-Mode Workflow Decision Engine:
 * - HUMAN_CONFIRM: requires explicit human confirmation per stage; blocks final publish until humanApproved === true AND gate.ok === true
 * - CONDITIONAL_AUTOPILOT: auto-approves & arms immediately if and only if gate.score === 100 && gate.ok === true; otherwise routes to BLOCKED_QUALITY_GATE alert!
 */
export function evaluateExecutionDecision({
  item,
  executionMode = 'HUMAN_CONFIRM',
  humanConfirmedStages = [],
  founderFinalApproved = false,
  tenantBrandRules = {},
} = {}) {
  const gate = evaluateContentQualityGate(item, tenantBrandRules);

  if (!gate.ok || gate.score < 100) {
    return {
      canPublish: false,
      nextStatus: 'BLOCKED_QUALITY_GATE',
      mode: executionMode,
      qualityScore: gate.score,
      errors: gate.errors,
      errorCodes: gate.errorCodes,
      reasonAr: `محجوب آلياً ببوابة الجودة (${gate.score}%): ${gate.errors[0]}`,
    };
  }

  if (executionMode === 'CONDITIONAL_AUTOPILOT') {
    return {
      canPublish: true,
      nextStatus: 'ARMED_AUTOPILOT',
      mode: executionMode,
      qualityScore: 100,
      errors: [],
      errorCodes: [],
      reasonAr: 'Auto-Pilot مشروط: اجتاز بوابة الجودة بنسبة 100% ومسلّح للنشر التلقائي.',
    };
  }

  // HUMAN_CONFIRM mode
  const requiredStages = PIPELINE_STAGES.map((s) => s.id);
  const missingStages = requiredStages.filter((s) => !humanConfirmedStages.includes(s));

  if (missingStages.length > 0 || !founderFinalApproved) {
    return {
      canPublish: false,
      nextStatus: 'AWAITING_HUMAN_CONFIRM',
      mode: executionMode,
      qualityScore: 100,
      missingStages,
      errors: [],
      errorCodes: [],
      reasonAr: missingStages.length > 0
        ? `بانتظار زر التأكيد البشري (Confirm) للمرحلة: ${missingStages[0]}`
        : 'بانتظار اعتماد المهندس النهائي (Confirm Publish)',
    };
  }

  return {
    canPublish: true,
    nextStatus: 'APPROVED_QUEUED',
    mode: executionMode,
    qualityScore: 100,
    errors: [],
    errorCodes: [],
    reasonAr: 'معتمد بشرياً واجتاز بوابة الجودة بنسبة 100% — جاهز في طابور النشر.',
  };
}
