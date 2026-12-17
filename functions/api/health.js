export async function onRequestGet(context) {
  const { env } = context;
  return Response.json({
    ok: true,
    service: 'elsobehi-mini-erp-pwa-v2',
    version: '2.2.2',
    defaultTenant: env?.DEFAULT_TENANT_ID || 'proj_bac_2027',
    tiktokApiConfigured: Boolean(env?.TIKTOK_ACCESS_TOKEN),
    driveUploadConfigured: Boolean(env?.GOOGLE_REFRESH_TOKEN && env?.GOOGLE_CLIENT_ID),
    timestamp: new Date().toISOString(),
  });
}
