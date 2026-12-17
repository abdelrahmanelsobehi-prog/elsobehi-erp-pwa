/**
 * Content Intelligence & Viral Idea Generator Module — Phase 4 (SaaS Mini-ERP PWA v2.4).
 * Reads historical Page/Channel performance (top engagement & retention drivers)
 * and fuses them with live AI/Tech/Baccalaureate 2027 trends to generate 1-click schedulable
 * multi-format content packages (Reels, Text Posts, Image Posts, Carousels, and MCQ Posts).
 */
import { computePostUtilityScore, recommendOptimalCairoSlots } from './or-optimizer.js';
import { generateMcqReachBoosterPost } from './omnichannel-engine.js';

const DEFAULT_CLOSING = 'البرمجة في أمان مع المهندس عبدالرحمن';

export const TREND_CATALOG = [
  {
    id: 'trend_ai_agents_2027',
    labelAr: '🤖 ثورة وكلاء الذكاء الاصطناعي (AI Agents) ومستقبل طلاب البرمجة',
    keywordAr: 'وكلاء الذكاء الاصطناعي AI Agents',
    angleAr: 'ربط تطور الحاسوب والسحابة في المنهج بثورة الـ AI Agents الحالية لطمأنة الطلاب وتحفيزهم',
    trendBoost: 14,
  },
  {
    id: 'trend_exam_friday_traps',
    labelAr: '📝 العد التنازلي لامتحان الجمعة 16:00 — أخطر 3 تريكات في الدرس الأول',
    keywordAr: 'تريكات امتحان الدرس الأول',
    angleAr: 'استثمار حالة التأهب قبل امتحان الجمعة لرفع الحفظ (Saves) والتعليقات التفاعلية',
    trendBoost: 16,
  },
  {
    id: 'trend_quantum_tunneling',
    labelAr: '⚛️ رقائق 2 نانومتر والنفق الكمومي و20 Qubit = مليون حالة تراكب',
    keywordAr: 'الحوسبة الكمومية والنفق الكمومي',
    angleAr: 'تبسيط أعقد جزئية فيزياء/برمجة في الدرس الأول بأسلوب بصري خاطف',
    trendBoost: 15,
  },
  {
    id: 'trend_flowchart_to_python',
    labelAr: '🐍 تمهيد الدرس 1-2: إزاي تحول تفكيرك لخوارزمية وFlowchart قبل كود Python؟',
    keywordAr: 'الخوارزميات وFlowchart وPython',
    angleAr: 'بناء تشويق للدرس 1-2 وجذب الطلاب الجدد الباحثين عن تأسيس البرمجة من الصفر',
    trendBoost: 13,
  },
  {
    id: 'trend_ar_vr_daily',
    labelAr: '🥽 نظارات الواقع المختلط (AR vs VR) من فلاتر الموبايل للطب والهندسة',
    keywordAr: 'الواقع المعزز والافتراضي AR/VR',
    angleAr: 'أمثلة حياتية يلمسها الطالب المصري يومياً تكسر رهبة المصطلحات الإنجليزية',
    trendBoost: 12,
  },
];

/**
 * Analyzes historical channel/page posts to extract winning patterns, formats, and engagement benchmarks.
 */
