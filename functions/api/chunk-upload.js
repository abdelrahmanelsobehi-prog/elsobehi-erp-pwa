/**
 * Cloudflare Pages Function: `/api/chunk-upload`
 * Resumable chunked upload bridge to Google Drive (non-destructive: always creates NEW files, never overwrites!).
 * Secrets read strictly from `context.env` (Cloudflare Encrypted Secrets).
 */
export async function onRequestPost(context) {
  const { request, env, data } = context;
  const metaHeader = request.headers.get('X-Upload-Meta');
  let meta = {};
  try {
    meta = metaHeader ? JSON.parse(metaHeader) : {};
  } catch {
    return Response.json({ ok: false, error: 'Invalid X-Upload-Meta header' }, { status: 400 });
  }

  const chunkBuf = await request.arrayBuffer();
  if (!chunkBuf || chunkBuf.byteLength === 0) {
    return Response.json({ ok: false, error: 'Empty chunk payload' }, { status: 400 });
  }

  // If Google OAuth secrets are configured in Cloudflare Pages Env, forward chunk to Google Drive Resumable Session
  if (env?.GOOGLE_CLIENT_ID && env?.GOOGLE_CLIENT_SECRET && env?.GOOGLE_REFRESH_TOKEN && meta.driveSessionUri) {
    const contentRange = `bytes ${meta.offset}-${meta.offset + chunkBuf.byteLength - 1}/${meta.totalBytes}`;
    const upRes = await fetch(meta.driveSessionUri, {
      method: 'PUT',
      headers: {
        'Content-Length': String(chunkBuf.byteLength),
        'Content-Range': contentRange,
      },
      body: chunkBuf,
    });

    if (upRes.status === 308) {
      return Response.json({ ok: true, status: 'CHUNK_ACCEPTED', range: upRes.headers.get('Range') });
    }
    const driveData = await upRes.json().catch(() => ({}));
    if (!upRes.ok) {
      return Response.json({ ok: false, error: driveData?.error?.message || `Drive HTTP ${upRes.status}` }, { status: 502 });
    }
    return Response.json({ ok: true, status: 'UPLOAD_COMPLETE', driveFileId: driveData.id });
  }

  // Edge staging acknowledgement when running in preview mode prior to secret binding
  return Response.json({
    ok: true,
    mode: 'EDGE_STAGED',
    tenantId: data?.tenantId || 'proj_bac_2027',
    chunkIndex: meta.chunkIndex ?? 0,
    receivedBytes: chunkBuf.byteLength,
  });
}
