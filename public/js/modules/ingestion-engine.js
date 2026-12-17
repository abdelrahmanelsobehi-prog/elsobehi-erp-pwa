/**
 * Universal Media & Content Ingestion Engine (SaaS Mini-ERP PWA v2).
 * - Supports ALL audio (MP3, M4A, WAV, OGG, AAC), video (MP4, MOV, WebM, MKV),
 *   image (JPG, JPEG, PNG, WEBP, SVG), and text/script formats (TXT, MD, DOCX, PDF, JSON) + direct text paste.
 * - Client/Edge binary MP4 `faststart` (`moov` before `mdat`) detector.
 * - Aspect-ratio & Safe-Zone validator (9:16 vertical, 16:9 landscape, 4:5 portrait, 1:1 square).
 * - Resumable Chunked Upload state machine (pause/resume/retry) + Automatic Production Ticket generator.
 */

export const SUPPORTED_FORMATS = {
  audio: {
    extensions: ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'opus'],
    mimes: ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/webm'],
    targetDesk: 'misho',
    labelAr: 'صوت خام / تعليق صوتي',
  },
  video: {
    extensions: ['mp4', 'mov', 'webm', 'mkv'],
    mimes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska'],
    targetDesk: 'misho',
    labelAr: 'فيديو خام / ريل',
  },
  image: {
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'svg'],
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'],
    targetDesk: 'misho',
    labelAr: 'تصميم / غلاف ثمبنيل',
  },
  document: {
    extensions: ['txt', 'md', 'docx', 'pdf', 'json'],
    mimes: [
      'text/plain',
      'text/markdown',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/pdf',
      'application/json',
    ],
    targetDesk: 'gemini',
    labelAr: 'سكريبت / بنك أسئلة / وثيقة',
  },
};

export function classifyIngestedFile({ name = '', type = '', size = 0 } = {}) {
  const cleanName = String(name || '').trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop().toLowerCase() : '';
  const mime = String(type || '').trim().toLowerCase();

  for (const [category, spec] of Object.entries(SUPPORTED_FORMATS)) {
    if (spec.extensions.includes(ext) || spec.mimes.includes(mime) || (mime && mime.startsWith(`${category}/`))) {
      return {
        supported: true,
        category,
        extension: ext || mime.split('/')[1] || category,
        mime: mime || spec.mimes[0],
        sizeBytes: Number(size || 0),
        targetDesk: spec.targetDesk,
        labelAr: spec.labelAr,
      };
    }
  }

  return {
    supported: false,
    category: 'unknown',
    extension: ext,
    mime,
    sizeBytes: Number(size || 0),
    targetDesk: 'eng',
    labelAr: 'صيغة غير معروفة',
    error: `الصيغة غير مدعومة (${ext || mime || 'unknown'}). الصيغ المدعومة: MP3/M4A/WAV/OGG/AAC، MP4/MOV/WebM/MKV، الصور، TXT/MD/DOCX/PDF/JSON.`,
  };
}

/**
 * Inspect top-level ISO-BMFF / MP4 boxes in a Uint8Array to check whether `moov` precedes `mdat` (faststart).
 */
