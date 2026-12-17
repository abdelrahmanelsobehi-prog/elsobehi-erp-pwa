/**
 * Cloudflare Pages Edge Middleware — Multi-Tenant Isolation & Strict Auth Gate.
 * Protects `/api/*` endpoints, sets strict security headers, and validates Cloudflare Access /
 * verified email headers without ever exposing secrets.
 */
const SUPER_ADMIN = 'abdelrahmanelsobehi@gmail.com';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': url.origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Tenant-Id, X-Actor-Email',
      },
    });
  }

  // Public health check remains accessible for uptime monitoring
  if (url.pathname.startsWith('/api/') && url.pathname !== '/api/health') {
    const cfAccessEmail = (request.headers.get('Cf-Access-Authenticated-User-Email') || '').trim().toLowerCase();
    const actorEmail = (cfAccessEmail || request.headers.get('X-Actor-Email') || '').trim().toLowerCase();
    const tenantId = (request.headers.get('X-Tenant-Id') || env?.DEFAULT_TENANT_ID || 'proj_bac_2027').trim();

    const allowedEmails = String(env?.ALLOWED_TENANT_EMAILS || SUPER_ADMIN)
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    if (!actorEmail || !allowedEmails.includes(actorEmail)) {
      return Response.json(
        {
          ok: false,
          code: 'E_EDGE_AUTH_DENIED',
          error: 'بوابة الأمان متعددة المستأجرين: يلزم توثيق البريد المعتمد.',
        },
        { status: 401 }
      );
    }

    context.data = { actorEmail, tenantId, isSuperAdmin: actorEmail === SUPER_ADMIN };
  }

  const response = await context.next();
  const secured = new Response(response.body, response);
  secured.headers.set('X-Content-Type-Options', 'nosniff');
  secured.headers.set('X-Frame-Options', 'DENY');
  secured.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return secured;
}
