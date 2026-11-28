'use client';

export interface UserSelectionViewProps {
  active: boolean;
  onStart: () => void;
}

/** View 1: màn hình chào — chỉ 1 nút vào học. */
export function UserSelectionView({ active, onStart }: UserSelectionViewProps) {
  return (
    <section className={`view-fullscreen ${active ? 'active' : ''}`}>
      <div className="fullscreen-card">
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '32px 24px', textAlign: 'center', gap: '8px',
        }}>
          <div className="logo" style={{ fontSize: '4.5rem' }}>📚</div>
          <h1 className="app-title" style={{ fontSize: '1.7rem' }}>
            Ứng dụng học từ vựng
          </h1>
          <p className="app-subtitle" style={{ marginBottom: '28px' }}>
            Học tiếng Anh vui vẻ và hiệu quả
          </p>

          <button
            className="btn btn-primary btn-block"
            style={{ maxWidth: '280px', fontSize: '1.05rem', padding: '16px' }}
            onClick={onStart}
          >
            ▶ Bắt đầu học
          </button>
        </div>
      </div>
    </section>
  );
}
