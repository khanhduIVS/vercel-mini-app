'use client';

import { useCallback, useState } from 'react';
import { fetchVocabList, updateVocab, deleteManyVocab } from '@/app/services/vocabService';
import { searchUnsplashImages } from '@/app/services/unsplashService';
import type { Vocab, Topic } from '@/lib/types';
import type { UiFeedback } from './useUiFeedback';

const PAGE_SIZE = 20;
/** Số request chạy song song mỗi lần khi cập nhật ảnh hàng loạt. */
const PARALLEL = 2;

type FetchImageResult = 'success' | 'not_found' | 'rate_limited' | 'error';

/** Gọi Unsplash lấy ảnh đầu tiên cho 1 từ và cập nhật imageUrl của từ đó.
 *  Bỏ qua nếu từ đã có ảnh — trả về 'skipped'. */
async function fetchAndApplyImage(word: Vocab): Promise<FetchImageResult | 'skipped'> {
  if (!word.englishWord.trim()) return 'not_found';
  if (word.imageUrl?.trim()) return 'skipped';   // đã có ảnh → bỏ qua
  try {
    const result = await searchUnsplashImages(word.englishWord.trim(), 1, 1);
    if (result.status === 'rate_limited') return 'rate_limited';
    if (result.status !== 'success') return 'not_found';

    const imageUrl = result.images[0].regular;
    await updateVocab(word.wordId, {
      ipa: word.ipa || '',
      wordType: word.wordType || '',
      vietnameseMeaning: word.vietnameseMeaning || '',
      topic: word.topic || '',
      imageUrl,
    });
    return 'success';
  } catch {
    return 'error';
  }
}

export interface UseWordsManagerResult {
  showWordsManager: boolean;
  managerWords: Vocab[];
  managerTotal: number;
  managerPage: number;
  noImageCount: number;
  managerSearchInput: string;
  setManagerSearchInput: (value: string) => void;
  /** topicId đang lọc, hoặc '' nghĩa là tất cả chủ đề. */
  managerTopicFilter: string;
  managerStart: number;
  managerEnd: number;
  managerTotalPages: number;
  showWordsManagerModal: () => void;
  hideWordsManagerModal: () => void;
  renderWordsManager: (search: string, topicId: string, page: number) => Promise<void>;
  refreshCurrentPage: () => void;
  onManagerSearch: (e: React.KeyboardEvent) => void;
  onManagerTopicChange: (value: string) => void;
  managerPrevPage: () => void;
  managerNextPage: () => void;
  bulkAutoFindImages: () => Promise<void>;
  checkBrokenImages: () => Promise<void>;
  // ---- Chọn & xóa nhiều ----
  selectedIds: Set<string>;
  toggleSelect: (wordId: string) => void;
  toggleSelectAll: () => void;
  allSelected: boolean;
  deleteSelected: () => Promise<void>;
}

/**
 * Hook quản lý modal "Quản lý từ vựng": bảng danh sách có search/filter/phân trang,
 * xóa từ, và cập nhật ảnh tự động (từng từ hoặc hàng loạt theo lô 10).
 * `topics` dùng để tra tên chủ đề hiển thị trong thông báo xác nhận (managerTopicFilter chỉ lưu topicId).
 */
