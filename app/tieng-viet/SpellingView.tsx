'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { parseVietnameseSpelling, type SyllableAnalysis, type SpellingResult } from '@/app/lib/vietnameseSpeller';

// ---------------------------------------------------------------------------
//  Dữ liệu từ mẫu gợi ý theo cấp độ
// ---------------------------------------------------------------------------
const SAMPLE_WORDS = {
  '1 từ (không dấu)': ['tu', 'ba', 'ca', 'em', 'be', 'co', 'me', 'bo'],
  '1 từ (có dấu)': ['tí', 'cá', 'mẹ', 'bà', 'gà', 'má', 'tà', 'cọ', 'mủ', 'quả'],
  '2 từ': ['tu tí', 'con mèo', 'quả cam', 'ba má', 'bông hoa', 'cô giáo'],
  '3 từ trở lên': ['bé đi học', 'bông hoa đẹp', 'con mèo đen', 'quả cam ngọt'],
};

// ---------------------------------------------------------------------------
//  TTS — đảm bảo voices đã load trước khi speak
// ---------------------------------------------------------------------------
function ensureVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { resolve([]); return; }
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) { resolve(voices); return; }
    // Chờ event voiceschanged (Chrome load async)
    const handler = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', handler);
    // Fallback 1.5s
    setTimeout(() => {
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(window.speechSynthesis.getVoices());
    }, 1500);
  });
}

async function speakVi(text: string, rate = 0.85): Promise<void> {
  if (typeof window === 'undefined') return;

  const voices = await ensureVoices();
  const vi = voices.find((v) => v.lang === 'vi-VN') ||
             voices.find((v) => v.lang === 'vi_VN') ||
             voices.find((v) => v.lang.startsWith('vi'));

  // ---- Có giọng tiếng Việt → dùng Web Speech API ----
  if (vi) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'vi-VN';
    u.voice = vi;
    u.rate = rate;
    return new Promise((resolve) => {
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    });
  }

  // ---- Không có giọng Việt → dùng Edge TTS API route ----
  try {
    // Chuyển rate (0.7-1.0) sang định dạng Edge TTS ("-30%" đến "+0%")
    const edgeRate = `${rate < 1.0 ? '-' : '+'}${Math.round(Math.abs(1 - rate) * 100)}%`;
    const params = new URLSearchParams({ text, voice: 'vi-VN-HoaiMyNeural', rate: edgeRate });
    const res = await fetch(`/api/tts?${params}`);
    if (!res.ok) throw new Error('TTS failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    return new Promise((resolve) => {
      const audio = new Audio(url);
      audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
      audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
      audio.play().catch(() => resolve());
    });
  } catch {
    // Last resort: thử Web Speech API dù không có giọng Việt
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'vi-VN';
      u.rate = rate;
      return new Promise((resolve) => {
        u.onend = () => resolve();
        u.onerror = () => resolve();
        window.speechSynthesis.speak(u);
      });
    }
  }
}

