/**
 * Cloudflare Pages Function: `/api/tiktok-publish`
 * Platform #4 TikTok Content Posting API v2 Direct Post Initialization.
 * Activates automatically once `TIKTOK_ACCESS_TOKEN` is stored in Cloudflare Pages Secrets.
 */
import { buildTikTokDirectPostRequest } from '../../public/js/modules/omnichannel-engine.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await request.json().catch(() => null);
  if (!body || !body.job || !body.videoSizeBytes) {
    return Response.json({ ok: false, error: 'Missing job or videoSizeBytes' }, { status: 400 });
  }

  const spec = buildTikTokDirectPostRequest({
    job: body.job,
    videoSizeBytes: body.videoSizeBytes,
    privacyLevel: body.privacyLevel || 'PUBLIC_TO_EVERYONE',
  });

  if (!env?.TIKTOK_ACCESS_TOKEN) {
    return Response.json({
      ok: true,
      mode: 'DRY_RUN_READY_AWAITING_SECRET',
      messageAr: 'موديول تيك توك مهيأ بالكامل — أضف TIKTOK_ACCESS_TOKEN في Cloudflare Secrets للتفعيل الفوري.',
      requestPreview: spec,
    });
  }

  const res = await fetch(spec.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      Authorization: `Bearer ${env.TIKTOK_ACCESS_TOKEN}`,
    },
    body: JSON.stringify(spec.payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error?.code && data.error.code !== 'ok') {
    return Response.json(
      { ok: false, error: data?.error?.message || `TikTok API HTTP ${res.status}`, details: data },
      { status: 502 }
    );
  }

  return Response.json({
    ok: true,
    mode: 'LIVE',
    publishId: data?.data?.publish_id,
    uploadUrl: data?.data?.upload_url,
  });
}
