/**
 * vietnameseSpeller.ts — Module đánh vần tiếng Việt chuẩn tiểu học.
 *
 * Tách mỗi tiếng thành: Âm đầu (Onset) + Vần (Rhyme) + Thanh điệu (Tone).
 * Sinh chuỗi nhịp đánh vần theo phương pháp: tách vần trước, ghép âm đầu sau.
 *
 * @example
 *   parseVietnameseSpelling("tu")   → ["u", "tờ u tu"]
 *   parseVietnameseSpelling("tí")   → ["i", "tờ i ti sắc tí"]
 *   parseVietnameseSpelling("quả")  → ["a", "quờ a qua hỏi quả"]
 *   parseVietnameseSpelling("giá")  → ["a", "di a gia sắc giá"]
 *   parseVietnameseSpelling("nghiêng") → ["iêng", "ngờ iêng nghiêng"]
 */

export interface SyllableAnalysis {
  onset: string;       // phụ âm đầu (vd: "t", "qu", "gi", "ngh")
  onsetName: string;   // tên đọc âm đầu (vd: "tờ", "quờ", "di", "ngờ")
  rhyme: string;       // vần đã bỏ dấu thanh (vd: "u", "a", "i", "iêng")
  tone: string | null; // tên thanh điệu (vd: "sắc", "hỏi", null = ngang)
  baseWord: string;    // từ đã bỏ dấu thanh (vd: "ti", "qua", "gia", "nghiêng")
  word: string;        // từ gốc giữ nguyên dấu (vd: "tí", "quả", "giá", "nghiêng")
}

export interface SpellingResult {
  syllables: SyllableAnalysis[];
  steps: string[];
}

// Phụ âm đầu + tên đọc (sắp xếp ưu tiên âm ghép dài trước)
const ONSETS: [string, string][] = [
  ['ngh', 'ngờ'], ['ng', 'ngờ'], ['gh', 'gờ'], ['gi', 'di'], ['qu', 'quờ'],
  ['tr', 'trờ'], ['ch', 'chờ'], ['kh', 'khờ'], ['ph', 'phờ'], ['th', 'thờ'],
  ['nh', 'nhờ'],
  ['b', 'bờ'], ['c', 'cờ'], ['d', 'dờ'], ['đ', 'đờ'], ['g', 'gờ'],
  ['h', 'hờ'], ['k', 'ca'], ['l', 'lờ'], ['m', 'mờ'], ['n', 'nờ'],
  ['p', 'pờ'], ['r', 'rờ'], ['s', 'sờ'], ['t', 'tờ'], ['v', 'vờ'], ['x', 'xờ'],
];

// Map ký tự có dấu thanh → ký tự gốc (giữ vowel modifier) + tên thanh điệu
const TONE_MAP: Record<string, { base: string; name: string }> = {
  // huyền
  'à': { base: 'a', name: 'huyền' }, 'ằ': { base: 'ă', name: 'huyền' }, 'ầ': { base: 'â', name: 'huyền' },
  'è': { base: 'e', name: 'huyền' }, 'ề': { base: 'ê', name: 'huyền' }, 'ì': { base: 'i', name: 'huyền' },
  'ò': { base: 'o', name: 'huyền' }, 'ồ': { base: 'ô', name: 'huyền' }, 'ờ': { base: 'ơ', name: 'huyền' },
  'ù': { base: 'u', name: 'huyền' }, 'ừ': { base: 'ư', name: 'huyền' }, 'ỳ': { base: 'y', name: 'huyền' },
  // sắc
  'á': { base: 'a', name: 'sắc' }, 'ắ': { base: 'ă', name: 'sắc' }, 'ấ': { base: 'â', name: 'sắc' },
  'é': { base: 'e', name: 'sắc' }, 'ế': { base: 'ê', name: 'sắc' }, 'í': { base: 'i', name: 'sắc' },
  'ó': { base: 'o', name: 'sắc' }, 'ố': { base: 'ô', name: 'sắc' }, 'ớ': { base: 'ơ', name: 'sắc' },
  'ú': { base: 'u', name: 'sắc' }, 'ứ': { base: 'ư', name: 'sắc' }, 'ý': { base: 'y', name: 'sắc' },
  // hỏi
  'ả': { base: 'a', name: 'hỏi' }, 'ẳ': { base: 'ă', name: 'hỏi' }, 'ẩ': { base: 'â', name: 'hỏi' },
  'ẻ': { base: 'e', name: 'hỏi' }, 'ể': { base: 'ê', name: 'hỏi' }, 'ỉ': { base: 'i', name: 'hỏi' },
  'ỏ': { base: 'o', name: 'hỏi' }, 'ổ': { base: 'ô', name: 'hỏi' }, 'ở': { base: 'ơ', name: 'hỏi' },
  'ủ': { base: 'u', name: 'hỏi' }, 'ử': { base: 'ư', name: 'hỏi' }, 'ỷ': { base: 'y', name: 'hỏi' },
  // ngã
  'ã': { base: 'a', name: 'ngã' }, 'ẵ': { base: 'ă', name: 'ngã' }, 'ẫ': { base: 'â', name: 'ngã' },
  'ẽ': { base: 'e', name: 'ngã' }, 'ễ': { base: 'ê', name: 'ngã' }, 'ĩ': { base: 'i', name: 'ngã' },
  'õ': { base: 'o', name: 'ngã' }, 'ỗ': { base: 'ô', name: 'ngã' }, 'ỡ': { base: 'ơ', name: 'ngã' },
  'ũ': { base: 'u', name: 'ngã' }, 'ữ': { base: 'ư', name: 'ngã' }, 'ỹ': { base: 'y', name: 'ngã' },
  // nặng
  'ạ': { base: 'a', name: 'nặng' }, 'ặ': { base: 'ă', name: 'nặng' }, 'ậ': { base: 'â', name: 'nặng' },
  'ẹ': { base: 'e', name: 'nặng' }, 'ệ': { base: 'ê', name: 'nặng' }, 'ị': { base: 'i', name: 'nặng' },
  'ọ': { base: 'o', name: 'nặng' }, 'ộ': { base: 'ô', name: 'nặng' }, 'ợ': { base: 'ơ', name: 'nặng' },
  'ụ': { base: 'u', name: 'nặng' }, 'ự': { base: 'ư', name: 'nặng' }, 'ỵ': { base: 'y', name: 'nặng' },
};