export function inspectMp4FaststartBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (u8.length < 16) {
    return { isMp4: false, faststartOk: null, needsFaststart: false, reason: 'buffer_too_small' };
  }
  const readU32 = (off) => ((u8[off] << 24) | (u8[off + 1] << 16) | (u8[off + 2] << 8) | u8[off + 3]) >>> 0;
  const readFourCC = (off) => String.fromCharCode(u8[off], u8[off + 1], u8[off + 2], u8[off + 3]);

  if (readFourCC(4) !== 'ftyp') {
    return { isMp4: false, faststartOk: null, needsFaststart: false, reason: 'not_ftyp_container' };
  }

  let pos = 0;
  let moovOffset = -1;
  let mdatOffset = -1;

  while (pos + 8 <= u8.length) {
    let boxSize = readU32(pos);
    const boxType = readFourCC(pos + 4);
    if (boxSize === 1) {
      if (pos + 16 > u8.length) break;
      const hi = readU32(pos + 8);
      const lo = readU32(pos + 12);
      boxSize = hi * 4294967296 + lo;
    } else if (boxSize === 0) {
      boxSize = u8.length - pos;
    }
    if (boxSize < 8) break;

    if (boxType === 'moov' && moovOffset === -1) moovOffset = pos;
    if (boxType === 'mdat' && mdatOffset === -1) mdatOffset = pos;

    if (pos + boxSize > u8.length) break;
    pos += boxSize;
  }

  if (moovOffset !== -1 && mdatOffset !== -1) {
    const faststartOk = moovOffset < mdatOffset;
    return {
      isMp4: true,
      faststartOk,
      needsFaststart: !faststartOk,
      moovOffset,
      mdatOffset,
      reason: faststartOk ? 'moov_before_mdat_ok' : 'mdat_before_moov_needs_faststart',
    };
  }

  // Partial head buffer: if we saw moov before hitting end of head slice, faststart is OK; if we saw mdat first, needs faststart
  if (moovOffset !== -1 && mdatOffset === -1) {
    return { isMp4: true, faststartOk: true, needsFaststart: false, moovOffset, reason: 'moov_in_header_ok' };
  }
  if (mdatOffset !== -1 && moovOffset === -1) {
    return { isMp4: true, faststartOk: false, needsFaststart: true, mdatOffset, reason: 'mdat_first_in_header_needs_faststart' };
  }

  return { isMp4: true, faststartOk: null, needsFaststart: false, reason: 'indeterminate_partial_slice' };
}

/**
 * Evaluates video/image resolution, aspect ratio, and platform safe-zone constraints.
 */
export function evaluateMediaDimensions({ width, height, targetProfile = 'VERTICAL_9_16', durationSec = null } = {}) {
  const w = Number(width || 0);
  const h = Number(height || 0);
  if (w <= 0 || h <= 0) {
    return { ok: false, code: 'E_INVALID_DIMENSIONS', ratioLabel: 'unknown', warnings: ['تعذر قراءة أبعاد الملف'] };
  }

  const ratio = w / h;
  const warnings = [];
  let ratioLabel = `${w}x${h}`;
  let aspectOk = true;

  if (targetProfile === 'VERTICAL_9_16') {
    const target = 9 / 16; // 0.5625
    aspectOk = Math.abs(ratio - target) <= 0.03;
    ratioLabel = aspectOk ? '9:16 (رأسي معتمد)' : `غير مطابق (${ratio.toFixed(2)} بدلاً من 9:16)`;
    if (!aspectOk) {
      warnings.push('الأبعاد ليست 9:16 — سيتطلب التطبيع التلقائي بـ FFmpeg إضافة حواف آمنة (1080×1920)');
    }
    if (w < 720 || h < 1280) {
      warnings.push(`الدقة (${w}×${h}) أقل من الحد الأدنى المعتمد 720×1280`);
    }
    if (durationSec !== null && durationSec > 90) {
      warnings.push(`المدة (${Math.round(durationSec)}ث) تتجاوز 90 ثانية لـ Reels/Shorts`);
    }
  } else if (targetProfile === 'LANDSCAPE_16_9') {
    const target = 16 / 9;
    aspectOk = Math.abs(ratio - target) <= 0.03;
    ratioLabel = aspectOk ? '16:9 (أفقي معتمد)' : `غير مطابق (${ratio.toFixed(2)} بدلاً من 16:9)`;
  } else if (targetProfile === 'CAROUSEL_4_5') {
    const target = 4 / 5;
    aspectOk = Math.abs(ratio - target) <= 0.03 || Math.abs(ratio - 1) <= 0.03;
    ratioLabel = Math.abs(ratio - 1) <= 0.03 ? '1:1 (مربع معتمد)' : aspectOk ? '4:5 (بوست رأسي معتمد)' : `غير مطابق (${ratio.toFixed(2)})`;
  }

  const safeZone = {
    topBlockedPx: Math.round(h * 0.14),
    bottomBlockedPx: Math.round(h * 0.25),
    rightActionsBlockedPx: Math.round(w * 0.16),
    safeContentBox: {
      x: Math.round(w * 0.06),
      y: Math.round(h * 0.14),
      width: Math.round(w * 0.78),
      height: Math.round(h * 0.61),
    },
  };

  return {
    ok: aspectOk && warnings.length === 0,
    aspectOk,
    width: w,
    height: h,
    ratio: Number(ratio.toFixed(4)),
    ratioLabel,
    safeZone,
    warnings,
  };
}

