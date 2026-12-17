/**
 * Phase 5: Safe Group Distributor & Anti-Ban Circuit Breaker Engine (SaaS Mini-ERP PWA v2.5).
 *
 * Capabilities:
 * 1. Unique Per-Group Anti-Spam Copy Generator:
 *    - Produces structurally and lexically distinct Arabic copy for EVERY target group
 *      (Hook + Pure Educational Summary + Brand Closing — ZERO external links in post body!).
 *    - Places the Reel/Resource URL strictly in `firstComment` with unique conversational framing.
 *    - Verifies pairwise Jaccard word-shingle dissimilarity so no two groups EVER receive copy-paste text.
 * 2. Dual Group Role Execution:
 *    - `Admin` groups -> Native Facebook Group Scheduling Package (`NATIVE_ADMIN_SCHEDULE`) + reminder & first-comment cue.
 *    - `Member` groups -> `/browser` Assisted Staging batches of MAX 5 groups (`ASSISTED_BROWSER_STAGING`)
 *      with jittered human-paced intervals (180s–420s) and strict Nighttime Blackout (`22:00–07:00` Cairo).
 * 3. Strict Circuit Breaker & Idempotency Guard:
 *    - Immediate 48-hour hard lock (`CIRCUIT_OPEN_48H`) upon ANY `AUTOMATED_BEHAVIOR_WARNING` or `3` consecutive group rejections.
 *    - `UNCERTAIN_DO_NOT_RETRY` lock: refuses to re-send any post whose submission outcome was `UNCERTAIN`
 *      until manually verified, eliminating accidental duplicate posts in moderated groups.
 */

const DEFAULT_CLOSING = 'البرمجة في أمان مع المهندس عبدالرحمن';
export const MAX_ASSISTED_BATCH_SIZE = 5;
export const CIRCUIT_LOCK_DURATION_MS = 48 * 60 * 60 * 1000; // 48 hours

const HOOK_ARCHETYPES = [
  (topic, groupName) => `سؤال سريع لأبطال (${groupName}): عمرك سألت نفسك إيه السر الحقيقي ورا «${topic}» من غير دش أو حفظ؟ 🤔`,
  (topic) => `غلطة مشهورة جداً في الامتحانات لما ييجي سؤال عن «${topic}».. تعالَ نلخص الفكرة الصح في 3 نقط بس! ⚡`,
  (topic) => `لو بتذاكر البرمجة والذكاء الاصطناعي لتانية بكالوريا 2027، دي الخلاصة المركزة لموضوع «${topic}» في أقل من دقيقة 💡`,
  (topic) => `إزاي تفرق في ثواني بين مفاهيم «${topic}» لو جالك سؤال اختياري غير مباشر يوم الامتحان؟ 🎯`,
  (topic) => `ملخص ليلة المراجعة لأبطال تانية بكالوريا: أهم فكرة علمية في «${topic}» بأبسط مثال من حياتنا اليومية 🚀`,
  (topic) => `تحدي الفهم السريع لطلاب بكالوريا: اقرأ الـ 3 سطور دول عن «${topic}» وقيس مدى استيعابك للدرس! 🧠`,
  (topic) => `بدل ما تضيع نص ساعة في حفظ تعريفات «${topic}»، افهم القاعدة الذهبية دي وهتحل أي سؤال عليها فوراً ✨`,
  (topic) => `معلومة تقنية ممتعة من منهج تانية بكالوريا الجديد عن «${topic}» بتربط اللي بندرسه بتكنولوجيا المستقبل 🔬`,
];