/** Bỏ dấu thanh điệu, giữ nguyên dấu vowel modifier (â, ê, ô, ư, ơ, ă) */
function stripTone(word: string): { baseWord: string; tone: string | null } {
  let baseWord = '';
  let tone: string | null = null;
  for (const ch of word) {
    const info = TONE_MAP[ch];
    if (info) { baseWord += info.base; tone = info.name; }
    else { baseWord += ch; }
  }
  return { baseWord, tone };
}

/** Phát hiện âm đầu từ từ đã bỏ dấu thanh */
function detectOnset(baseWord: string): { onset: string; onsetName: string; rhyme: string } {
  // Xử lý đặc biệt 'gi'
  if (baseWord.startsWith('gi')) {
    const after = baseWord.slice(2);
    if (after === '' || after === 'i') {
      // gi / gì → onset=gi, rhyme=i
      return { onset: 'gi', onsetName: 'di', rhyme: 'i' };
    }
    // giá, giếng → onset=gi, rhyme=phần sau
    return { onset: 'gi', onsetName: 'di', rhyme: after };
  }

  // Xử lý 'qu' — luôn lấy làm âm đầu
  if (baseWord.startsWith('qu')) {
    return { onset: 'qu', onsetName: 'quờ', rhyme: baseWord.slice(2) };
  }

  // Khớp phụ âm theo thứ tự ưu tiên (dài trước)
  for (const [onset, name] of ONSETS) {
    if (baseWord.startsWith(onset)) {
      const rhyme = baseWord.slice(onset.length);
      if (rhyme.length > 0) return { onset, onsetName: name, rhyme };
    }
  }

  // Không có âm đầu
  return { onset: '', onsetName: '', rhyme: baseWord };
}

/** Phân tích 1 tiếng */
function analyzeSyllable(word: string): SyllableAnalysis {
  const { baseWord, tone } = stripTone(word);
  const { onset, onsetName, rhyme } = detectOnset(baseWord);
  return { onset, onsetName, rhyme, tone, baseWord, word };
}

/** Sinh chuỗi nhịp đánh vần cho 1 tiếng */
function syllableToSteps(s: SyllableAnalysis): string[] {
  const { onset, onsetName, rhyme, tone, baseWord, word } = s;

  if (!onset) {
    if (!tone) return [rhyme];                              // "em" → ["em"]
    return [rhyme, `${rhyme} ${tone} ${word}`];               // "á" → ["a", "a sắc á"]
  }

  if (!tone) return [rhyme, `${onsetName} ${rhyme} ${word}`]; // "tu" → ["u", "tờ u tu"]
  return [rhyme, `${onsetName} ${rhyme} ${baseWord} ${tone} ${word}`]; // "tí" → ["i", "tờ i ti sắc tí"]
}

/** Hàm chính: phân tích + sinh nhịp đánh vần cho 1 từ / cụm từ / câu ngắn */
export function parseVietnameseSpelling(input: string): SpellingResult {
  const words = input.trim().split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) return { syllables: [], steps: [] };

  const syllables: SyllableAnalysis[] = [];
  const steps: string[] = [];

  for (const word of words) {
    const syl = analyzeSyllable(word);
    syllables.push(syl);
    steps.push(...syllableToSteps(syl));
  }

  // ≥ 2 từ → thêm bước đọc trọn cụm
  if (words.length > 1) steps.push(input.trim());

  return { syllables, steps };
}
