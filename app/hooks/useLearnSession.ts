'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLearnSession } from '@/app/services/learnService';
import type { Vocab } from '@/lib/types';
import type { UiFeedback } from './useUiFeedback';
import type { AppView } from './useUserFlow';

const COUNTDOWN_SECONDS = 10;

export function speak(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
}

export function speakSlow(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.5;
  window.speechSynthesis.speak(u);
}

/** Chờ voices load xong (Chrome trả rỗng lần đầu). */
function ensureVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { resolve([]); return; }
    const v = window.speechSynthesis.getVoices();
    if (v.length > 0) { resolve(v); return; }
    const handler = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', handler);
    setTimeout(() => {
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(window.speechSynthesis.getVoices());
    }, 1200);
  });
}

/** Dựng URL gọi TTS server. */
export function ttsUrl(text: string): string {
  const params = new URLSearchParams({ text, lang: 'vi' });
  return `/api/tts?${params}`;
}

// Cache blob URL theo text — fetch 1 lần, phát lại tức thì
const blobCache = new Map<string, string>();
// Audio đang phát — để stop khi chuyển từ
let currentAudio: HTMLAudioElement | null = null;

/** Lấy blob URL (từ cache hoặc fetch mới). */
async function getBlobUrl(text: string): Promise<string | null> {
  const cached = blobCache.get(text);
  if (cached) return cached;
  try {
    const res = await fetch(ttsUrl(text));
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    blobCache.set(text, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * Prefetch (nạp sẵn vào blob cache) nghĩa tiếng Việt — không phát.
 * Gọi cho nhiều từ kế tiếp ngay khi vào phiên học.
 */
export async function prefetchVietnamese(vietnameseText: string) {
  if (typeof window === 'undefined' || !vietnameseText.trim()) return;
  if (blobCache.has(vietnameseText)) return;
  const voices = await ensureVoices();
  const hasViVoice = voices.some((v) => v.lang === 'vi-VN' || v.lang.startsWith('vi'));
  if (hasViVoice) return; // có giọng native → không cần prefetch
  await getBlobUrl(vietnameseText);
}

/** Dừng audio tiếng Việt đang phát (gọi khi chuyển từ). */
export function stopVietnamese() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}

/**
 * Chỉ phát nghĩa tiếng Việt (không đọc lại tiếng Anh).
 * Có giọng Việt native → Web Speech API (tức thì).
 * Không có → TTS server, ưu tiên blob cache đã prefetch → phát ngay.
 */
export async function speakWithVietnamese(
  _englishText: string,
  vietnameseText: string,
) {
  if (typeof window === 'undefined') return;

  const voices = await ensureVoices();
  const viVoice =
    voices.find((v) => v.lang === 'vi-VN' && /HoaiMy|NamMinh/.test(v.name)) ||
    voices.find((v) => v.lang === 'vi-VN') ||
    voices.find((v) => v.lang.startsWith('vi')) || null;

  if (viVoice) {
    window.speechSynthesis.cancel();
    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(vietnameseText);
      u.lang = 'vi-VN';
      u.voice = viVoice;
      u.rate = 0.85;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    });
  }

  // TTS server — dùng blob cache (prefetch), phát ngay nếu đã có
  const url = await getBlobUrl(vietnameseText);
  if (!url) return;

  stopVietnamese();                 // dừng audio từ cũ nếu còn
  return new Promise<void>((resolve) => {
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
}

/**
 * Phát âm tiếng Anh rồi tiếng Việt dùng Microsoft Edge TTS (giọng neural chất lượng cao).
 * Gọi qua API route /api/tts (server-side) → trả audio/mpeg → phát bằng Web Audio.
 * Giọng mặc định: vi-VN-HoaiMyNeural (nữ miền Nam).
 *
 * ⚠️  Lưu ý: @travisvn/edge-tts dùng WebSocket tới Microsoft, có thể chậm 20-30s
 *     trong môi trường local/VPN. Trên Vercel production thường nhanh hơn (~2-3s).
 *
 * @param englishText      Từ tiếng Anh
 * @param vietnameseText   Nghĩa tiếng Việt
 * @param viVoice          Giọng tiếng Việt (mặc định: vi-VN-HoaiMyNeural)
 */
export async function speakEdgeTTS(
  englishText: string,
  vietnameseText: string,
  viVoice = 'vi-VN-HoaiMyNeural'
): Promise<void> {
  if (typeof window === 'undefined') return;

  // Phát audio blob từ URL object, trả về Promise hoàn thành khi kết thúc
  const playAudio = (url: string): Promise<void> =>
    new Promise((resolve, reject) => {
      const audio = new Audio(url);
      audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
      audio.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Audio error')); };
      audio.play().catch(reject);
    });

  // Fetch audio từ API route Edge TTS
  const fetchAudio = async (text: string, voice: string): Promise<string> => {
    const params = new URLSearchParams({ text, voice });
    const res = await fetch(`/api/tts?${params}`);
    if (!res.ok) throw new Error(`TTS API error: ${res.status}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  };

  try {
    // Fetch song song cả 2 để giảm tổng thời gian chờ
    const [enUrl, viUrl] = await Promise.all([
      fetchAudio(englishText, 'en-US-AriaNeural'),
      fetchAudio(vietnameseText, viVoice),
    ]);

    // Phát tuần tự: Anh → nghỉ 400ms → Việt
    await playAudio(enUrl);
    await new Promise<void>((r) => setTimeout(r, 400));
    await playAudio(viUrl);
  } catch (e) {
    console.error('[speakEdgeTTS]', e);
  }
}

export interface UseLearnSessionResult {
  wordList: Vocab[];
  currentIndex: number;
  currentWord: Vocab | undefined;
  countdown: number;
  /** Tập hợp index đã từng hiển thị (bao gồm câu hiện tại), dùng để đánh dấu "đã xem" trên thanh điều hướng. */
  visitedIndices: Set<number>;
  /** True khi đang ở câu cuối cùng — không còn câu kế tiếp để chuyển tới. */
  isLastWord: boolean;
  /** Trả về true nếu lấy được danh sách từ và sẵn sàng chuyển sang view học. `selectedTopicId` là topicId hoặc 'all'. */
  startLearningSession: (userName: string, wordCount: number, selectedTopicId: string) => Promise<boolean>;
  nextWord: () => void;
  prevWord: () => void;
  /** Nhảy trực tiếp tới câu theo index (dùng cho thanh điều hướng câu hỏi). */
  goToIndex: (index: number) => void;
  stopCountdown: () => void;
}

/**
 * Hook quản lý phiên học flashcard: danh sách từ, chỉ số hiện tại, đếm ngược tự động next,
 * và phát âm từ khi hiển thị.
 * `currentView` được truyền vào để timer chỉ chạy khi đang ở view 'learn'.
 */
export function useLearnSession(ui: UiFeedback, currentView: AppView): UseLearnSessionResult {
  const [wordList, setWordList] = useState<Vocab[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [visitedIndices, setVisitedIndices] = useState<Set<number>>(new Set());

  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopCountdownRef = useRef(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  });

  const startLearningSession = async (userName: string, wordCount: number, selectedTopicId: string): Promise<boolean> => {
    const topicId = selectedTopicId === 'all' ? '' : selectedTopicId;
    ui.setLoading(true);
    ui.setLoadingMessage('Đang chuẩn bị bài học...');
    try {
      const data = await fetchLearnSession(userName, wordCount, topicId);
      if (!data.words || data.words.length === 0) {
        ui.showToast('Chưa có từ nào trong kho. Vui lòng thêm từ vựng.', 'info');
        return false;
      }
      setWordList(data.words);
      setCurrentIndex(0);
      setVisitedIndices(new Set([0]));
      // Prefetch sẵn nghĩa 3 từ đầu để phát ngay không chờ
      data.words.slice(0, 3).forEach((w) => prefetchVietnamese(w.vietnameseMeaning));
      return true;
    } catch {
      ui.showToast('Không thể bắt đầu học', 'error');
      return false;
    } finally {
      ui.setLoading(false);
    }
  };

  const isLastWord = wordList.length > 0 && currentIndex === wordList.length - 1;

  // Đánh dấu câu hiện tại là đã xem (phục vụ trạng thái hiển thị trên thanh điều hướng câu hỏi)
  useEffect(() => {
    if (wordList.length === 0) return;
    setVisitedIndices((prev) => {
      if (prev.has(currentIndex)) return prev;
      const next = new Set(prev);
      next.add(currentIndex);
      return next;
    });
  }, [currentIndex, wordList.length]);

  // Countdown timer: vẫn đếm ở MỌI từ (kể cả từ cuối). Khi hết giờ:
  // - từ chưa phải cuối → tự sang từ kế tiếp
  // - từ cuối → dừng countdown, không tự chuyển (chờ nút "Kết thúc")
  useEffect(() => {
    stopCountdownRef.current();
    if (currentView !== 'learn' || wordList.length === 0) return;

    let remaining = COUNTDOWN_SECONDS;
    setCountdown(remaining);

    countdownTimerRef.current = setInterval(() => {
      remaining--;
      setCountdown(Math.max(0, remaining));
      if (remaining <= 0) {
        stopCountdownRef.current();
        // Chỉ tự chuyển nếu chưa phải từ cuối
        setCurrentIndex((idx) => (idx < wordList.length - 1 ? idx + 1 : idx));
      }
    }, 1000);

    return () => stopCountdownRef.current();
  }, [currentIndex, currentView, wordList.length]);

  // Phát âm được xử lý ở LearnView theo chu kỳ — không phát ở đây nữa.

  const nextWord = useCallback(() => {
    if (wordList.length === 0) return;
    // Không quay vòng về câu đầu khi đang ở câu cuối — dừng tại đó, chờ hành động "Kết thúc".
    setCurrentIndex((idx) => Math.min(idx + 1, wordList.length - 1));
  }, [wordList.length]);

  const prevWord = useCallback(() => {
    setCurrentIndex((idx) => (idx > 0 ? idx - 1 : 0));
  }, []);

  const goToIndex = useCallback((index: number) => {
    setCurrentIndex((idx) => {
      if (index < 0 || index >= wordList.length) return idx;
      return index;
    });
  }, [wordList.length]);

  const stopCountdown = useCallback(() => stopCountdownRef.current(), []);

  return {
    wordList,
    currentIndex,
    currentWord: wordList[currentIndex],
    countdown,
    visitedIndices,
    isLastWord,
    startLearningSession,
    nextWord,
    prevWord,
    goToIndex,
    stopCountdown,
  };
}