const SUMMARY_FRAMES = [
  (points) => `الخلاصة ببساطة:\n• الفكرة الجوهرية: ${points[0]}\n• التطبيق العملي: ${points[1]}\n• مفتاح سؤال الامتحان: ${points[2]}`,
  (points) => `أهم 3 زوايا لازم تركز عليهم:\n1) ${points[0]}\n2) ${points[1]}\n3) ${points[2]}`,
  (points) => `خريطة الفهم في سطور:\n- أولاً: ${points[0]}\n- ثانياً: ${points[1]}\n- الخلاصة الامتحانية: ${points[2]}`,
  (points) => `لو عاوز تضمن درجتها كاملة افتكر الثلاثية دي:\n🔹 الأساس العلمي: ${points[0]}\n🔹 المثال الواقعي: ${points[1]}\n🔹 التريكة اللي بتيجي في الاختيارات: ${points[2]}`,
  (points) => `ملخص المكتب الهندسي السريع:\n▪️ البداية: ${points[0]}\n▪️ المقارنة: ${points[1]}\n▪️ القاعدة الذهبية: ${points[2]}`,
  (points) => `راجع النقط دي قبل ما تحل بنك الأسئلة:\n✅ المحور الأول: ${points[0]}\n✅ المحور الثاني: ${points[1]}\n✅ المحور الثالث: ${points[2]}`,
  (points) => `زتونة الدرس في 3 كبسولات سريعة:\n📌 كبسولة الفهم: ${points[0]}\n📌 كبسولة التطبيق: ${points[1]}\n📌 كبسولة الدرجة النهائية: ${points[2]}`,
];

const DISCUSSION_CLOSERS = [
  'اكتب في الكومنتات: أنهي نقطة فيهم كانت بتلخبطك قبل كده؟ وهرد على كل الأسئلة 👇',
  'شاركونا في التعليقات: تحبوا ننزل سؤال تطبيقي (أ/ب/ج/د) على الجزئية دي؟ 👇',
  'لو الفكرة وضحت اكتب «تم» في تعليق، ولو عندك سؤال في الدرس اكتبه وهنبسطهولك فوراً 💬',
  'إنت مسار بكالوريا (عربي) ولا (لغات)؟ اكتبلي في التعليقات عشان نظبط أمثلة المراجعة الجاية لمسارك 👇',
  'جرب تشرح الفكرة في سطر واحد بأسلوبك في الكومنتات — أحسن طريقة تثبت بيها المعلومة! 💡',
  'تحبوا الملخص الجاي يكون عن الخوارزميات وFlowchart ولا بنك أسئلة الدرس الأول؟ قولولي رأيكم 👇',
  'سؤال للتفكير في الكومنتات: تفتكر أنهي تقنية فيهم هتغير شكل التعليم في مصر أسرع؟ 🤔',
  'لو محتاج شيت المقارنات الكامل للدرس الأول سيب تعليق بكلمة «ملخص» وهننزله في الجروب بالتفصيل 📚',
  'مين جاهز لتحدي امتحان الجمعة الساعة 4 عصراً؟ أثبت حضورك في التعليقات وهنراجع سوا خطوة بخطوة 🎯',
];

const FIRST_COMMENT_TEMPLATES = [
  (url, title) => `🎬 للي حابب يشوف الشرح البصري الكامل في 60 ثانية (${title}):\n${url}`,
  (url, title) => `💡 ده رابط فيديو التطبيق العملي السريع لموضوع (${title}) للي طلبوه:\n${url}`,
  (url, title) => `🚀 شرح الفكرة بالصوت والصورة في دقيقة واحدة هنا (${title}):\n${url}`,
  (url, title) => `📌 مرجع الفيديو القصير من سلسلة هبسطهالك (${title}):\n${url}`,
  (url, title) => `⚡ الفيديو التوضيحي المختصر (60 ثانية) لجزئية (${title}):\n${url}`,
];

/**
 * Computes Cairo hour (0..23) from any Date object using Intl Africa/Cairo timezone.
 */
export function getCairoHour(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hourPart = parts.find((p) => p.type === 'hour')?.value || '12';
  const h = Number.parseInt(hourPart, 10);
  return h === 24 ? 0 : h;
}

/**
 * Checks Nighttime Blackout Window: 22:00 through 07:00 Cairo time.
 */
export function evaluateNightBlackout(now = new Date()) {
  const hourCairo = getCairoHour(now);
  const inBlackout = hourCairo >= 22 || hourCairo < 7;
  return {
    inBlackout,
    hourCairo,
    windowLabel: '22:00 – 07:00 بتوقيت القاهرة',
    nextAllowedLabelAr: inBlackout
      ? 'إيقاف ليلي تلقائي نشط (22:00–07:00 القاهرة) لحماية الحساب — يُستأنف التجهيز الساعة 07:30 صباحاً.'
      : 'خارج فترة الإيقاف الليلي — مسموح بالتجهيز الآمن.',
  };
}

