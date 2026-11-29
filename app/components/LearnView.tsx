'use client';

import { useState, useEffect, useRef } from 'react';
import type { Vocab } from '@/lib/types';
import { speak, speakSlow, speakWithVietnamese, prefetchVietnamese, stopVietnamese } from '@/app/hooks/useLearnSession';
import { WORD_TYPE_MAP, parseWordTypeCodes, filterKnownWordTypeCodes } from '@/app/lib/wordTypes';

// ---------------------------------------------------------------------------
//  Chu kỳ phát âm cho 1 từ:
// ---------------------------------------------------------------------------
//  Chu kỳ phát âm cho 1 từ:
//    1s chờ → EN bình thường → 2s → EN chậm → 1s  (tổng ~4s / chu kỳ)
//  Số chu kỳ = Math.floor(countdown / 5), tối thiểu 1.
//  Khi wordId thay đổi: clearTimeout ngay + cancel speechSynthesis tức thì.
// ---------------------------------------------------------------------------
//  Chu kỳ đọc 1 từ: nghỉ 0.5s → Anh thường → Anh chậm → nghĩa Việt → nghỉ 1s
//  Đọc xong 1 vòng rồi gọi onDone() để tự chuyển sang từ kế tiếp.
// ---------------------------------------------------------------------------
function useSpeakCycle(word: Vocab | undefined, active: boolean, onDone: () => void) {
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const cancelAll = () => {
    cancelRef.current = true;
    if (timeoutIdRef.current !== null) {
      clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    stopVietnamese();
  };

  useEffect(() => {
    if (!active || !word) return;

    cancelRef.current = false;
    const en = word.englishWord;
    const vi = word.vietnameseMeaning;

    const delay = (ms: number): Promise<void> =>
      new Promise((resolve, reject) => {
        if (cancelRef.current) { reject(); return; }
        const id = setTimeout(() => {
          timeoutIdRef.current = null;
          if (cancelRef.current) reject();
          else resolve();
        }, ms);
        timeoutIdRef.current = id;
      });

    const speakEnAndWait = (fn: () => void): Promise<void> =>
      new Promise((resolve) => {
        if (cancelRef.current) { resolve(); return; }
        fn();
        const check = () => {
          if (cancelRef.current || !window.speechSynthesis?.speaking) resolve();
          else { timeoutIdRef.current = setTimeout(check, 150); }
        };
        timeoutIdRef.current = setTimeout(check, 200);
      });

    const runOnce = async () => {
      try {
        await delay(500);
        await speakEnAndWait(() => speak(en));        // 1. tiếng Anh thường
        await delay(400);
        await speakEnAndWait(() => speakSlow(en));    // 2. tiếng Anh chậm
        await delay(400);
        await speakWithVietnamese(en, vi);            // 3. nghĩa tiếng Việt
        await delay(1000);                            // nghỉ 1s
        if (!cancelRef.current) onDoneRef.current();  // → tự chuyển từ kế tiếp
      } catch {
        // bị cancel — dừng im lặng
      }
    };

    const startId = setTimeout(runOnce, 50);
    timeoutIdRef.current = startId;

    return () => cancelAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.wordId, active]);
}

// ---------------------------------------------------------------------------
//  WordMeta: loại từ + IPA + nút phát âm
// ---------------------------------------------------------------------------
function WordMeta({ wordType, ipa, onSpeak, onSpeakSlow }: {
  wordType: string;
  ipa: string;
  onSpeak: () => void;
  onSpeakSlow: () => void;
}) {
  const codes = filterKnownWordTypeCodes(parseWordTypeCodes(wordType));
  const desc = codes.map((c) => WORD_TYPE_MAP[c]).filter(Boolean).join(', ');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
      {wordType && (
        <div className="learn-meta">
          <span className="word-type">{wordType}</span>
          {desc && <span className="word-type-desc">({desc})</span>}
        </div>
      )}
      <div className="learn-meta">
        {ipa && <span className="word-ipa" style={{ marginTop: 0 }}>{ipa}</span>}
        <button className="learn-speak-btn" onClick={onSpeak} title="Phát âm tiếng Anh">🔊</button>
        <button className="learn-speak-btn learn-speak-slow-btn" onClick={onSpeakSlow} title="Phát âm tiếng Anh (chậm)">🐢</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  LearnView
// ---------------------------------------------------------------------------
export interface LearnViewProps {
  active: boolean;
  currentWord: Vocab | undefined;
  /** Nghĩa tiếng Việt của các từ sắp tới — dùng prefetch TTS trước. */
  upcomingVietnamese: string[];
  currentIndex: number;
  totalWords: number;
  countdown: number;
  visitedIndices: Set<number>;
  isLastWord: boolean;
  onBackToDashboard: () => void;
  onPrevWord: () => void;
  onNextWord: () => void;
  onGoToIndex: (index: number) => void;
}

export function LearnView({
  active, currentWord, upcomingVietnamese, currentIndex, totalWords, countdown,
  visitedIndices, isLastWord,
  onBackToDashboard, onPrevWord, onNextWord, onGoToIndex,
}: LearnViewProps) {
  const [imageErrorWordId, setImageErrorWordId] = useState<string | null>(null);
  const hasImage = !!currentWord?.imageUrl && currentWord.wordId !== imageErrorWordId;

  // Chu kỳ phát âm tự động — đọc xong 1 vòng thì tự sang từ kế tiếp
  // (từ cuối thì dừng, không chuyển nữa)
  useSpeakCycle(currentWord, active, () => {
    if (!isLastWord) onNextWord();
  });

  // ---- Swipe trái/phải để chuyển từ ----
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    // Chỉ nhận vuốt ngang rõ ràng (ngang > dọc, > 50px)
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) {
      // vuốt sang trái → từ kế tiếp
      if (!isLastWord) onNextWord();
    } else {
      // vuốt sang phải → từ trước
      if (currentIndex > 0) onPrevWord();
    }
  };

  // Prefetch nghĩa tiếng Việt của các từ sắp tới (nạp sẵn blob cache)
  useEffect(() => {
    if (!active) return;
    upcomingVietnamese.forEach((vi) => prefetchVietnamese(vi));
  }, [active, upcomingVietnamese]);

  // Phím mũi tên trái/phải (desktop) tương đương vuốt
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && currentIndex > 0) onPrevWord();
      else if (e.key === 'ArrowRight' && !isLastWord) onNextWord();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, currentIndex, isLastWord, onPrevWord, onNextWord]);

  // ---- Thanh số từ với phân trang kiểu ... ----
  function buildNavItems(total: number, current: number): (number | '...')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const around = new Set(
      [0, total - 1, current - 1, current, current + 1].filter(i => i >= 0 && i < total)
    );
    const items: (number | '...')[] = [];
    let prev = -1;
    for (const i of Array.from(around).sort((a, b) => a - b)) {
      if (prev !== -1 && i - prev > 1) items.push('...');
      items.push(i);
      prev = i;
    }
    return items;
  }

  const navItems = buildNavItems(totalWords, currentIndex);

  function handleDots(itemIndex: number) {
    const left  = navItems[itemIndex - 1];
    const right = navItems[itemIndex + 1];
    if (typeof left === 'number' && typeof right === 'number') {
      onGoToIndex(Math.min(Math.max(Math.round((left + right) / 2), 0), totalWords - 1));
    }
  }

  return (
    <div className={`overlay learn-overlay ${active ? 'active' : ''}`}>
      <div className="learn-card">

        {/* Header */}
        <div className="learn-header">
          <span className="badge">Từ {currentIndex + 1}/{totalWords}</span>
          <button
            className="btn btn-secondary"
            style={{ padding: '7px 14px', fontSize: '0.85rem' }}
            onClick={onBackToDashboard}
          >
            ← Quay lại
          </button>
        </div>

        {/* Thanh số từ */}
        {totalWords > 0 && (
          <div className="learn-nav" style={{ justifyContent: 'center' }}>
            {navItems.map((item, idx) =>
              item === '...' ? (
                <button
                  key={`dots-${idx}`}
                  type="button"
                  className="question-nav-item question-nav-dots"
                  onClick={() => handleDots(idx)}
                  title="Nhảy tới"
                >
                  ···
                </button>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={[
                    'question-nav-item',
                    item === currentIndex ? 'current' : visitedIndices.has(item) ? 'visited' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => onGoToIndex(item)}
                  title={`Từ số ${item + 1}`}
                >
                  {item + 1}
                </button>
              )
            )}
          </div>
        )}

        {/* Nội dung thẻ từ — vuốt trái/phải để chuyển từ */}
        {currentWord && (
          <div className="learn-body" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            {currentWord.topic && (
              <div className="learn-topic">📂 {currentWord.topic}</div>
            )}

            <div className="learn-image-frame">
              {hasImage ? (
                <img
                  key={currentWord.wordId}
                  src={currentWord.imageUrl}
                  alt={currentWord.englishWord}
                  onError={() => setImageErrorWordId(currentWord.wordId)}
                />
              ) : (
                <div className="learn-image-placeholder">
                  <span className="icon">🖼️</span>
                  <span>No image</span>
                </div>
              )}
            </div>

            <div className="learn-word-en">{currentWord.englishWord}</div>

            <WordMeta
              wordType={currentWord.wordType}
              ipa={currentWord.ipa}
              onSpeak={() => speak(currentWord.englishWord)}
              onSpeakSlow={() => speakSlow(currentWord.englishWord)}
            />

            <div className="learn-divider" />

            <div className="learn-word-vi">{currentWord.vietnameseMeaning}</div>

            {/* Nút phát âm tiếng Việt — nằm dưới nghĩa */}
            <button
              className="learn-speak-btn learn-speak-both-btn"
              style={{ marginTop: '8px' }}
              onClick={() => speakWithVietnamese(currentWord.englishWord, currentWord.vietnameseMeaning)}
              title="Phát âm nghĩa tiếng Việt"
            >
              🔊🇻🇳
            </button>
          </div>
        )}

        {/* Footer: gợi ý vuốt + nút Kết thúc ở từ cuối */}
        <div className="learn-footer" style={{ gridTemplateColumns: '1fr' }}>
          {isLastWord ? (
            <button className="btn btn-primary" onClick={onBackToDashboard}>✓ Kết thúc</button>
          ) : (
            <div style={{
              textAlign: 'center', color: '#a0aec0', fontSize: '0.82rem',
              padding: '4px', userSelect: 'none',
            }}>
              👈 Vuốt sang trái/phải để chuyển từ 👉
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
