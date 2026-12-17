/**
 * Operations Research & Feedback Loop Engine — SaaS Mini-ERP PWA v2.
 * 1. Unified Empirical Engagement Scoring across YouTube, Facebook, Instagram, and TikTok.
 * 2. Cairo Time (`Africa/Cairo`) Optimal Posting Slot Assignment with minimum spacing constraints
 *    ( avoids self-cannibalization and maximizes cumulative student reach!).
 * 3. Bottleneck & SPOF Diagnostic Analyzer across queue & pipeline stages.
 */

export const CAIRO_CANDIDATE_SLOTS = {
  standard: [
    { slot: '16:00', windowLabel: '16:00 – 17:30', basePrior: 92, rationaleAr: 'ذروة عودة طلاب بكالوريا من المدارس واستراحة العصر' },
    { slot: '17:00', windowLabel: '16:30 – 18:00', basePrior: 84, rationaleAr: 'نافذة ما قبل دروس المساء' },
    { slot: '19:30', windowLabel: '19:30 – 21:00', basePrior: 96, rationaleAr: 'الذروة المسائية الذهبية الأعلى تفاعلاً على الريلز والشورتس' },
    { slot: '21:00', windowLabel: '20:30 – 22:00', basePrior: 89, rationaleAr: 'استراحة المذاكرة المسائية' },
    { slot: '14:30', windowLabel: '14:00 – 16:30', basePrior: 94, fridayOnly: true, rationaleAr: 'ذروة ظهيرة الجمعة المثالية للامتحانات الأسبوعية والمراجعات' },
  ],
  ramadan: [
    { slot: '16:30', windowLabel: '16:00 – 17:30', basePrior: 78, rationaleAr: 'ساعة الهدوء قبل الإفطار (بوستات خفيفة / سؤال سريع)' },
    { slot: '22:30', windowLabel: '22:00 – 23:45', basePrior: 97, rationaleAr: 'ذروة ما بعد صلاة التراويح الأعلى مشاهدة في رمضان' },
    { slot: '00:30', windowLabel: '00:00 – 01:30', basePrior: 90, rationaleAr: 'سهرة المذاكرة الرمضانية لطلاب الثانوي' },
    { slot: '03:30', windowLabel: '03:15 – 04:15', basePrior: 88, rationaleAr: 'نافذة السحور وتحدي الفجر التفاعلي' },
  ],
};

/**
 * Computes a normalized 0..100 Operations Research Engagement Utility Score for a historical post.
 * Weights reflect algorithmic distribution drivers on Reels/Shorts/TikTok:
 * - Watch Completion / Retention (40%)
 * - Shares & Saves per 1k views (30%)
 * - Comments per 1k views (20% — directly boosted by pinned_comment + MCQ!)
 * - Likes / Reach Velocity (10%)
 */
export function computePostUtilityScore(metrics = {}) {
  const views = Math.max(1, Number(metrics.views || 0));
  const avgWatchPct = Math.min(100, Math.max(0, Number(metrics.avgWatchPct || 0)));
  const commentsPer1k = ((Number(metrics.comments || 0) / views) * 1000);
  const sharesSavesPer1k = (((Number(metrics.shares || 0) + Number(metrics.saves || 0)) / views) * 1000);
  const likesPer1k = ((Number(metrics.likes || 0) / views) * 1000);

  const retentionComponent = (avgWatchPct / 100) * 40;
  const viralityComponent = Math.min(1, sharesSavesPer1k / 25) * 30;
  const discussionComponent = Math.min(1, commentsPer1k / 18) * 20;
  const affinityComponent = Math.min(1, likesPer1k / 80) * 10;

  return Number((retentionComponent + viralityComponent + discussionComponent + affinityComponent).toFixed(1));
}

function slotToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
}

function circularMinuteDistance(m1, m2) {
  const diff = Math.abs(m1 - m2);
  return Math.min(diff, 1440 - diff);
}

/**
 * Operations Research Optimal Slot Recommender (Bayesian Empirical Update + Minimum Spacing Assignment).
 * Combines prior Cairo student demographic curve with observed historical post performance,
 * and selects `count` non-overlapping slots separated by at least `minSpacingMinutes` (default 150 min).
 */