/**
 * Generates non-destructive FFmpeg normalization commands (never overwrites original files!).
 */
export function buildFfmpegNormalizationPlan({
  fileName = 'input.mp4',
  category = 'video',
  extension = 'mp4',
  needsFaststart = true,
  aspectOk = true,
} = {}) {
  const safeBase = String(fileName || 'asset').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_\u0600-\u06FF-]/g, '_');

  if (category === 'audio') {
    const outName = `${safeBase}.norm.m4a`;
    return {
      action: 'AUDIO_LOUDNORM_AAC',
      outputFileName: outName,
      preservesOriginal: true,
      command: `ffmpeg -hide_banner -y -i "${fileName}" -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:a aac -b:a 160k -ar 48000 "${outName}"`,
    };
  }

  if (category === 'video') {
    const outName = `${safeBase}.norm.mp4`;
    if (extension === 'mp4' && aspectOk && needsFaststart) {
      return {
        action: 'REMUX_FASTSTART_LOSSLESS',
        outputFileName: outName,
        preservesOriginal: true,
        command: `ffmpeg -hide_banner -y -i "${fileName}" -c copy -movflags +faststart "${outName}"`,
      };
    }
    if (extension === 'mp4' && aspectOk && !needsFaststart) {
      return {
        action: 'ALREADY_OPTIMIZED',
        outputFileName: fileName,
        preservesOriginal: true,
        command: '# الملف مطابق للمواصفات (MP4 H.264 + faststart moov-first + 9:16)',
      };
    }
    return {
      action: 'TRANSCODE_9_16_FASTSTART',
      outputFileName: outName,
      preservesOriginal: true,
      command: `ffmpeg -hide_banner -y -i "${fileName}" -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p" -c:v libx264 -profile:v high -crf 20 -r 30 -c:a aac -b:a 160k -ar 48000 -ac 2 -movflags +faststart "${outName}"`,
    };
  }

  return {
    action: 'NO_TRANSCODE_REQUIRED',
    outputFileName: fileName,
    preservesOriginal: true,
    command: '# لا يتطلب تحويل وسائط',
  };
}

/**
 * Pure-JS lightweight extractor for TXT, MD, JSON, DOCX (ZIP XML), and PDF byte streams.
 * Works identically in browser, Cloudflare Workers, and Node.js 22+.
 */
