'use client';

import { useEffect, useState, useRef } from 'react';
import type { UserStats, Topic } from '@/lib/types';

/** Format số có dấu phẩy ngăn cách hàng nghìn: 3498 → 3,498 */
const fmt = (n: number) => n.toLocaleString('en-US');

// Màu gradient xoay vòng cho các hex chủ đề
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

export interface DashboardViewProps {
  active: boolean;
  currentUser: string;
  stats: UserStats | null;
  topics: Topic[];
  selectedTopic: string;
  setSelectedTopic: (topicId: string) => void;
  wordCount: number;
  setWordCount: (count: number) => void;
  onLogout: () => void;
  onStartLearningSession: () => void;
  onRefreshDashboard: () => void;
}

/** View 2: chọn chủ đề (tổ ong) → popup chọn số từ → học. */
export function DashboardView({
  active, currentUser, stats, topics,
  selectedTopic, setSelectedTopic, wordCount, setWordCount,
  onLogout, onStartLearningSession, onRefreshDashboard,
}: DashboardViewProps) {
  const pct = stats?.progressPercentage ?? 0;

  // Chủ đề đang chọn để mở popup số từ (null = chưa chọn)
  const [pickedTopic, setPickedTopic] = useState<{ topicId: string; name: string; count: number } | null>(null);

  // Số hex/hàng chẵn — tính động theo chiều rộng vùng lưới
  const gridRef = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(3);

  const [hexW, setHexW] = useState(100);

  useEffect(() => {
    if (!active) return;
    const el = gridRef.current;
    if (!el) return;
    const calc = () => {
      const w = el.clientWidth;
      // Chọn số cột sao cho hex rộng ~90-110px, rồi tính hex width lấp đầy full chiều rộng
      const cols = Math.max(3, Math.min(5, Math.round(w / 100)));
      // trừ khe 2px mỗi ô: hexW = (w - khe) / cols
      const gap = 2;
      const computed = Math.floor((w - gap * cols) / cols);
      setPerRow(cols);
      setHexW(computed);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  // Nhấn ESC: đóng popup số từ trước, nếu không có thì về trang chủ
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pickedTopic) setPickedTopic(null);
      else onLogout();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onLogout, pickedTopic]);

  const totalAvailable = stats?.totalAvailable ?? 0;

  // Gom "Tất cả" + các chủ đề thành 1 danh sách, rồi chia hàng
  const hexItems = [
    { topicId: 'all', name: '✨ Tất cả', count: totalAvailable, gradient: 'linear-gradient(135deg, #2d3748, #4a5568)' },
    ...topics.map((t, i) => ({
      topicId: t.topicId,
      name: t.name,
      count: t.wordCount,
      gradient: HEX_GRADIENTS[i % HEX_GRADIENTS.length],
    })),
  ];
  // Honeycomb xen kẽ: hàng chẵn C ô, hàng lẻ C-1 ô.
  // Hàng lẻ (C-1 ô) nằm khít vào khe của hàng chẵn phía trên.
  const C = perRow;
  const hexRows: { items: typeof hexItems; offset: boolean }[] = [];
  let idx = 0;
  let even = true;
  while (idx < hexItems.length) {
    const take = even ? C : C - 1;
    hexRows.push({ items: hexItems.slice(idx, idx + take), offset: !even });
    idx += take;
    even = !even;
  }

  // Mở popup chọn số từ cho 1 chủ đề
  const openTopic = (topicId: string, name: string, count: number) => {
    setSelectedTopic(topicId);
    setPickedTopic({ topicId, name, count });
  };

  // Bắt đầu học với số từ đã chọn
  const handleStart = () => {
    setPickedTopic(null);
    onStartLearningSession();
  };

  return (
    <section className={`view-fullscreen view-popup ${active ? 'active' : ''}`}>
      <div className="fullscreen-card dash-popup-card">

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 20px 10px', flexShrink: 0, borderBottom: '1px solid #f0f0f0',
        }}>
          <h2 className="dash-username">📚 Chọn chủ đề</h2>
          <button
            className="btn btn-secondary"
            style={{ padding: '8px 16px', fontSize: '0.85rem', minHeight: '44px' }}
            onClick={onLogout}
          >
            ← Trang chủ
          </button>
        </div>

        {/* Vùng cuộn */}
        <div className="fullscreen-scroll">
          {/* Progress bar nhỏ gọn */}
          <div className="dash-progress-wrap" style={{ marginTop: '12px', marginBottom: '20px' }}>
            <div className="dash-progress-label">
              <span>Tiến độ học</span>
              <strong>{pct}% · {fmt(stats?.totalLearned ?? 0)}/{fmt(totalAvailable)} từ</strong>
            </div>
            <div className="dash-progress-bar">
              <div className="dash-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Lưới tổ ong chủ đề — hàng chẵn C ô, hàng lẻ C-1 ô thụt khe */}
          <div
            className="topic-hex-grid"
            ref={gridRef}
            style={{ ['--hex-w' as string]: `${hexW}px` }}
          >
            {hexRows.map((row, rowIdx) => (
              <div
                key={rowIdx}
                className={`topic-hex-row ${row.offset ? 'offset' : ''}`}
              >
                {row.items.map((item, i) => (
                  <button
                    key={item.topicId}
                    className="topic-hex"
                    style={{ animationDelay: `${(rowIdx * perRow + i) * 50}ms` }}
                    onClick={() => openTopic(item.topicId, item.name, item.count)}
                  >
                    <div className="topic-hex-inner" style={{ background: item.gradient }}>
                      <span className="topic-hex-name">{item.name}</span>
                      <span className="topic-hex-count">{fmt(item.count)} từ</span>
                    </div>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Popup chọn số từ */}
      {pickedTopic && (
        <div className="overlay active" style={{ zIndex: 200 }} onClick={() => setPickedTopic(null)}>
          <div className="modal" style={{ maxWidth: '360px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll">
              <div className="row-between">
                <h3 style={{ margin: 0 }}>🎯 {pickedTopic.name}</h3>
                <button className="btn btn-secondary" onClick={() => setPickedTopic(null)}>✕</button>
              </div>

              <p className="text-muted mt-16" style={{ margin: '12px 0' }}>
                Chủ đề có <strong>{fmt(pickedTopic.count)}</strong> từ. Chọn số từ muốn học:
              </p>

              {/* Lưới số lượng */}
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px',
              }}>
                {[5, 10, 15, 20, 25, 30, 40, 50, 100].map((n) => {
                  const picked = wordCount === n;
                  return (
                    <button
                      key={n}
                      onClick={() => setWordCount(n)}
                      style={{
                        padding: '12px', borderRadius: '10px',
                        border: `2px solid ${picked ? 'var(--primary-start)' : '#e2e8f0'}`,
                        background: picked ? 'var(--primary-start)' : '#fff',
                        color: picked ? '#fff' : '#4a5568',
                        fontWeight: 700, fontSize: '1rem', cursor: 'pointer',
                        minHeight: '48px',
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>

              <button
                className="btn btn-primary btn-block mt-16"
                style={{ marginTop: '16px' }}
                onClick={handleStart}
              >
                🎯 Học {wordCount} từ
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