export function useWordsManager(
  ui: UiFeedback,
  loadTopics: () => Promise<void>,
  topics: Topic[]
): UseWordsManagerResult {
  const [showWordsManager, setShowWordsManager] = useState(false);
  const [managerWords, setManagerWords] = useState<Vocab[]>([]);
  const [managerTotal, setManagerTotal] = useState(0);
  const [noImageCount, setNoImageCount] = useState(0);
  const [managerPage, setManagerPage] = useState(1);
  const [managerSearch, setManagerSearch] = useState('');
  const [managerSearchInput, setManagerSearchInput] = useState('');
  const [managerTopicFilter, setManagerTopicFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const renderWordsManager = useCallback(async (search: string, topicId: string, page: number) => {
    ui.setLoading(true);
    try {
      const data = await fetchVocabList(search, topicId, page, PAGE_SIZE);
      setManagerWords(data.words);
      setManagerTotal(data.total);
      setNoImageCount(data.noImageCount);
      setSelectedIds(new Set()); // reset chọn khi đổi trang/lọc
    } catch {
      ui.showToast('Không thể tải danh sách từ', 'error');
    } finally {
      ui.setLoading(false);
    }
  }, [ui]);

  const refreshCurrentPage = useCallback(() => {
    renderWordsManager(managerSearch, managerTopicFilter, managerPage);
  }, [renderWordsManager, managerSearch, managerTopicFilter, managerPage]);

  const showWordsManagerModal = () => {
    setManagerPage(1);
    setManagerSearch('');
    setManagerSearchInput('');
    setManagerTopicFilter('');
    loadTopics();
    renderWordsManager('', '', 1);
    setShowWordsManager(true);
  };

  const hideWordsManagerModal = () => {
    setShowWordsManager(false);
  };

  const onManagerSearch = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      setManagerSearch(managerSearchInput);
      setManagerPage(1);
      renderWordsManager(managerSearchInput, managerTopicFilter, 1);
    }
  };

  const onManagerTopicChange = (value: string) => {
    setManagerTopicFilter(value);
    setManagerPage(1);
    renderWordsManager(managerSearch, value, 1);
  };

  const managerPrevPage = () => {
    if (managerPage > 1) {
      const p = managerPage - 1;
      setManagerPage(p);
      renderWordsManager(managerSearch, managerTopicFilter, p);
    }
  };

  const managerTotalPages = Math.ceil(managerTotal / PAGE_SIZE);

  const managerNextPage = () => {
    if (managerPage < managerTotalPages) {
      const p = managerPage + 1;
      setManagerPage(p);
      renderWordsManager(managerSearch, managerTopicFilter, p);
    }
  };

  const toggleSelect = (wordId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(wordId)) next.delete(wordId);
      else next.add(wordId);
      return next;
    });
  };

  const allSelected = managerWords.length > 0 && managerWords.every((w) => selectedIds.has(w.wordId));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      if (managerWords.every((w) => prev.has(w.wordId))) {
        // Đang chọn hết → bỏ chọn hết (các từ ở trang hiện tại)
        const next = new Set(prev);
        managerWords.forEach((w) => next.delete(w.wordId));
        return next;
      }
      // Chọn hết trang hiện tại
      const next = new Set(prev);
      managerWords.forEach((w) => next.add(w.wordId));
      return next;
    });
  };

  const deleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    ui.setLoading(true);
    ui.setLoadingMessage(`Đang xóa ${ids.length} từ...`);
    try {
      await deleteManyVocab(ids);
      ui.showToast(`Đã xóa ${ids.length} từ`, 'success');
      setSelectedIds(new Set());
      refreshCurrentPage();
    } catch {
      ui.showToast('Lỗi khi xóa', 'error');
    } finally {
      ui.setLoading(false);
    }
  };

  /**
   * Cập nhật ảnh cho nhiều từ cùng lúc, xử lý tuần tự theo từng lô (batch) 10 từ.
   * Không chọn chủ đề -> cập nhật tất cả từ. Có chọn chủ đề -> chỉ cập nhật từ thuộc chủ đề đó.
   * Gặp lỗi hết lượt gọi API (rate limit) -> dừng ngay và báo lỗi để thực hiện lại sau.
   */
  const bulkAutoFindImages = async () => {
    const topicId = managerTopicFilter;

    ui.setLoading(true);
    ui.setLoadingMessage('Đang tải danh sách từ chưa có ảnh...');
    try {
      // Chỉ lấy từ chưa có ảnh — filter ngay từ DB, không lấy thừa
      const data = await fetchVocabList('', topicId, 1, 10000, true);
      const words = data.words;

      if (words.length === 0) {
        ui.showToast('Không có từ nào để cập nhật ảnh', 'info');
        return;
      }

      let successCount = 0;
      let failCount = 0;
      let wasRateLimited = false;
      let processedCount = 0;

      // Xử lý song song PARALLEL từ mỗi lần để tăng tốc
      for (let i = 0; i < words.length; i += PARALLEL) {
        const chunk = words.slice(i, i + PARALLEL);
        processedCount += chunk.length;
        ui.setLoadingMessage(
          `Đang cập nhật ảnh ${Math.min(processedCount, words.length)}/${words.length}: ` +
          chunk.map((w) => w.englishWord).join(', ') + '...'
        );

        const results = await Promise.all(chunk.map((w) => fetchAndApplyImage(w)));

        for (const result of results) {
          if (result === 'rate_limited') wasRateLimited = true;
          else if (result === 'success') successCount++;
          else failCount++;
        }

        // Nếu gặp rate limit trong chunk này → dừng sau khi xử lý xong chunk
        if (wasRateLimited) break;
      }

      if (wasRateLimited) {
        ui.showToast(
          `⚠️ Đã hết lượt gọi Unsplash API ` +
          `(✅ ${successCount} thành công, ❌ ${failCount} thất bại).\n` +
          `Vui lòng thực hiện lại sau để cập nhật các từ còn lại.`,
          'error',
          7000
        );
      } else {
        ui.showToast(
          `Hoàn tất: ✅ ${successCount} thành công, ❌ ${failCount} thất bại`,
          failCount > 0 ? 'info' : 'success',
          5000
        );
      }
      refreshCurrentPage();
    } catch {
      ui.showToast('Lỗi khi cập nhật ảnh hàng loạt', 'error');
    } finally {
      ui.setLoading(false);
    }
  };

  const managerStart = managerTotal > 0 ? (managerPage - 1) * PAGE_SIZE + 1 : 0;
  const managerEnd = Math.min(managerStart + PAGE_SIZE - 1, managerTotal);

  const checkBrokenImages = async () => {
    const topicId = managerTopicFilter;
    const topicName = topicId ? (topics.find((t) => t.topicId === topicId)?.name || '') : '';

    ui.setLoading(true);
    ui.setLoadingMessage(
      topicName
        ? `Đang quét ảnh lỗi trong chủ đề "${topicName}"...`
        : 'Đang quét ảnh lỗi toàn bộ kho từ...'
    );
    try {
      const res = await fetch('/api/vocab/check-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicId }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();

      if (data.broken === 0) {
        ui.showToast(`✅ Đã quét ${data.checked.toLocaleString('en-US')} ảnh — không có ảnh lỗi`, 'success', 4000);
      } else {
        ui.showToast(
          `🔍 Quét xong: ${data.checked.toLocaleString('en-US')} ảnh\n` +
          `❌ Phát hiện ${data.broken.toLocaleString('en-US')} ảnh lỗi đã xóa\n` +
          `💡 Nhấn "Cập nhật ảnh" để tìm lại ảnh mới`,
          'info',
          6000
        );
      }
      refreshCurrentPage();
    } catch {
      ui.showToast('Lỗi khi quét ảnh', 'error');
    } finally {
      ui.setLoading(false);
    }
  };

  return {
    showWordsManager, managerWords, managerTotal, managerPage,
    noImageCount,
    managerSearchInput, setManagerSearchInput, managerTopicFilter,
    managerStart, managerEnd, managerTotalPages,
    showWordsManagerModal, hideWordsManagerModal, renderWordsManager, refreshCurrentPage,
    onManagerSearch, onManagerTopicChange, managerPrevPage, managerNextPage,
    bulkAutoFindImages, checkBrokenImages,
    selectedIds, toggleSelect, toggleSelectAll, allSelected, deleteSelected,
  };
}