export function analyzeChannelIntelligence(historicalPosts = []) {
  if (!Array.isArray(historicalPosts) || historicalPosts.length === 0) {
    return {
      totalAnalyzed: 0,
      avgUtilityScore: 82,
      avgRetentionPct: 72,
      topPerformer: {
        label: 'نموذج أساسي (قانون مور والهاردوير)',
        hourCairo: '19:30',
        utilityScore: 88,
        topicPillar: 'سر تقني مبسط + سؤال تفاعلي',
      },
      winningHourCairo: '19:30',
      winningFormulaAr: 'هوك سؤال صادم في أول 3 ثوانٍ + مقارنة مبسطة بدون حفظ + سؤال رأي في أول تعليق مثبت',
      formatBreakdown: { SHORT_9_16: 88, CAROUSEL_POST: 85, MCQ_POST: 86, TEXT_POST: 80, IMAGE_POST: 82 },
    };
  }

  const enriched = historicalPosts.map((p) => {
    const utilityScore = computePostUtilityScore(p);
    const views = Math.max(1, Number(p.views || 1));
    const commentsPer1k = Number(((Number(p.comments || 0) / views) * 1000).toFixed(1));
    const sharesSavesPer1k = Number((((Number(p.shares || 0) + Number(p.saves || 0)) / views) * 1000).toFixed(1));
    return {
      ...p,
      formatType: p.formatType || 'SHORT_9_16',
      topicPillar: p.topicPillar || p.label || 'تبسيط مفاهيم البرمجة',
      utilityScore,
      commentsPer1k,
      sharesSavesPer1k,
    };
  });

  enriched.sort((a, b) => b.utilityScore - a.utilityScore);
  const top = enriched[0];
  const avgUtilityScore = Number((enriched.reduce((s, x) => s + x.utilityScore, 0) / enriched.length).toFixed(1));
  const avgRetentionPct = Math.round(
    enriched.reduce((s, x) => s + Number(x.avgWatchPct || 70), 0) / enriched.length
  );

  const formatScores = {};
  const formatCounts = {};
  for (const e of enriched) {
    formatScores[e.formatType] = (formatScores[e.formatType] || 0) + e.utilityScore;
    formatCounts[e.formatType] = (formatCounts[e.formatType] || 0) + 1;
  }
  const formatBreakdown = {};
  for (const k of Object.keys(formatScores)) {
    formatBreakdown[k] = Number((formatScores[k] / formatCounts[k]).toFixed(1));
  }

  return {
    totalAnalyzed: enriched.length,
    avgUtilityScore,
    avgRetentionPct,
    topPerformer: top,
    rankedPosts: enriched,
    winningHourCairo: top.hourCairo || '19:30',
    winningFormulaAr: `أعلى تفاعل تحقق في (${top.label || top.topicPillar}) بمعدل احتفاظ ${top.avgWatchPct || 75}% و${top.sharesSavesPer1k} مشاركة/حفظ لكل ألف مشاهدة عند الساعة ${top.hourCairo || '19:30'}`,
    formatBreakdown,
  };
}

/**
 * Generates ready-to-publish Viral Content Ideas across all omnichannel formats
 * combining Page/Channel top-performing patterns + live trends + Optimal Cairo Slots.
 */