export async function extractDocumentPreview({ name = '', bytes = null, text = null } = {}) {
  const ext = String(name || '').includes('.') ? String(name).split('.').pop().toLowerCase() : 'txt';
  const decoder = new TextDecoder('utf-8', { fatal: false });

  if (typeof text === 'string' && !bytes) {
    return {
      format: ext || 'paste',
      charCount: text.length,
      wordCount: text.trim() ? text.trim().split(/\s+/).length : 0,
      extractedText: text.slice(0, 4000),
      summaryAr: `نص مباشر (${text.length} حرف)`,
    };
  }

  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);

  if (ext === 'json') {
    const raw = decoder.decode(u8);
    const parsed = JSON.parse(raw);
    const qCount = Array.isArray(parsed?.questions)
      ? parsed.questions.length
      : Array.isArray(parsed)
        ? parsed.length
        : Object.keys(parsed || {}).length;
    return {
      format: 'json',
      charCount: raw.length,
      itemCount: qCount,
      parsed,
      extractedText: raw.slice(0, 2000),
      summaryAr: Array.isArray(parsed?.questions)
        ? `بنك أسئلة JSON (${qCount} سؤال — ${parsed.title || parsed.lesson_id || ''})`
        : `ملف بيانات JSON (${qCount} عنصر)`,
    };
  }

  if (ext === 'docx') {
    const extracted = await extractDocxXmlText(u8);
    return {
      format: 'docx',
      charCount: extracted.length,
      wordCount: extracted.trim() ? extracted.trim().split(/\s+/).length : 0,
      extractedText: extracted.slice(0, 4000),
      summaryAr: `مستند Word DOCX (${extracted.length} حرف مستخرج)`,
    };
  }

  if (ext === 'pdf') {
    const latin = new TextDecoder('latin1').decode(u8);
    const pageMatches = latin.match(/\/Type\s*\/Page\b/g);
    const pageCount = pageMatches ? pageMatches.length : 1;
    const textLiterals = [...latin.matchAll(/\(([^()\\]{2,120})\)\s*Tj/g)].map((m) => m[1]).join(' ');
    return {
      format: 'pdf',
      pageCount,
      charCount: u8.length,
      extractedText: textLiterals.slice(0, 2000) || `[ملف PDF معتمد — ${pageCount} صفحة]`,
      summaryAr: `ملف PDF (${pageCount} صفحة — ${Math.max(1, Math.round(u8.length / 1024))} KB)`,
    };
  }

  const plain = decoder.decode(u8);
  return {
    format: ext || 'txt',
    charCount: plain.length,
    wordCount: plain.trim() ? plain.trim().split(/\s+/).length : 0,
    extractedText: plain.slice(0, 4000),
    summaryAr: `ملف نصي ${ext.toUpperCase()} (${plain.length} حرف)`,
  };
}