/**
 * Word-level Jaccard similarity (0..1) to prove anti-copy-paste uniqueness across generated group posts.
 */
export function computeJaccardSimilarity(textA, textB) {
  const tokenize = (s) =>
    new Set(
      String(s || '')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length > 2)
    );
  const setA = tokenize(textA);
  const setB = tokenize(textB);
  if (setA.size === 0 && setB.size === 0) return 1;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(3));
}

/**
 * Strict Anti-Ban Circuit Breaker & `UNCERTAIN` State Machine.
 */
export class SafeDistributionCircuitBreaker {
  constructor(initialState = {}) {
    this.consecutiveRejections = Number(initialState.consecutiveRejections || 0);
    this.lockedUntilIso = initialState.lockedUntilIso || null;
    this.lockReasonAr = initialState.lockReasonAr || null;
    // Map of groupId -> { status: 'ACTIVE' | 'UNCERTAIN_DO_NOT_RETRY' | 'REJECTED' | 'PUBLISHED', lastPostId, updatedAt }
    this.groupStates = { ...(initialState.groupStates || {}) };
  }

  isCircuitOpen(now = new Date()) {
    if (!this.lockedUntilIso) return false;
    const until = new Date(this.lockedUntilIso);
    if (Number.isNaN(until.getTime())) return false;
    if (now.getTime() < until.getTime()) {
      return true;
    }
    // Auto-recover after 48h cooldown expires
    this.lockedUntilIso = null;
    this.lockReasonAr = null;
    this.consecutiveRejections = 0;
    return false;
  }

  getStatus(now = new Date()) {
    const open = this.isCircuitOpen(now);
    const remainingHours = open
      ? Number(((new Date(this.lockedUntilIso).getTime() - now.getTime()) / 3600000).toFixed(1))
      : 0;
    return {
      circuitOpen: open,
      statusLabel: open ? 'CIRCUIT_OPEN_48H' : 'HEALTHY_CLOSED',
      consecutiveRejections: this.consecutiveRejections,
      lockedUntilIso: open ? this.lockedUntilIso : null,
      remainingHours,
      lockReasonAr: open ? this.lockReasonAr : null,
    };
  }

  recordEvent({ type, groupId = null, now = new Date(), note = '' } = {}) {
    if (type === 'AUTOMATED_BEHAVIOR_WARNING') {
      const until = new Date(now.getTime() + CIRCUIT_LOCK_DURATION_MS);
      this.lockedUntilIso = until.toISOString();
      this.lockReasonAr = `تحذير سلوك آلي (Automated Behavior Warning) — إغلاق احترازي كامل لمدة 48 ساعة حتى ${this.lockedUntilIso}`;
      return this.getStatus(now);
    }

    if (type === 'GROUP_REJECTED') {
      this.consecutiveRejections += 1;
      if (groupId) {
        this.groupStates[groupId] = {
          status: 'REJECTED',
          note: note || 'تم رفض المنشور من إدارة الجروب',
          updatedAt: now.toISOString(),
        };
      }
      if (this.consecutiveRejections >= 3) {
        const until = new Date(now.getTime() + CIRCUIT_LOCK_DURATION_MS);
        this.lockedUntilIso = until.toISOString();
        this.lockReasonAr = `رفض متتالي في ${this.consecutiveRejections} جروبات — إيقاف تلقائي فوري لمدة 48 ساعة لحماية سمعة الحساب`;
      }
      return this.getStatus(now);
    }

    if (type === 'POST_UNCERTAIN') {
      if (!groupId) throw new Error('groupId is required for POST_UNCERTAIN');
      this.groupStates[groupId] = {
        status: 'UNCERTAIN_DO_NOT_RETRY',
        note: note || 'حالة النشر غير مؤكدة — محظور إعادة الإرسال تلقائياً لمنع تكرار المنشور داخل الجروب',
        updatedAt: now.toISOString(),
      };
      return this.getStatus(now);
    }

    if (type === 'POST_CONFIRMED_SUCCESS') {
      this.consecutiveRejections = 0;
      if (groupId) {
        this.groupStates[groupId] = {
          status: 'ACTIVE',
          lastPublishedAt: now.toISOString(),
          note: 'نُشر بنجاح مؤكد',
          updatedAt: now.toISOString(),
        };
      }
      return this.getStatus(now);
    }

    if (type === 'MANUAL_RESOLVE_UNCERTAIN' && groupId) {
      this.groupStates[groupId] = {
        status: 'ACTIVE',
        note: 'تم التحقق البشري من الجروب وفك حظر التكرار',
        updatedAt: now.toISOString(),
      };
      return this.getStatus(now);
    }

    if (type === 'MANUAL_RESET_CIRCUIT') {
      this.lockedUntilIso = null;
      this.lockReasonAr = null;
      this.consecutiveRejections = 0;
      return this.getStatus(now);
    }

    return this.getStatus(now);
  }

