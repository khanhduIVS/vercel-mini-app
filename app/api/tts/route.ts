import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * GET /api/tts?text=...&lang=vi
 *
 * Proxy Google Translate TTS (miễn phí, không cần API key, REST ổn định).
 * Trả về audio/mpeg để client phát.
 *
 * Google TTS giới hạn ~200 ký tự/request → tự cắt nếu dài hơn.
 *
 * Lưu ý: tham số `voice` (vi-VN-HoaiMyNeural...) và `rate` giữ lại để tương thích
 * ngược với caller cũ, nhưng Google TTS không dùng — chỉ map `voice` → `lang`.
 */

const TIMEOUT_MS = 8000;
const MAX_LEN = 200;

/** Suy ra mã ngôn ngữ Google TTS từ param voice hoặc lang. */
function resolveLang(voice: string, lang: string): string {
  if (lang) return lang;
  if (voice.startsWith('vi-')) return 'vi';
  if (voice.startsWith('en-')) return 'en';
  return 'vi';
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawText = (searchParams.get('text') || '').trim();
    const voice = searchParams.get('voice') || 'vi-VN-HoaiMyNeural';
    const lang = resolveLang(voice, searchParams.get('lang') || '');

    if (!rawText) {
      return NextResponse.json({ error: 'Thiếu text' }, { status: 400 });
    }

    const text = rawText.slice(0, MAX_LEN);

    const url =
      'https://translate.google.com/translate_tts' +
      `?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}` +
      `&q=${encodeURIComponent(text)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        // Bắt buộc có User-Agent, nếu không Google trả 403
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        'Referer': 'https://translate.google.com/',
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.error('[Google TTS] HTTP', res.status);
      return NextResponse.json({ error: `TTS upstream ${res.status}` }, { status: 502 });
    }

    const arrayBuffer = await res.arrayBuffer();
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (e) {
    console.error('[TTS]', e);
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
