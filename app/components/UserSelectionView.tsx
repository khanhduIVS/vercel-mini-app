'use client';

export interface UserSelectionViewProps {
  active: boolean;
  onStart: () => void;
}

/** View 1: màn hình chào — nút vào học từ vựng tiếng Anh. */
export function UserSelectionView({ active, onStart }: UserSelectionViewProps) {
  return (
    <section className={`view-fullscreen ${active ? 'active' : ''}`}>
      <div className="index-wrap">
        {/* Tiêu đề */}
        <div className="index-header">
          <div className="index-logo">📚</div>
          <h1 className="index-title">Bé học cùng vui</h1>
          <p className="index-subtitle">Học từ vựng tiếng Anh</p>
        </div>

        {/* Khối học */}
        <div className="hex-grid">
          <button onClick={onStart} className="hex-card" style={{ animationDelay: '0ms' }}>
            <div className="hex-inner" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
              <div className="hex-content">
                <span className="hex-icon">🇬🇧</span>
                <span className="hex-title">Tiếng Anh</span>
                <span className="hex-subtitle">Học từ vựng</span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