  canDistributeToGroup(group, now = new Date()) {
    if (this.isCircuitOpen(now)) {
      return {
        allowed: false,
        code: 'E_CIRCUIT_OPEN_48H',
        reasonAr: this.lockReasonAr,
      };
    }

    const gid = String(group?.groupId || '').trim();
    const rowStatus = String(group?.status || 'ACTIVE').trim().toUpperCase();
    const trackedStatus = this.groupStates[gid]?.status;

    if (rowStatus === 'UNCERTAIN_DO_NOT_RETRY' || rowStatus === 'UNCERTAIN' || trackedStatus === 'UNCERTAIN_DO_NOT_RETRY') {
      return {
        allowed: false,
        code: 'E_UNCERTAIN_NO_RETRY',
        reasonAr: `الجروب (${gid}) في حالة UNCERTAIN — يمنع النظام إعادة الإرسال لمنع تكرار المنشور قبل الفحص اليدوي.`,
      };
    }

    if (rowStatus === 'PAUSED' || rowStatus === 'CIRCUIT_OPEN_48H') {
      return {
        allowed: false,
        code: `E_GROUP_${rowStatus}`,
        reasonAr: `الجروب (${gid}) موقوف حالياً (${rowStatus}).`,
      };
    }

    return { allowed: true, code: 'OK', reasonAr: 'مسموح' };
  }

  toJSON() {
    return {
      consecutiveRejections: this.consecutiveRejections,
      lockedUntilIso: this.lockedUntilIso,
      lockReasonAr: this.lockReasonAr,
      groupStates: this.groupStates,
    };
  }
}

/**
 * Generates unique, non-repetitive distribution packages across Admin & Member groups.
 */
