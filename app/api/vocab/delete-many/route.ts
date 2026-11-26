import { NextResponse } from 'next/server';
import { sql, ensureTables } from '@/lib/db';

/**
 * POST /api/vocab/delete-many
 * Body: { wordIds: string[] }
 * Xóa nhiều từ cùng lúc + dọn user_progress liên quan.
 */
export async function POST(request: Request) {
  try {
    await ensureTables();
    const { wordIds } = await request.json();

    if (!Array.isArray(wordIds) || wordIds.length === 0) {
      return NextResponse.json({ error: 'Không có từ nào để xóa' }, { status: 400 });
    }

    await sql`DELETE FROM vocab WHERE word_id = ANY(${wordIds})`;
    await sql`DELETE FROM user_progress WHERE word_id = ANY(${wordIds})`;

    return NextResponse.json({ deleted: wordIds.length });
  } catch (e) {
    console.error('[delete-many]', e);
    return NextResponse.json({ error: 'Không thể xóa từ vựng' }, { status: 500 });
  }
}
