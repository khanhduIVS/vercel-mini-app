'use client';

import { useRouter } from 'next/navigation';

export interface UserSelectionViewProps {
  active: boolean;
  onStart: () => void;
}

interface HexItem {
  icon: string;
  title: string;
  subtitle: string;
  gradient: string;
  onClick: () => void;
}

// ---------------------------------------------------------------------------
//  Thẻ lục giác (hexagon)
// ---------------------------------------------------------------------------
function HexCard({ item, delay }: { item: HexItem; delay: number }) {
  return (
    <button
      onClick={item.onClick}
      className="hex-card"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="hex-inner" style={{ background: item.gradient }}>
        <div className="hex-content">
          <span className="hex-icon">{item.icon}</span>
          <span className="hex-title">{item.title}</span>
          <span className="hex-subtitle">{item.subtitle}</span>
        </div>
      </div>
    </button>
  );
}

/** View 1: màn hình chào dạng tổ ong — 3 lựa chọn học. */
export function UserSelectionView({ active, onStart }: UserSelectionViewProps) {
  const router = useRouter();

  const items: HexItem[] = [
    {
      icon: '🇬🇧',
      title: 'Tiếng Anh',
      subtitle: 'Học từ vựng',
      gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      onClick: onStart,
    },
    {
      icon: '🇻🇳',
      title: 'Bảng chữ cái',
      subtitle: 'Tiếng Việt',
      gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      onClick: () => router.push('/tieng-viet'),
    },
    {
      icon: '📝',
      title: 'Đánh vần',
      subtitle: 'Tiếng Việt',
      gradient: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
      onClick: () => router.push('/tieng-viet?mode=spell'),
    },
  ];

  return (
    <section className={`view-fullscreen ${active ? 'active' : ''}`}>
      <div className="index-wrap">
        {/* Tiêu đề */}
        <div className="index-header">
          <div className="index-logo">📚</div>
          <h1 className="index-title">Bé học cùng vui</h1>
          <p className="index-subtitle">Chọn nội dung muốn học</p>
        </div>

        {/* Lưới tổ ong */}
        <div className="hex-grid">
          {items.map((item, i) => (
            <HexCard key={item.title} item={item} delay={i * 120} />
          ))}
        </div>
      </div>
    </section>
  );
}