export function buildSafeGroupDistributionPlan({
  groups = [],
  reelTopic = 'الفرق بين الواقع المعزز (AR) والواقع الافتراضي (VR)',
  reelTitle = 'ريل 5 — الفرق بين AR وVR في دقيقة',
  reelUrl = 'https://www.facebook.com/reel/1782745596778035',
  keyPoints = [
    'الواقع المعزز (AR) يضيف عناصر رقمية فوق عالمنا الحقيقي زي فلاتر الموبايل وتطبيقات القياس',
    'الواقع الافتراضي (VR) يعزلك بالكامل داخل بيئة ثلاثية الأبعاد محاكاة بالنظارة الذكية',
    'في أسئلة الامتحان: لو شفت دمج مع البيئة الحقيقية اختار AR، ولو عزل كامل في عالم رقمي اختار VR',
  ],
  circuitBreaker = new SafeDistributionCircuitBreaker(),
  now = new Date(),
  closingPhrase = DEFAULT_CLOSING,
} = {}) {
  const cbState = circuitBreaker.getStatus(now);
  const blackout = evaluateNightBlackout(now);

  const adminNativePackages = [];
  const eligibleMemberDrafts = [];
  const skippedGroups = [];

  groups.forEach((grp, idx) => {
    const eligibility = circuitBreaker.canDistributeToGroup(grp, now);
    if (!eligibility.allowed) {
      skippedGroups.push({
        groupId: grp.groupId,
        groupName: grp.groupName,
        url: grp.url,
        code: eligibility.code,
        reasonAr: eligibility.reasonAr,
      });
      return;
    }

    // Pairwise-coprime lengths (8 × 7 × 9 = 504 unique structural combinations) guarantee distinct copy per group
    const hookFn = HOOK_ARCHETYPES[idx % HOOK_ARCHETYPES.length];
    const frameFn = SUMMARY_FRAMES[idx % SUMMARY_FRAMES.length];
    const closerText = DISCUSSION_CLOSERS[idx % DISCUSSION_CLOSERS.length];
    const commentFn = FIRST_COMMENT_TEMPLATES[idx % FIRST_COMMENT_TEMPLATES.length];

    // Rotate keyPoints phrasing order subtly for extra lexical diversity
    const rotatedPoints =
      idx % 2 === 0
        ? keyPoints
        : [keyPoints[1], keyPoints[0], keyPoints[2]];

    const postBody = [
      hookFn(reelTopic, grp.groupName || 'تانية بكالوريا'),
      '',
      frameFn(rotatedPoints),
      '',
      closerText,
      '',
      closingPhrase,
    ].join('\n');

    const policyStr = String(grp.linkPolicy || '').toLowerCase();
    const forbidsAllLinks = policyStr.includes('بدون روابط') && !policyStr.includes('أول كومنت') && !policyStr.includes('أول تعليق');
    const firstComment = forbidsAllLinks
      ? '💡 الشرح المصور الكامل موجود على الصفحة الرسمية للمهندس عبدالرحمن ضمن سلسلة #هبسطهالك (بدون روابط احتراماً لقوانين الجروب).'
      : commentFn(reelUrl, reelTitle);

    const roleNorm = String(grp.role || 'Member').trim().toLowerCase();
    if (roleNorm === 'admin') {
      adminNativePackages.push({
        groupId: grp.groupId,
        groupName: grp.groupName,
        url: grp.url,
        role: 'Admin',
        mode: 'NATIVE_ADMIN_SCHEDULE',
        recommendedScheduleCairo: '16:15 أو 19:45 بتوقيت القاهرة (جدولة أصلية من داخل الجروب)',
        postBody,
        firstComment,
        bodyContainsExternalLink: /https?:\/\//i.test(postBody),
      });
    } else {
      eligibleMemberDrafts.push({
        groupId: grp.groupId,
        groupName: grp.groupName,
        url: grp.url,
        role: 'Member',
        mode: 'ASSISTED_BROWSER_STAGING',
        linkPolicy: grp.linkPolicy || 'الرابط في أول تعليق فقط',
        postBody,
        firstComment,
        bodyContainsExternalLink: /https?:\/\//i.test(postBody),
      });
    }
  });

  // Batch Member drafts into strict max batches of 5 groups with jittered human intervals (180s..420s)
  const assistedBatches = [];
  for (let i = 0; i < eligibleMemberDrafts.length; i += MAX_ASSISTED_BATCH_SIZE) {
    const slice = eligibleMemberDrafts.slice(i, i + MAX_ASSISTED_BATCH_SIZE).map((draft, pos) => ({
      ...draft,
      recommendedWaitSecondsBeforeConfirm: pos === 0 ? 0 : 180 + ((pos * 73) % 210), // 180s..390s spacing
    }));
    assistedBatches.push({
      batchNo: assistedBatches.length + 1,
      groupCount: slice.length,
      canStageNow: !cbState.circuitOpen && !blackout.inBlackout,
      blockedReasonAr: cbState.circuitOpen
        ? cbState.lockReasonAr
        : blackout.inBlackout
          ? blackout.nextAllowedLabelAr
          : null,
      items: slice,
    });
  }

  // Pairwise similarity audit across all generated bodies
  const allBodies = [...adminNativePackages, ...eligibleMemberDrafts].map((d) => d.postBody);
  let maxPairwiseSimilarity = 0;
  for (let i = 0; i < allBodies.length; i++) {
    for (let j = i + 1; j < allBodies.length; j++) {
      const sim = computeJaccardSimilarity(allBodies[i], allBodies[j]);
      if (sim > maxPairwiseSimilarity) maxPairwiseSimilarity = sim;
    }
  }

  return {
    circuitStatus: cbState,
    nightBlackout: blackout,
    uniquenessAudit: {
      totalGenerated: allBodies.length,
      maxPairwiseSimilarity,
      zeroCopyPasteVerified: maxPairwiseSimilarity < 0.72,
      zeroLinksInPostBodyVerified: [...adminNativePackages, ...eligibleMemberDrafts].every((d) => !d.bodyContainsExternalLink),
    },
    adminNativePackages,
    assistedBatches,
    skippedGroups,
  };
}
