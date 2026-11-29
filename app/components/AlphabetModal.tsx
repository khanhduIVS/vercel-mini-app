'use client';

import { useEffect, useState, useRef, useCallback } from 'react';

interface AlphabetItem {
  letter: string;   // chữ hoa
  lower: string;    // chữ thường
  name: string;     // tên gọi (ipa) — dùng để phát âm
  wordType: string;
}

const HEX_GRADIENTS = [
  'linear-gradient(135deg, #667eea, #764ba2)',
  'linear-gradient(135deg, #f093fb, #f5576c)',
  'linear-gradient(135deg, #43e97b, #38f9d7)',
  'linear-gradient(135deg, #fa709a, #fee140)',
  'linear-gradient(135deg, #4facfe, #00f2fe)',
  'linear-gradient(135deg, #a18cd1, #fbc2eb)',
  'linear-gradient(135deg, #f6d365, #fda085)',
  'linear-gradient(135deg, #30cfd0, #330867)',
];

// Màu nền cho popup chi tiết
const BG = ['#ebf4ff','#f0fff4','#faf5ff','#fffaf0','#fff5f5','#e6fffa','#ebf8ff','#fefce8'];
const TX = ['#2b6cb0','#276749','#6b46c1','#c05621','#c53030','#276749','#2c7a7b','#92400e'];

// ---------------------------------------------------------------------------
//  Phát âm tiếng Việt qua Google TTS (giống thẻ học tiếng Anh)
// ---------------------------------------------------------------------------
let currentAudio: HTMLAudioElement | null = null;

function speakVi(text: string) {
  if (typeof window === 'undefined' || !text) return;
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  const params = new URLSearchParams({ text, lang: 'vi' });
  const audio = new Audio(`/api/tts?${params}`);
  currentAudio = audio;
  audio.play().catch(() => {});
}

// ---------------------------------------------------------------------------
//  AlphabetModal — popup danh sách chữ cái dạng tổ ong (load từ DB)
// ---------------------------------------------------------------------------
export function AlphabetModal({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<AlphabetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const activeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Click chữ: phát âm + phóng to tạm thời
  const handleClick = (item: AlphabetItem, idx: number) => {
    speakVi(item.name);
    setActiveIdx(idx);
    if (activeTimer.current) clearTimeout(activeTimer.current);
    activeTimer.current = setTimeout(() => setActiveIdx(null), 800);
  };

  const gridRef = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(4);
  const [hexW, setHexW] = useState(90);

  // Load bảng chữ cái từ API
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/alphabet');
        const data = await res.json();
        setItems(Array.isArray(data) ? data : []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
        setTimeout(() => setVisible(true), 50);
      }
    })();
  }, []);

  // Tính số cột động theo chiều rộng
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const calc = () => {
      const w = el.clientWidth;
      const cols = Math.max(3, Math.min(6, Math.round(w / 90)));
      const gap = 2;
      setPerRow(cols);
      setHexW(Math.floor((w - gap * cols) / cols));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  // ESC: đóng modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Chia hàng tổ ong: hàng chẵn perRow ô, hàng lẻ perRow-1 ô
  const rows: { items: { item: AlphabetItem; idx: number }[]; offset: boolean }[] = [];
  let i = 0, even = true;
  const indexed = items.map((item, idx) => ({ item, idx }));
  while (i < indexed.length) {
    const take = even ? perRow : perRow - 1;
    rows.push({ items: indexed.slice(i, i + take), offset: !even });
    i += take;
    even = !even;
  }

  return (
    <>
      <style>{`
        @keyframes spellIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
        @keyframes hexPulse {
          0%   { transform: scale(1); }
          40%  { transform: scale(1.28); }
          100% { transform: scale(1.18); }
        }
        .topic-hex.hex-speaking {
          animation: hexPulse 0.3s ease forwards !important;
          z-index: 5;
        }
        .topic-hex.hex-speaking .topic-hex-inner {
          box-shadow: 0 8px 28px rgba(0,0,0,0.35);
          filter: brightness(1.12);
        }
      `}</style>

      <div className="overlay active" style={{ zIndex: 250 }}>
        <div className="modal" style={{ maxWidth: '640px', height: 'calc(100dvh - 32px)', display: 'flex', flexDirection: 'column' }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 20px', borderBottom: '1px solid #f0f0f0', flexShrink: 0,
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#2d3748' }}>
                🇻🇳 Bảng chữ cái tiếng Việt
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#a0aec0' }}>
                Nhấn vào chữ để nghe phát âm
              </p>
            </div>
            <button onClick={onClose} style={{
              background: '#f7fafc', border: '2px solid #e2e8f0', borderRadius: '50%',
              width: '40px', height: '40px', cursor: 'pointer', fontSize: '1.1rem', color: '#718096',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>✕</button>
          </div>

          {/* Lưới tổ ong */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#a0aec0' }}>Đang tải...</div>
            ) : (
              <div
                className="topic-hex-grid"
                ref={gridRef}
                style={{ ['--hex-w' as string]: `${hexW}px` }}
              >
                {rows.map((row, rowIdx) => (
                  <div key={rowIdx} className={`topic-hex-row ${row.offset ? 'offset' : ''}`}>
                    {row.items.map(({ item, idx }) => {
                      const isActive = activeIdx === idx;
                      return (
                        <button
                          key={item.letter + idx}
                          className={`topic-hex ${isActive ? 'hex-speaking' : ''}`}
                          style={{ animationDelay: `${idx * 30}ms`, opacity: visible ? undefined : 0 }}
                          onClick={() => handleClick(item, idx)}
                        >
                          <div className="topic-hex-inner" style={{ background: HEX_GRADIENTS[idx % HEX_GRADIENTS.length] }}>
                            <span style={{ fontSize: 'clamp(1.5rem, 6vw, 2rem)', fontWeight: 800, lineHeight: 1, fontFamily: '"Segoe UI","Noto Sans",system-ui,sans-serif' }}>
                              {item.letter}
                            </span>
                            <span style={{ fontSize: 'clamp(0.95rem, 4vw, 1.3rem)', fontWeight: 600, opacity: 0.8, lineHeight: 1, fontFamily: '"Segoe UI","Noto Sans",system-ui,sans-serif' }}>
                              {item.lower}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

    </>
  );
}