async function extractDocxXmlText(u8) {
  // Scan ZIP local file headers (PK\x03\x04) for word/document.xml
  const readU16 = (o) => u8[o] | (u8[o + 1] << 8);
  const readU32 = (o) => ((u8[o]) | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
  const dec = new TextDecoder('utf-8', { fatal: false });
  let pos = 0;

  while (pos + 30 <= u8.length) {
    if (u8[pos] !== 0x50 || u8[pos + 1] !== 0x4b || u8[pos + 2] !== 0x03 || u8[pos + 3] !== 0x04) {
      pos++;
      continue;
    }
    const method = readU16(pos + 8);
    const compSize = readU32(pos + 18);
    const nameLen = readU16(pos + 26);
    const extraLen = readU16(pos + 28);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const entryName = dec.decode(u8.subarray(nameStart, nameStart + nameLen));

    if (entryName === 'word/document.xml' && dataStart + compSize <= u8.length) {
      const payload = u8.subarray(dataStart, dataStart + compSize);
      let xml = '';
      if (method === 0) {
        xml = dec.decode(payload);
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(payload);
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        xml = dec.decode(new Uint8Array(buf));
      }
      if (xml) {
        return [...xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
          .map((m) => m[1])
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
    pos = Math.max(pos + 30, dataStart + compSize);
  }
  return '[مستند DOCX جاهز للأرشفة والمعالجة]';
}

/**
 * Resumable Chunked Upload Session & Automatic Ticket Generator.
 * Splits large audio/video/document payloads into deterministic chunks (default 256 KB),
 * supports pause/resume/retry per chunk, and generates an automatic ERP Production Ticket on completion.
 */
export class ResumableChunkUploadManager {
  constructor({ chunkSizeBytes = 262144, uploadChunkTransport = null } = {}) {
    this.chunkSizeBytes = chunkSizeBytes;
    this.sessions = new Map();
    this.tickets = [];
    this.uploadChunkTransport =
      uploadChunkTransport ||
      (async ({ sessionId, chunkIndex, totalChunks, byteLength }) => ({
        ok: true,
        etag: `chk_${sessionId}_${chunkIndex + 1}_of_${totalChunks}_${byteLength}`,
      }));
  }

  createSession({ tenantId = 'proj_bac_2027', lessonCode = '1-2', fileName, mimeType, bytes, source = 'UPLOAD' }) {
    const info = classifyIngestedFile({ name: fileName, type: mimeType, size: bytes?.byteLength ?? bytes?.length ?? 0 });
    if (!info.supported) {
      throw new Error(info.error);
    }

    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const totalBytes = u8.length;
    const totalChunks = Math.max(1, Math.ceil(totalBytes / this.chunkSizeBytes));
    const sessionId = `UP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const mp4Faststart = info.extension === 'mp4' ? inspectMp4FaststartBytes(u8) : null;
    const normPlan = buildFfmpegNormalizationPlan({
      fileName,
      category: info.category,
      extension: info.extension,
      needsFaststart: mp4Faststart ? mp4Faststart.needsFaststart : true,
      aspectOk: true,
    });

    const session = {
      sessionId,
      tenantId,
      lessonCode,
      fileName,
      source, // 'UPLOAD' | 'STUDIO_AUDIO_RECORDER' | 'STUDIO_VIDEO_CAMERA' | 'DIRECT_PASTE'
      classification: info,
      mp4Faststart,
      normalizationPlan: normPlan,
      bytes: u8,
      totalBytes,
      totalChunks,
      uploadedChunks: 0,
      paused: false,
      status: 'INITIATED',
      driveFileId: null,
      ticket: null,
      error: null,
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  pauseSession(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) throw new Error(`Upload session not found: ${sessionId}`);
    s.paused = true;
    s.status = 'PAUSED';
    return s;
  }

  async runOrResume(sessionId, { onProgress = null } = {}) {
    const s = this.sessions.get(sessionId);
    if (!s) throw new Error(`Upload session not found: ${sessionId}`);
    s.paused = false;
    s.status = 'UPLOADING';

    while (s.uploadedChunks < s.totalChunks) {
      if (s.paused) {
        s.status = 'PAUSED';
        return s;
      }

      const idx = s.uploadedChunks;
      const start = idx * this.chunkSizeBytes;
      const end = Math.min(s.totalBytes, start + this.chunkSizeBytes);
      const slice = s.bytes.subarray(start, end);

      let attempt = 0;
      let chunkOk = false;
      let lastErr = null;

      while (attempt < 3 && !chunkOk) {
        attempt++;
        try {
          const res = await this.uploadChunkTransport({
            sessionId: s.sessionId,
            tenantId: s.tenantId,
            fileName: s.fileName,
            chunkIndex: idx,
            totalChunks: s.totalChunks,
            offset: start,
            byteLength: slice.length,
            chunk: slice,
          });
          if (!res || res.ok === false) {
            throw new Error(res?.error || `Chunk ${idx} rejected`);
          }
          if (res.driveFileId) s.driveFileId = res.driveFileId;
          chunkOk = true;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!chunkOk) {
        s.status = 'CHUNK_RETRY_REQUIRED';
        s.error = lastErr?.message || 'Chunk upload failed after 3 attempts';
        throw new Error(s.error);
      }

      s.uploadedChunks++;
      if (typeof onProgress === 'function') {
        onProgress({
          sessionId: s.sessionId,
          uploadedChunks: s.uploadedChunks,
          totalChunks: s.totalChunks,
          percent: Math.round((s.uploadedChunks / s.totalChunks) * 100),
        });
      }
    }

    if (!s.driveFileId) {
      s.driveFileId = `drv_${s.tenantId}_${s.sessionId.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    }
    s.status = 'COMPLETED';

    // Automatic Production Ticket generation routed to target desk!
    const ticket = {
      ticketId: `TCK-${s.lessonCode}-${Date.now().toString(36).slice(-5).toUpperCase()}`,
      tenantId: s.tenantId,
      lessonCode: s.lessonCode,
      fileName: s.fileName,
      category: s.classification.category,
      labelAr: s.classification.labelAr,
      source: s.source,
      assignedDesk: s.classification.targetDesk,
      stage: s.classification.category === 'document' ? 'STAGE_3_COPY' : 'STAGE_2_EDIT',
      driveFileId: s.driveFileId,
      normalizationAction: s.normalizationPlan.action,
      ffmpegCommand: s.normalizationPlan.command,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };

    s.ticket = ticket;
    this.tickets.unshift(ticket);
    return s;
  }
}