export function recommendOptimalCairoSlots({
  historicalPosts = [],
  regime = 'standard', // 'standard' | 'ramadan'
  isFriday = false,
  count = 2,
  minSpacingMinutes = 150,
} = {}) {
  const catalog = (CAIRO_CANDIDATE_SLOTS[regime] || CAIRO_CANDIDATE_SLOTS.standard).filter(
    (s) => !s.fridayOnly || isFriday
  );

  // Empirical posterior update per candidate slot (nearest-hour bucket matching)
  const scoredSlots = catalog.map((cand) => {
    const candMin = slotToMinutes(cand.slot);
    const nearbyPosts = historicalPosts.filter((p) => {
      if (!p?.hourCairo) return false;
      return circularMinuteDistance(slotToMinutes(p.hourCairo), candMin) <= 75;
    });

    let empiricalAvg = null;
    if (nearbyPosts.length > 0) {
      const sum = nearbyPosts.reduce((acc, p) => acc + computePostUtilityScore(p), 0);
      empiricalAvg = sum / nearbyPosts.length;
    }

    // Shrinkage estimator: blend prior demographic weight with empirical evidence as sample size grows
    const n = nearbyPosts.length;
    const posteriorScore =
      empiricalAvg === null
        ? cand.basePrior
        : Number(((cand.basePrior * 2 + empiricalAvg * n) / (2 + n)).toFixed(1));

    return {
      ...cand,
      sampleSize: n,
      empiricalAvg: empiricalAvg !== null ? Number(empiricalAvg.toFixed(1)) : null,
      posteriorScore,
    };
  });

  scoredSlots.sort((a, b) => b.posteriorScore - a.posteriorScore);

  // Constrained greedy selection enforcing minSpacingMinutes to prevent audience fatigue / cannibalization
  const selected = [];
  for (const cand of scoredSlots) {
    if (selected.length >= count) break;
    const candMin = slotToMinutes(cand.slot);
    const tooClose = selected.some((sel) => circularMinuteDistance(slotToMinutes(sel.slot), candMin) < minSpacingMinutes);
    if (!tooClose) {
      selected.push(cand);
    }
  }

  return {
    regime,
    isFriday,
    minSpacingMinutes,
    recommendedSlots: selected,
    allEvaluatedSlots: scoredSlots,
  };
}

/**
 * Operations Research Pipeline Bottleneck Analyzer (Theory of Constraints).
 * Identifies stage WIP accumulation, missing pinned comments, single points of failure, and reach drops.
 */
export function analyzePipelineBottlenecks({ queueRows = [], tickets = [], historicalPosts = [] } = {}) {
  const bottlenecks = [];

  const missingCommentRows = queueRows.filter(
    (r) => String(r.approval_status || '').toUpperCase() === 'APPROVED' && !String(r.pinned_comment || '').trim()
  );
  if (missingCommentRows.length > 0) {
    bottlenecks.push({
      severity: 'HIGH',
      code: 'BN_MISSING_FIRST_COMMENT',
      titleAr: `رصد ${missingCommentRows.length} صفوف معتمدة بدون تعليق أول مثبت`,
      recommendationAr: 'بوابة الجودة v2.2.2 تحجب النشر التلقائي لأي صف بدون pinned_comment؛ استخدم مولد الكومنت التفاعلي.',
    });
  }

  const deskCounts = {};
  for (const t of tickets.filter((x) => x.status !== 'CLOSED')) {
    deskCounts[t.assignedDesk] = (deskCounts[t.assignedDesk] || 0) + 1;
  }
  for (const [desk, cnt] of Object.entries(deskCounts)) {
    if (cnt >= 4) {
      bottlenecks.push({
        severity: 'MEDIUM',
        code: 'BN_WIP_ACCUMULATION',
        titleAr: `تراكم ${cnt} تذاكر مفتوحة في مكتب (${desk})`,
        recommendationAr: 'فعّل التطبيع الخلفي لـ FFmpeg وتوليد الكابشن الآلي لتفريغ عنق الزجاجة وفق نظرية القيود (TOC).',
      });
    }
  }

  const lowCommentPosts = historicalPosts.filter((p) => Number(p.views || 0) > 200 && Number(p.comments || 0) === 0);
  if (lowCommentPosts.length > 0) {
    bottlenecks.push({
      severity: 'MEDIUM',
      code: 'BN_LOW_DISCUSSION_SIGNAL',
      titleAr: `${lowCommentPosts.length} منشورات سابقة بدون تعليقات تفاعلية تضعف إشارة الخوارزمية`,
      recommendationAr: 'انشر بوست MCQ تفاعلي (أ/ب/ج/د) بين كل ريلين لرفع معدل التعليقات لكل 1000 مشاهدة.',
    });
  }

  return {
    healthy: bottlenecks.every((b) => b.severity !== 'HIGH'),
    bottleneckCount: bottlenecks.length,
    bottlenecks,
  };
}
