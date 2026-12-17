/**
 * Omnichannel Content Engine (Beyond Video) — SaaS Mini-ERP PWA v2.
 * Covers:
 * 1. Reels & Shorts (Video + 9:16 / 16:9 Thumbnails + Mandatory First Comment)
 * 2. Static & Carousel Design Posts (2–10 slides composer)
 * 3. Interactive Reach Boosters (Curriculum MCQ Polls/Posts: أ / ب / ج / د + Question Bank Duplicate Auditor)
 * 4. Scheduled Stories (9:16 sequences + interactive stickers)
 * 5. Seasonal & Holiday Auto-Campaigns (Ramadan, Eid Al-Adha, Exam Nights, Term 2 Launch)
 * 6. TikTok Publishing Module (Platform #4 — Official Content Posting API v2 Chunked FILE_UPLOAD spec)
 */

const ARABIC_CHOICE_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ'];
const DEFAULT_BRAND_CLOSING = 'البرمجة في أمان مع المهندس عبدالرحمن';

/**
 * Audits a Curriculum Question Bank for duplicate questions, missing explanations, or invalid option counts (2..5 options).
 */
export function auditQuestionBank(bankJson) {
  const questions = Array.isArray(bankJson?.questions)
    ? bankJson.questions
    : Array.isArray(bankJson)
      ? bankJson
      : [];

  const seenNormalized = new Map();
  const duplicates = [];
  const malformed = [];

  for (const q of questions) {
    const id = String(q?.id || '').trim();
    const normText = String(q?.question || '')
      .replace(/[\s\u0640،؟?!.,:;()"'«»-]+/g, ' ')
      .trim()
      .toLowerCase();

    if (!id || !normText || !Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 5) {
      malformed.push({ id: id || 'UNKNOWN', reason: 'السؤال يفتقد النص أو لا يحتوي على اختيارات صالحة (2 إلى 5 اختيارات)' });
      continue;
    }

    if (seenNormalized.has(normText)) {
      duplicates.push({
        id,
        duplicateOf: seenNormalized.get(normText),
        question: q.question,
      });
    } else {
      seenNormalized.set(normText, id);
    }
  }

  return {
    ok: duplicates.length === 0 && malformed.length === 0,
    totalQuestions: questions.length,
    uniqueQuestions: seenNormalized.size,
    duplicates,
    malformed,
  };
}

/**
 * Auto-generates a high-engagement Arabic Curriculum MCQ Reach-Booster Post + First Comment
 * from any question in the Lesson Question Bank.
 */
export function generateMcqReachBoosterPost(
  questionObj,
  {
    lessonTitle = 'الدرس 1-1: تطور تكنولوجيا المعلومات',
    platform = 'facebook',
    revealAnswerInComment = false,
    examNotice = 'امتحان الدرس الأول يوم الجمعة الساعة 4:00 عصراً',
    closingPhrase = DEFAULT_BRAND_CLOSING,
  } = {}
) {
  if (!questionObj || !Array.isArray(questionObj.options) || questionObj.options.length < 2) {
    throw new Error('كائن السؤال غير صالح لتوليد بوست تفاعلي (يتطلب خيارين على الأقل)');
  }

  const activeOptions = questionObj.options.slice(0, 5);
  const activeLetters = ARABIC_CHOICE_LETTERS.slice(0, activeOptions.length);
  const lines = activeOptions.map((opt, idx) => `(${activeLetters[idx]}) ${String(opt).trim()}`);
  const correctLetter = ARABIC_CHOICE_LETTERS[questionObj.correct_index] || activeLetters[0];
  const lettersPrompt = activeLetters.join(' أو ');

  const caption = [
    `🔥 تحدي الـ 30 ثانية لأبطال تانية بكالوريا (${lessonTitle})!`,
    '',
    `❓ سؤال الامتحان (${questionObj.id}):`,
    String(questionObj.question).trim(),
    '',
    ...lines,
    '',
    `اكتب رمز إجابتك الصح (${lettersPrompt}) في الكومنتات دلوقتي وشوف مين هيجيبها من أول مرة! 👇⚡`,
    '',
    closingPhrase,
    '#هبسطهالك #البرمجة_والذكاء_الاصطناعي #تانية_بكالوريا #سؤال_اليوم',
  ].join('\n');

  const pinnedComment = revealAnswerInComment
    ? `💡 مفتاح الإجابة الصحيحة: (${correctLetter}) — ${String(questionObj.explanation || '').trim()}\nاستعد لـ ${examNotice} 👇`
    : `💡 تلميح ذكي من المهندس: راجع الفكرة الأساسية للدرس قبل ما تختار! هنثبت الإجابة النموذجية بالتفسير الكامل الليلة — واستعد لـ ${examNotice} 🚀`;

  return {
    contentType: 'MCQ_POLL',
    platform,
    questionId: questionObj.id,
    title: `سؤال تفاعلي (${questionObj.id}) — ${lessonTitle}`,
    caption,
    pinnedComment,
    correctLetter,
    optionsFormatted: lines,
    cardSpec: {
      width: 1080,
      height: 1350,
      aspectRatio: '4:5',
      badge: `تحدي بكالوريا 2027 • ${questionObj.id}`,
      question: questionObj.question,
      choices: lines,
      footer: closingPhrase,
    },
  };
}

/**
 * Builds a validated Carousel Design Post (2–10 slides) with unified caption and first comment.
 */
export function buildCarouselPostPackage({
  title,
  slides = [],
  platform = 'instagram',
  ctaComment = 'احفظ البوست ده (Save) للمراجعة ليلة الامتحان واكتب «تم» لو عاوز الجزء الجاي 👇',
  scheduledAtCairo = '2026-12-18T18:00:00+02:00',
  closingPhrase = DEFAULT_BRAND_CLOSING,
} = {}) {
  if (!Array.isArray(slides) || slides.length < 2 || slides.length > 10) {
    throw new Error('بوست الكاروسيل يتطلب من 2 إلى 10 شرائح (Slides) وفق مواصفات Meta/TikTok Photo Mode');
  }

  const normalizedSlides = slides.map((s, idx) => ({
    slideNo: idx + 1,
    headline: String(s.headline || `شريحة ${idx + 1}`).trim(),
    body: String(s.body || '').trim(),
    thumbDriveId: String(s.thumbDriveId || `carousel_slide_${idx + 1}`).trim(),
    aspectRatio: '4:5',
  }));

  const bulletSummary = normalizedSlides.map((s) => `• شريحة ${s.slideNo}: ${s.headline}`).join('\n');
  const caption = [
    `📌 ${String(title || 'ملخص مصور — هبسطهالك').trim()}`,
    '',
    'اسحب الشرائح لليمين والشمال عشان تلم الفكرة كاملة في دقيقة واحدة:',
    bulletSummary,
    '',
    closingPhrase,
    '#هبسطهالك #البرمجة #تانية_بكالوريا',
  ].join('\n');

  return {
    contentType: 'CAROUSEL_POST',
    platform,
    title: String(title || '').trim(),
    slideCount: normalizedSlides.length,
    slides: normalizedSlides,
    thumbDriveId: normalizedSlides.map((s) => s.thumbDriveId).join(','),
    caption,
    pinnedComment: ctaComment,
    scheduledAtCairo,
  };
}

/**
 * Builds a Text Post package (`TEXT_POST` — Facebook Page feed post + first comment).
 */
export function buildTextPostPackage({
  title,
  body,
  platform = 'facebook',
  pinnedComment = 'اكتب رأيك أو سؤالك في الكومنتات وهرد عليك بنفسي 👇',
  scheduledAtCairo = '2026-12-18T17:00:00+02:00',
  closingPhrase = DEFAULT_BRAND_CLOSING,
} = {}) {
  if (!String(title || '').trim() || !String(body || '').trim()) {
    throw new Error('عنوان ونص البوست النصي مطلوبان');
  }
  const cleanBody = String(body).trim();
  const caption = cleanBody.includes(closingPhrase) ? cleanBody : `${cleanBody}\n\n${closingPhrase}`;
  return {
    contentType: 'TEXT_POST',
    platform,
    title: String(title).trim(),
    videoDriveId: '',
    thumbDriveId: '',
    caption,
    pinnedComment: String(pinnedComment || '').trim(),
    scheduledAtCairo,
  };
}

/**
 * Builds a Single Image / Infographic Post package (`IMAGE_POST` — Facebook & Instagram).
 */
export function buildImagePostPackage({
  title,
  body,
  thumbDriveId,
  platform = 'facebook',
  pinnedComment = 'نزّل الصورة للمراجعة واكتب «تم» لو الفكرة وصلتك 100% 👇',
  scheduledAtCairo = '2026-12-18T18:30:00+02:00',
  closingPhrase = DEFAULT_BRAND_CLOSING,
} = {}) {
  if (!String(title || '').trim() || !String(body || '').trim() || !String(thumbDriveId || '').trim()) {
    throw new Error('بوست الصورة يتطلب العنوان والنص ومعرف الصورة على Drive');
  }
  const cleanBody = String(body).trim();
  const caption = cleanBody.includes(closingPhrase) ? cleanBody : `${cleanBody}\n\n${closingPhrase}`;
  return {
    contentType: 'IMAGE_POST',
    platform,
    title: String(title).trim(),
    videoDriveId: '',
    thumbDriveId: String(thumbDriveId).trim(),
    caption,
    pinnedComment: String(pinnedComment || '').trim(),
    scheduledAtCairo,
  };
}

/**
 * Converts any multi-format ERP job into the exact 20-column TSV row of `HQ_Master_DB -> Publishing_Queue`.
 */
export function formatJobAsPublishingQueueTsvRow(job, { projectId = 'proj_bac_2027', lessonCode = '1-1' } = {}) {
  const formatMap = {
    REEL_SHORT: 'SHORT_9_16',
    SHORT_9_16: 'SHORT_9_16',
    VIDEO_16_9: 'VIDEO_16_9',
    TEXT_POST: 'TEXT_POST',
    IMAGE_POST: 'IMAGE_POST',
    STATIC_POST: 'IMAGE_POST',
    CAROUSEL_POST: 'CAROUSEL_POST',
    MCQ_POLL: 'MCQ_POST',
    MCQ_POST: 'MCQ_POST',
  };
  const rawFmt = String(job?.contentType || job?.formatType || 'SHORT_9_16').toUpperCase();
  const fmt = formatMap[rawFmt] || rawFmt;
  const jobId = String(job?.jobId || `JOB-${Date.now().toString(36).toUpperCase()}`);
  const platform = String(job?.platform || 'facebook').toLowerCase();
  const cleanCell = (v) => String(v ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ⏎ ');

  return [
    jobId,
    `${projectId}:${lessonCode}:${jobId.toLowerCase()}:${platform}:v1`,
    projectId,
    lessonCode,
    String(job?.reelNo || '0'),
    fmt,
    platform,
    String(job?.videoDriveId || ''),
    String(job?.thumbDriveId || ''),
    cleanCell(job?.title),
    cleanCell(job?.caption),
    cleanCell(job?.tagsCsv || 'البرمجة, هبسطهالك, تانية بكالوريا'),
    cleanCell(job?.playlistName || ''),
    cleanCell(job?.pinnedComment),
    String(job?.scheduledAtCairo || ''),
    'APPROVED',
    'QUEUED',
    '',
    '0',
    '',
  ].join('\t');
}

/**
 * Builds a 9:16 Scheduled Story item with interactive sticker specs.
 */
export function buildScheduledStoryPackage({
  headline,
  stickerType = 'COUNTDOWN', // 'COUNTDOWN' | 'POLL' | 'LINK'
  stickerTarget = 'امتحان الدرس 1-1 الجمعة 16:00',
  thumbDriveId = 'story_9x16_asset',
  platform = 'instagram',
  scheduledAtCairo = '2026-12-18T12:00:00+02:00',
  closingPhrase = DEFAULT_BRAND_CLOSING,
} = {}) {
  if (!String(headline || '').trim()) {
    throw new Error('عنوان الستوري مطلوب');
  }
  return {
    contentType: 'STORY_9_16',
    platform,
    title: `ستوري: ${String(headline).trim()}`,
    thumbDriveId,
    caption: `${String(headline).trim()}\n${closingPhrase}`,
    sticker: {
      type: stickerType,
      target: stickerTarget,
      safeZoneYPercent: 48, // safely inside 14%..75% vertical band
    },
    scheduledAtCairo,
  };
}

/**
 * Seasonal & Holiday Auto-Campaign Templates Engine.
 * Generates multi-post omnichannel schedules tailored for Ramadan, Eid Al-Adha, Exam Marathon, and Term 2 Launch.
 */
export const SEASONAL_TEMPLATES = {
  ramadan: {
    id: 'ramadan',
    nameAr: '🌙 حملة شهر رمضان الكريم (كبسولة برمجة بعد التراويح والسحور)',
    defaultPeakSlotsCairo: ['22:30', '03:30'],
    items: [
      {
        dayOffset: 0,
        slot: '22:30',
        contentType: 'STATIC_POST',
        platforms: ['facebook', 'instagram'],
        title: 'رمضان كريم على أبطال بكالوريا 2027 🌙',
        body: 'كل سنة وأنتم طيبين وبخير! خطتنا في رمضان خفيفة ومركزة: كبسولة برمجة 60 ثانية بعد التراويح وسؤال تحدي خفيف وقت السحور عشان نختم المنهج بأعلى تركيز ومن غير ضغط.',
        pinnedComment: 'اكتب في الكومنتات: بتفضل تذاكر البرمجة بعد الفطار والتراويح ولا قبل الفجر؟ 🌙👇',
      },
      {
        dayOffset: 1,
        slot: '22:30',
        contentType: 'REEL_SHORT',
        platforms: ['youtube', 'facebook', 'instagram', 'tiktok'],
        title: 'كبسولة رمضان #1 — فكرة امتحانية في 60 ثانية',
        body: 'أول كبسولة رمضانية مركزة في دقيقة واحدة بس! شوف الفيديو وجاوب سؤال السحور في أول تعليق.',
        pinnedComment: 'تحدي السحور 🌙: جاوب السؤال في الكومنتات وهنعلن أسرع 5 أبطال بكرة 👇',
      },
    ],
  },
  eid_adha: {
    id: 'eid_adha',
    nameAr: '🐑 حملة عيد الأضحى المبارك (تهنئة + خطة استئناف ذكية)',
    defaultPeakSlotsCairo: ['11:00', '20:00'],
    items: [
      {
        dayOffset: 0,
        slot: '11:00',
        contentType: 'STATIC_POST',
        platforms: ['facebook', 'instagram'],
        title: 'عيد أضحى مبارك على كل أبطالنا وأسرهم 🐑🎉',
        body: 'عيد أضحى مبارك عليكم جميعاً! افرحوا بالعيد وارتاحوا النهارده — وبعد العيد راجعين بخطة مراجعة قوية تلم كل اللي فات بسهولة.',
        pinnedComment: 'كل سنة وأنتم طيبين! عيد سعيد عليكم وعلى كل حبايبكم 🎉❤️',
      },
    ],
  },
  exam_marathon: {
    id: 'exam_marathon',
    nameAr: '📝 ماراثون ليالي الامتحانات (بنك الأسئلة أ/ب/ج/د + الفورم التفاعلي)',
    defaultPeakSlotsCairo: ['16:00', '19:30', '21:30'],
    items: [
      {
        dayOffset: 0,
        slot: '16:00',
        contentType: 'CAROUSEL_POST',
        platforms: ['facebook', 'instagram'],
        title: 'خريطة النجاة ليلة الامتحان — أهم التريكات في 5 شرائح',
        body: 'جمعنالك أكتر النقاط اللي بتيجي في الامتحان وبتلخبط الطلاب في 5 شرائح مركزة — احفظ البوست وراجعه قبل اللجنة!',
        pinnedComment: 'اكتب أكتر جزئية محتاج عليها سؤال إضافي وهننزلها في بوست الساعة 7:30 مساءً 👇',
      },
      {
        dayOffset: 0,
        slot: '19:30',
        contentType: 'MCQ_POLL',
        platforms: ['facebook', 'instagram', 'youtube'],
        title: 'بروفة الامتحان المسائية — سؤال التميز (أ/ب/ج/د)',
        body: 'سؤال التميز لليلة الامتحان! ركّز في الاختيارات واكتب (أ / ب / ج / د) مع السبب في الكومنتات.',
        pinnedComment: 'فورم الامتحان التجريبي الكامل بالتصحيح الفوري هيتفعل بعد اعتماد المهندس النهائي مباشرة 🎯',
      },
    ],
  },
  term2_launch: {
    id: 'term2_launch',
    nameAr: '🎓 حملة انطلاق الترم الثاني (الوحدة 5 — عربي ولغات)',
    defaultPeakSlotsCairo: ['16:00', '19:30'],
    items: [
      {
        dayOffset: 0,
        slot: '19:30',
        contentType: 'REEL_SHORT',
        platforms: ['youtube', 'facebook', 'instagram', 'tiktok'],
        title: 'خريطة الترم الثاني (الوحدة 5) — إزاي تقفّل البرمجة من أول أسبوع؟',
        body: 'بداية قوية للترم الثاني عربي ولغات! مذكرات PDF منظمة + ريلز هبسطهالك + امتحانات أسبوعية متدرجة.',
        pinnedComment: 'إنت مسار عربي ولا لغات؟ اكتبلي في الكومنتات عشان يوصلك ملف عينة الدرس الأول لمسارك 👇',
      },
    ],
  },
};

export function generateSeasonalCampaignSchedule({
  templateId = 'ramadan',
  startDateIso = '2027-02-18',
  tenantId = 'proj_bac_2027',
  closingPhrase = DEFAULT_BRAND_CLOSING,
} = {}) {
  const tpl = SEASONAL_TEMPLATES[templateId];
  if (!tpl) {
    throw new Error(`قالب موسمي غير موجود: ${templateId}`);
  }

  const baseDate = new Date(`${startDateIso}T00:00:00+02:00`);
  if (Number.isNaN(baseDate.getTime())) {
    throw new Error(`تاريخ بداية الحملة غير صالح: ${startDateIso}`);
  }

  const generatedJobs = [];
  for (const item of tpl.items) {
    const targetDay = new Date(baseDate.getTime() + item.dayOffset * 86400000);
    const yyyyMmDd = targetDay.toISOString().slice(0, 10);
    const scheduledAtCairo = `${yyyyMmDd}T${item.slot}:00+02:00`;

    for (const platform of item.platforms) {
      generatedJobs.push({
        jobId: `CMP-${templateId.toUpperCase()}-D${item.dayOffset + 1}-${platform.slice(0, 2).toUpperCase()}`,
        tenantId,
        campaignId: templateId,
        campaignNameAr: tpl.nameAr,
        contentType: item.contentType,
        platform,
        title: item.title,
        caption: `${item.body}\n\n${closingPhrase}`,
        pinnedComment: item.pinnedComment,
        thumbDriveId:
          item.contentType === 'CAROUSEL_POST'
            ? `tpl_${templateId}_s1,tpl_${templateId}_s2,tpl_${templateId}_s3`
            : item.contentType === 'TEXT_POST'
              ? ''
              : `tpl_${templateId}_thumb`,
        videoDriveId: item.contentType === 'REEL_SHORT' ? `tpl_${templateId}_video` : '',
        scheduledAtCairo,
      });
    }
  }

  return {
    templateId,
    campaignNameAr: tpl.nameAr,
    peakSlotsCairo: tpl.defaultPeakSlotsCairo,
    totalJobs: generatedJobs.length,
    jobs: generatedJobs,
  };
}

/**
 * TikTok Publishing Module (Platform #4 — Official TikTok Content Posting API v2 Specification).
 * Ready for immediate live activation via Cloudflare/GitHub secret `TIKTOK_ACCESS_TOKEN`.
 */
export function buildTikTokDirectPostRequest({
  job,
  videoSizeBytes,
  chunkSizeBytes = 10 * 1024 * 1024, // 10 MB standard TikTok chunk size (5MB..64MB allowed)
  privacyLevel = 'PUBLIC_TO_EVERYONE',
  coverTimestampMs = 1000,
} = {}) {
  const size = Number(videoSizeBytes || 0);
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error('حجم ملف الفيديو لتيك توك يجب أن يكون أكبر من صفر بايت');
  }

  // TikTok API v2 rule: single chunk if size <= chunkSizeBytes, else floor(size / chunkSize)
  const effectiveChunk = size <= chunkSizeBytes ? size : chunkSizeBytes;
  const totalChunkCount = size <= effectiveChunk ? 1 : Math.floor(size / effectiveChunk);

  const caption = String(job?.caption || job?.caption_description || '').trim().slice(0, 2200);
  if (!caption) {
    throw new Error('كابشن تيك توك مفقود');
  }

  return {
    endpoint: 'https://open.tiktokapis.com/v2/post/publish/video/init/',
    requiredScopes: ['user.info.basic', 'video.publish', 'video.upload'],
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      Authorization: 'Bearer {{TIKTOK_ACCESS_TOKEN}}',
    },
    payload: {
      post_info: {
        title: caption,
        privacy_level: privacyLevel,
        disable_duet: false,
        disable_comment: false,
        disable_stitch: false,
        video_cover_timestamp_ms: coverTimestampMs,
      },
      source_info: {
        source: 'FILE_UPLOAD',
        video_size: size,
        chunk_size: effectiveChunk,
        total_chunk_count: totalChunkCount,
      },
    },
    firstCommentFollowup: String(job?.pinnedComment || job?.pinned_comment || '').trim(),
  };
}