export function generateViralContentIdeas({
  historicalPosts = [],
  trendId = 'trend_ai_agents_2027',
  customTrendKeyword = '',
  targetFormat = 'ALL', // 'ALL' | 'SHORT_9_16' | 'TEXT_POST' | 'IMAGE_POST' | 'CAROUSEL_POST' | 'MCQ_POST'
  questionBank = null,
  regime = 'standard',
  isFriday = false,
  targetDateIso = '2026-12-18',
  closingPhrase = DEFAULT_CLOSING,
} = {}) {
  const intel = analyzeChannelIntelligence(historicalPosts);
  const baseTrend = TREND_CATALOG.find((t) => t.id === trendId) || TREND_CATALOG[0];
  const cleanCustom = String(customTrendKeyword || '').trim();

  const keyword = cleanCustom || baseTrend.keywordAr;
  const angle = cleanCustom
    ? `دمج ترند «${cleanCustom}» مع أسلوب التبسيط الأعلى احتفاظاً في القناة (${intel.avgRetentionPct}%)`
    : baseTrend.angleAr;

  const slotRec = recommendOptimalCairoSlots({
    historicalPosts,
    regime,
    isFriday,
    count: 3,
    minSpacingMinutes: 120,
  });
  const slots = slotRec.recommendedSlots.length > 0
    ? slotRec.recommendedSlots.map((s) => s.slot)
    : ['19:30', '16:00', '21:00'];

  const pickSlotIso = (idx) => `${targetDateIso}T${slots[idx % slots.length]}:00+02:00`;
  const baseViral = Math.min(99, Math.round(intel.avgUtilityScore * 0.85 + (baseTrend.trendBoost || 14)));

  const templates = [
    {
      formatType: 'SHORT_9_16',
      formatLabelAr: '🎬 ريل / شورتس فيرال (9:16)',
      platform: 'instagram',
      predictedViralScore: Math.min(99, baseViral + 3),
      hookAr: `«90% من الطلاب فاهمين (${keyword}) غلط.. تعالَ أفهمهالك في 45 ثانية من غير حفظ!»`,
      title: `سر (${keyword}) في 45 ثانية | هبسطهالك — تانية بكالوريا`,
      caption: [
        `ليه الكل بيتكلم دلوقتي عن (${keyword}) وإيه علاقته المباشرة بمنهج البرمجة والذكاء الاصطناعي لتانية بكالوريا 2027؟ 🚀`,
        '',
        `في أقل من دقيقة لخصتلك الفكرة العلمية من الصفر وبمثال عملي عمرك ما هتنساه في الامتحان!`,
        `شوف الفيديو للآخر وجاوب سؤال التحدي في أول تعليق مثبت 👇`,
        '',
        closingPhrase,
        '#هبسطهالك #البرمجة_والذكاء_الاصطناعي #تانية_بكالوريا #ذكاء_اصطناعي',
      ].join('\n'),
      pinnedComment: `سؤال السرعة ⚡: بعد ما شفت الفيديو، تقدر تلخص (${keyword}) في 4 كلمات بس؟ صاحب أدق إجابة هثبّت تعليقه! 👇`,
      videoDriveId: 'drv_viral_reel_vid_01',
      thumbDriveId: 'drv_viral_reel_cover_9x16',
      scheduledAtCairo: pickSlotIso(0),
      dataInsightAr: `مبني على تفوق (${intel.topPerformer.label}) في الاحتفاظ (${intel.avgRetentionPct}%) + زخم ترند (${keyword}).`,
    },
    {
      formatType: 'CAROUSEL_POST',
      formatLabelAr: '🎠 كاروسيل حفظ ومشاركة (4 شرائح)',
      platform: 'instagram',
      predictedViralScore: Math.min(98, baseViral + 2),
      hookAr: `«احفظ البوست ده قبل اللجنة: خريطة (${keyword}) في 4 شرائح بس!»`,
      title: `خريطة (${keyword}) المصورة — 4 شرائح مركزة`,
      caption: [
        `📌 خريطة الإنقاذ السريعة: كل اللي محتاج تعرفه عن (${keyword}) في 4 شرائح مصممة للمراجعة الذكية:`,
        '',
        `• شريحة 1: الفكرة الأساسية من غير تعقيد`,
        `• شريحة 2: المقارنة اللي بتيجي في أسئلة الاختيار`,
        `• شريحة 3: أشهر فخ بيقع فيه الطلاب في الامتحان`,
        `• شريحة 4: الخلاصة الذهبية في سطر واحد`,
        '',
        `احفظ البوست (Save) دلوقتي وابعته لزميلك في تانية بكالوريا! 💡`,
        '',
        closingPhrase,
        '#هبسطهالك #البرمجة #تانية_بكالوريا #ملخصات_بكالوريا',
      ].join('\n'),
      pinnedComment: `أي شريحة في الـ 4 فرقت معاك أكتر؟ (1 ولا 2 ولا 3 ولا 4)؟ واكتب لو عاوز خريطة الدرس الجاي بنفس الشكل 👇`,
      videoDriveId: '',
      thumbDriveId: 'drv_car_s1,drv_car_s2,drv_car_s3,drv_car_s4',
      scheduledAtCairo: pickSlotIso(1),
      dataInsightAr: `الكاروسيل يضاعف معدل الـ Saves الذي كان المحرك الرئيسي لانتشار (${intel.topPerformer.label}).`,
    },
    {
      formatType: 'TEXT_POST',
      formatLabelAr: '✍️ بوست نصي نقاشي عالي التعليقات (Facebook)',
      platform: 'facebook',
      predictedViralScore: Math.min(96, baseViral),
      hookAr: `«سؤال صريح لأبطال تانية بكالوريا وأولياء الأمور بخصوص (${keyword})...»`,
      title: `نقاش مفتوح: (${keyword}) وطريقة مذاكرة البرمجة الصحيحة`,
      caption: [
        `سؤال صريح لكل بطل في تانية بكالوريا 2027 💬`,
        `لما بتيجي تذاكر جزئية زي (${keyword})، إيه أكتر حاجة كانت بتعطلك؟`,
        '',
        `1️⃣ المصطلحات الإنجليزية والتعريفات؟`,
        `2️⃣ الربط بين الفكرة النظرية والأسئلة العملية؟`,
        `3️⃣ قلة التدريب على أسئلة تريكات الامتحان؟`,
        '',
        `هدفنا في سلسلة «هبسطهالك» إن البرمجة تكون أمتع مادة تضمن فيها الدرجة النهائية وتفهم تكنولوجيا المستقبل بجد مش مجرد حفظ ليوم الامتحان.`,
        `اكتب رقم النقطة اللي بتواجهك في الكومنتات وهنركز عليها في الريل الجاي! 👇`,
        '',
        closingPhrase,
      ].join('\n'),
      pinnedComment: `بقرا كل الكومنتات بنفسي 💡 اكتب كمان إنت مسار (عربي) ولا (لغات) عشان نظبطلك أمثلة ومذكرات مسارك! 👇`,
      videoDriveId: '',
      thumbDriveId: '',
      scheduledAtCairo: pickSlotIso(2),
      dataInsightAr: `البوستات النصية النقاشية على فيسبوك ترفع إشارة التعليقات المبكرة بتكلفة إنتاج صفرية.`,
    },
    {
      formatType: 'IMAGE_POST',
      formatLabelAr: '🖼️ بوست إنفوجرافيك مقارنة (صورة ثابتة)',
      platform: 'facebook',
      predictedViralScore: Math.min(95, baseViral - 1),
      hookAr: `«الفرق الكامل في جدول واحد: (${keyword}) بدون لخبطة!»`,
      title: `إنفوجرافيك المقارنة الذهبية — (${keyword})`,
      caption: [
        `📊 صورة واحدة تغنيك عن صفحات دش كتير!`,
        `مقارنة بصرية حاسمة لموضوع (${keyword}) توضحلك الفرق الجوهري ومفتاح حل أي سؤال يجيلك عليها في ثواني.`,
        '',
        `نزّل الصورة عندك على الموبايل وراجعها قبل كويز الأسبوع! ⚡`,
        '',
        closingPhrase,
        '#هبسطهالك #البرمجة_والذكاء_الاصطناعي #تانية_بكالوريا',
      ].join('\n'),
      pinnedComment: `تحب ننزل نسخة PDF عالية الدقة من كل إنفوجرافيك الدروس مجمعة ليلة الامتحان؟ اكتب «جاهز» 👇`,
      videoDriveId: '',
      thumbDriveId: 'drv_infographic_card_01',
      scheduledAtCairo: pickSlotIso(1),
      dataInsightAr: `${angle}`,
    },
  ];

  // Add an intelligent Curriculum MCQ Idea matched from the real Question Bank!
  const questions = Array.isArray(questionBank?.questions) ? questionBank.questions : [];
  let matchedQuestion =
    questions.find((q) => String(q.question || '').includes(keyword.split(' ')[0])) ||
    questions.find((q) => q.id === '1-1-ar-063') ||
    questions[0] || {
      id: '1-1-ar-063',
      question: 'ما المشكلة التي تظهر عند تصغير الترانزستورات إلى أحجام نانوية شديدة الصغر؟',
      options: ['زيادة تسرب التيار بسبب النفق الكمومي', 'اختفاء الإنترنت', 'بطء الشاشات فقط', 'توقف الحوسبة السحابية'],
      correct_index: 0,
      explanation: 'عند الأحجام النانوية يزداد تسرب التيار بسبب النفق الكمومي.',
    };

  const mcqBuilt = generateMcqReachBoosterPost(matchedQuestion, {
    lessonTitle: questionBank?.title || 'الدرس 1-1',
    platform: 'facebook',
    revealAnswerInComment: false,
    closingPhrase,
  });

  templates.push({
    formatType: 'MCQ_POST',
    formatLabelAr: `🎯 بوست سؤال تفاعلي من البنك (${matchedQuestion.id})`,
    platform: 'facebook',
    predictedViralScore: Math.min(99, baseViral + 3),
    hookAr: `«تحدي الـ 30 ثانية: 80% بيتلخبطوا في السؤال ده (${matchedQuestion.id})!»`,
    title: mcqBuilt.title,
    caption: mcqBuilt.caption,
    pinnedComment: mcqBuilt.pinnedComment,
    videoDriveId: '',
    thumbDriveId: `drv_mcq_card_${matchedQuestion.id}`,
    scheduledAtCairo: pickSlotIso(0),
    dataInsightAr: `بوستات الاختيار من متعدد (أ/ب/ج/د) تحقق أعلى معدل تعليقات لكل 1000 ظهور قبل الامتحانات.`,
  });

  const filtered =
    targetFormat && targetFormat !== 'ALL'
      ? templates.filter((t) => t.formatType === targetFormat)
      : templates;

  const ideas = filtered.map((item, idx) => ({
    ideaId: `IDEA-${Date.now().toString(36).slice(-4).toUpperCase()}-${idx + 1}`,
    trendKeyword: keyword,
    ...item,
  }));

  return {
    intelligence: intel,
    trendUsed: { keyword, angle },
    optimalSlotsCairo: slots,
    ideas,
  };
}