// ---------------------------------------------------------------------------
//  SyllableTag
// ---------------------------------------------------------------------------
function SyllableTag({ syl }: { syl: SyllableAnalysis }) {
  return (
    <div style={{
      display: 'inline-flex', gap: '4px', alignItems: 'center',
      background: 'rgba(255,255,255,0.15)', borderRadius: '8px',
      padding: '4px 10px', margin: '2px',
      backdropFilter: 'blur(4px)',
    }}>
      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#bee3f8' }}>
        {syl.onset || '∅'}
      </span>
      <span style={{ color: 'rgba(255,255,255,0.3)' }}>·</span>
      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#c6f6d5' }}>
        {syl.rhyme}
      </span>
      <span style={{ color: 'rgba(255,255,255,0.3)' }}>·</span>
      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fefcbf' }}>
        {syl.tone || 'ngang'}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  SpellPopup — popup full màn hình chỉ chứa từ cần đánh vần
// ---------------------------------------------------------------------------
function SpellPopup({ result, word, onClose }: {
  result: SpellingResult; word: string; onClose: () => void;
}) {
  const [activeStep, setActiveStep] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.85);
  const stopRef = useRef(false);
  const speedRef = useRef(0.85);

  // Luôn dùng speedRef mới nhất trong async loop
  useEffect(() => { speedRef.current = speed; }, [speed]);

  const play = useCallback(async () => {
    stopRef.current = false;
    setIsPlaying(true);
    for (let i = 0; i < result.steps.length; i++) {
      if (stopRef.current) break;
      setActiveStep(i);
      await speakVi(result.steps[i], speedRef.current);
      if (stopRef.current) break;
      await new Promise<void>((r) => setTimeout(r, 300));
    }
    setActiveStep(-1);
    setIsPlaying(false);
  }, [result.steps]);

  // Auto-play khi mở
  useEffect(() => {
    // Delay nhỏ để voices sẵn sàng
    const t = setTimeout(() => play(), 300);
    return () => {
      clearTimeout(t);
      stopRef.current = true;
      window.speechSynthesis?.cancel();
    };
  }, [play]);

  const handleStop = () => {
    stopRef.current = true;
    window.speechSynthesis?.cancel();
    setActiveStep(-1);
    setIsPlaying(false);
  };

  const handleReplay = () => { handleStop(); setTimeout(() => play(), 100); };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 300,
      background: 'linear-gradient(160deg, #2d3748 0%, #1a202c 50%, #2d1b69 100%)',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
      animation: 'spellIn 0.3s cubic-bezier(0.34,1.56,0.64,1)',
    }}>
      <style>{`
        @keyframes spellIn {
          from { opacity: 0; transform: scale(0.92); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes chipPop {
          from { transform: scale(1); }
          to { transform: scale(1.12); }
        }
      `}</style>

      {/* Nút đóng góc phải */}
      <button
        onClick={onClose}
        style={{
          position: 'absolute', top: '16px', right: '16px',
          background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: '50%', width: '44px', height: '44px',
          cursor: 'pointer', fontSize: '1.1rem', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 10,
        }}
      >✕</button>

      {/* Nội dung căn giữa */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '20px', gap: '20px', overflow: 'hidden',
      }}>
        {/* Từ cần đánh vần — to, nổi bật */}
        <div style={{
          fontSize: 'clamp(2.5rem, 10vw, 5rem)',
          fontWeight: 800, color: '#fff', textAlign: 'center',
          fontFamily: '"Segoe UI", "Noto Sans", system-ui, sans-serif',
          textShadow: '0 4px 30px rgba(102,126,234,0.5)',
          lineHeight: 1.2,
        }}>
          {word}
        </div>

        {/* Phân tích âm tiết */}
        {result.syllables.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }}>
            {result.syllables.map((syl, i) => (
              <SyllableTag key={i} syl={syl} />
            ))}
          </div>
        )}

        {/* Nhịp đánh vần — chips karaoke */}
        <div style={{
          display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
          gap: '6px', maxWidth: '600px',
          padding: '16px',
        }}>
          {result.steps.map((step, i) => {
            const active = activeStep === i;
            return (
              <div key={i} style={{
                display: 'inline-block',
                background: active
                  ? 'linear-gradient(135deg, #667eea, #764ba2)'
                  : 'rgba(255,255,255,0.08)',
                color: active ? '#fff' : 'rgba(255,255,255,0.6)',
                borderRadius: '24px',
                padding: active ? '12px 24px' : '10px 18px',
                fontSize: active ? 'clamp(1.2rem, 4vw, 1.6rem)' : 'clamp(0.95rem, 3vw, 1.2rem)',
                fontWeight: 700,
                transition: 'all 0.3s cubic-bezier(0.34,1.56,0.64,1)',
                transform: active ? 'scale(1.12)' : 'scale(1)',
                boxShadow: active ? '0 6px 24px rgba(102,126,234,0.6)' : 'none',
                whiteSpace: 'nowrap',
                fontFamily: '"Segoe UI", "Noto Sans", system-ui, sans-serif',
                border: active ? 'none' : '1px solid rgba(255,255,255,0.08)',
              }}>
                {step}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer: điều khiển */}
      <div style={{
        flexShrink: 0, padding: '16px 20px',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: '12px', flexWrap: 'wrap',
      }}>
        {/* Nút phát/dừng */}
        {isPlaying ? (
          <button
            onClick={handleStop}
            style={{
              background: '#c53030', color: '#fff', border: 'none',
              borderRadius: '50px', padding: '12px 28px',
              fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
              minHeight: '44px',
            }}
          >⏹ Dừng</button>
        ) : (
          <button
            onClick={handleReplay}
            style={{
              background: 'linear-gradient(135deg, #667eea, #764ba2)',
              color: '#fff', border: 'none',
              borderRadius: '50px', padding: '12px 28px',
              fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
              minHeight: '44px',
              boxShadow: '0 4px 16px rgba(102,126,234,0.4)',
            }}
          >🔊 Nghe đánh vần</button>
        )}

        {/* Tốc độ */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)', fontWeight: 600 }}>Tốc độ:</span>
          {[
            { label: 'Chậm', value: 0.7 },
            { label: 'Vừa', value: 0.85 },
            { label: 'Nhanh', value: 1.0 },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSpeed(opt.value)}
              style={{
                background: speed === opt.value ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)',
                color: speed === opt.value ? '#fff' : 'rgba(255,255,255,0.5)',
                border: `1px solid ${speed === opt.value ? 'rgba(102,126,234,0.5)' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: '8px',
                padding: '6px 12px', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 600,
                minHeight: '36px',
              }}
            >{opt.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  SpellingView — màn hình nhập liệu + từ mẫu
// ---------------------------------------------------------------------------
export function SpellingView({ onClose }: { onClose: () => void }) {
  const [input, setInput] = useState('');
  const [spellResult, setSpellResult] = useState<{ result: SpellingResult; word: string } | null>(null);

  const handleSpell = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const result = parseVietnameseSpelling(trimmed);
    setSpellResult({ result, word: trimmed });
  };

  const handleSampleWord = (word: string) => {
    setInput(word);
    const result = parseVietnameseSpelling(word);
    setSpellResult({ result, word });
  };

  const handleClear = () => {
    setInput('');
    setSpellResult(null);
    window.speechSynthesis?.cancel();
  };

  // Preload voices khi mở
  useEffect(() => {
    ensureVoices();
  }, []);

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: '#fff',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 20px', borderBottom: '1px solid #f0f0f0', flexShrink: 0,
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#2d3748' }}>
            📝 Học đánh vần
          </h2>
          <p style={{ margin: 0, fontSize: '0.78rem', color: '#a0aec0' }}>
            Nhập từ hoặc chọn từ mẫu để nghe đánh vần
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            background: '#f7fafc', border: '2px solid #e2e8f0', borderRadius: '50%',
            width: '40px', height: '40px', cursor: 'pointer',
            fontSize: '1.1rem', color: '#718096',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}
        >✕</button>
      </div>

      {/* Vùng cuộn */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        {/* Ô nhập liệu */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSpell()}
            placeholder="Nhập từ tiếng Việt có dấu..."
            style={{
              flex: 1, border: '2px solid #e2e8f0', borderRadius: '12px',
              padding: '12px 16px', fontSize: '18px', outline: 'none',
              fontFamily: '"Segoe UI", "Noto Sans", system-ui, sans-serif',
            }}
          />
          <button
            onClick={handleSpell}
            style={{
              background: 'linear-gradient(135deg, #667eea, #764ba2)',
              color: '#fff', border: 'none', borderRadius: '12px',
              padding: '0 20px', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer',
              whiteSpace: 'nowrap', minHeight: '48px',
            }}
          >Đánh vần</button>
          <button
            onClick={handleClear}
            style={{
              background: '#f7fafc', border: '2px solid #e2e8f0', borderRadius: '12px',
              padding: '0 16px', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
              color: '#718096', minHeight: '48px',
            }}
          >Xóa</button>
        </div>

        {/* Từ mẫu gợi ý */}
        {Object.entries(SAMPLE_WORDS).map(([category, words]) => (
          <div key={category} style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#718096', marginBottom: '6px' }}>
              {category}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {words.map((w) => (
                <button
                  key={w}
                  onClick={() => handleSampleWord(w)}
                  style={{
                    background: input === w ? '#ebf4ff' : '#f7fafc',
                    border: `1px solid ${input === w ? '#667eea' : '#e2e8f0'}`,
                    borderRadius: '8px',
                    padding: '6px 14px',
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    color: '#4a5568',
                    fontFamily: '"Segoe UI", "Noto Sans", system-ui, sans-serif',
                    fontWeight: 600,
                  }}
                >{w}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Popup đánh vần */}
      {spellResult && (
        <SpellPopup
          result={spellResult.result}
          word={spellResult.word}
          onClose={() => { setSpellResult(null); window.speechSynthesis?.cancel(); }}
        />
      )}
    </div>
  );
}
