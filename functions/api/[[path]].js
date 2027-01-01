/**
 * Cloudflare Pages Function — Proxy inverse /api/* -> Render backend.
 * Permet de garder le frontend et l'API sur la même origine (*.pages.dev),
 * afin que les cookies HttpOnly + SameSite=Lax fonctionnent sur tous les navigateurs
 * sans configuration CORS complexe.
 *
 * Variable d'environnement requise sur Cloudflare Pages :
 *   BACKEND_URL = https://ton-backend.onrender.com (sans slash final)
 */
export async function onRequest(context) {
  const { request, env } = context;
  const rawBackendUrl = String(env?.BACKEND_URL || '').trim().replace(/\/+$/, '');

  if (!rawBackendUrl) {
    return new Response(
      JSON.stringify({
        error: 'Configuration serveur incomplète : variable BACKEND_URL manquante.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${rawBackendUrl}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  // Ne jamais transmettre le Host de *.pages.dev à Render
  headers.delete('host');
  headers.delete('cf-connecting-ip');
  headers.delete('cf-ipcountry');
  headers.delete('cf-ray');
  headers.delete('cf-visitor');

  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) {
    headers.set('x-forwarded-for', clientIp);
  }
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));
  headers.set('x-forwarded-host', incomingUrl.host);

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  let upstreamResponse;
  try {
    upstreamResponse = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
  } catch {
    return new Response(
      JSON.stringify({
        error: 'Backend temporairement inaccessible. Veuillez réessayer dans quelques secondes.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  const responseHeaders = new Headers();
  for (const [key, value] of upstreamResponse.headers.entries()) {
    const lower = key.toLowerCase();
    if (lower === 'set-cookie' || lower === 'transfer-encoding' || lower === 'connection') {
      continue;
    }
    responseHeaders.append(key, value);
  }

  // Préserver chaque en-tête Set-Cookie séparément
  const setCookies =
    typeof upstreamResponse.headers.getSetCookie === 'function'
      ? upstreamResponse.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    for (const cookie of setCookies) {
      responseHeaders.append('Set-Cookie', cookie);
    }
  } else {
    const fallbackCookie = upstreamResponse.headers.get('set-cookie');
    if (fallbackCookie) {
      responseHeaders.append('Set-Cookie', fallbackCookie);
    }
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}
