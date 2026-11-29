'use client';

import { useState } from 'react';
import { AlphabetModal } from './AlphabetModal';

export interface UserSelectionViewProps {
  active: boolean;
  onStart: () => void;
}

interface IndexHex {
  name: string;
  subtitle: string;
  gradient: string;
  onClick: () => void;
}

/** View 1: màn hình chào dạng tổ ong — chọn nội dung học. */
export function UserSelectionView({ active, onStart }: UserSelectionViewProps) {
  const [showAlphabet, setShowAlphabet] = useState(false);

  const items: IndexHex[] = [
    {
      name: 'Tiếng Anh',
      subtitle: 'Học từ vựng',
      gradient: 'linear-gradient(135deg, #667eea, #764ba2)',
      onClick: onStart,
    },
    {
      name: 'Bảng chữ cái',
      subtitle: 'Tiếng Việt',
      gradient: 'linear-gradient(135deg, #f093fb, #f5576c)',
      onClick: () => setShowAlphabet(true),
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

        {/* Lưới tổ ong — dùng chung style topic-hex với Dashboard */}
        <div className="topic-hex-grid index-hex-grid">
          <div className="topic-hex-row">
            {items.map((item, i) => (
              <button
                key={item.name}
                className="topic-hex"
                style={{ animationDelay: `${i * 80}ms` }}
                onClick={item.onClick}
              >
                <div className="topic-hex-inner" style={{ background: item.gradient }}>
                  <span className="topic-hex-name">{item.name}</span>
                  <span className="topic-hex-count">{item.subtitle}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {showAlphabet && <AlphabetModal onClose={() => setShowAlphabet(false)} />}
    </section>
  );
}
