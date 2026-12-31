import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectMimeFromMagicBytes,
} from '../../../../lib/security/fileValidation';

const MAX_PROXY_IMAGE_BYTES = 8 * 1024 * 1024;

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  return false;
}

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get('url') || '';

  if (!rawUrl) {
    return Response.json({ error: 'URL obrigatória' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return Response.json({ error: 'URL inválida' }, { status: 400 });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return Response.json({ error: 'Protocolo não permitido' }, { status: 400 });
  }

  if (isBlockedHost(parsed.hostname)) {
    return Response.json({ error: 'Host não permitido' }, { status: 403 });
  }

  try {
    let targetUrl = parsed;
    let upstream: Response | null = null;
    for (let hop = 0; hop <= 3; hop++) {
      if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
        return Response.json({ error: 'Protocolo não permitido' }, { status: 400 });
      }
      if (isBlockedHost(targetUrl.hostname)) {
        return Response.json({ error: 'Host não permitido' }, { status: 403 });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      upstream = await fetch(targetUrl.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'MIRADO-StudioImageProcessor/1.0',
          Accept: 'image/jpeg,image/png,image/webp,image/gif,*/*',
        },
      });
      clearTimeout(timer);

      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (!loc || hop === 3) {
          return Response.json(
            { error: 'Redirecionamento inválido ou excessivo para imagem externa' },
            { status: 403 }
          );
        }
        try {
          targetUrl = new URL(loc, targetUrl);
        } catch {
          return Response.json({ error: 'URL de redirecionamento inválida' }, { status: 403 });
        }
        continue;
      }
      break;
    }

    if (!upstream || !upstream.ok) {
      return Response.json({ error: 'Falha ao carregar imagem remota' }, { status: 502 });
    }

    const declaredLen = Number(upstream.headers.get('content-length') || 0);
    if (declaredLen > MAX_PROXY_IMAGE_BYTES) {
      return Response.json({ error: 'Imagem excede o limite de 8MB' }, { status: 413 });
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_PROXY_IMAGE_BYTES) {
      return Response.json({ error: 'Imagem excede o limite de 8MB' }, { status: 413 });
    }

    const detectedMime = detectMimeFromMagicBytes(new Uint8Array(arrayBuffer));
    if (
      !detectedMime ||
      !ALLOWED_IMAGE_MIME_TYPES.includes(detectedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
    ) {
      return Response.json(
        { error: 'Recurso remoto não é uma imagem raster válida (JPEG, PNG, WebP ou GIF).' },
        { status: 400 }
      );
    }

    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': detectedMime,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return Response.json({ error: 'Erro ao buscar imagem remota' }, { status: 502 });
  }
}
