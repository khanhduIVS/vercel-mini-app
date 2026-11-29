import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/alphabet — danh sách bảng chữ cái tiếng Việt từ bảng vocab_vn.
 * Trả: { letter (hoa), lower (thường), name (tên gọi/ipa), wordType }
 */
export async function GET() {
  try {
    const rows = await sql`
      SELECT
        word_upper          AS "letter",
        word                AS "lower",
        ipa                 AS "name",
        word_type           AS "wordType"
      FROM vocab_vn
      ORDER BY id
    `;
    return NextResponse.json(rows);
  } catch (e) {
    console.error('[alphabet]', e);
    return NextResponse.json({ error: 'Không thể tải bảng chữ cái' }, { status: 500 });
  }
}
