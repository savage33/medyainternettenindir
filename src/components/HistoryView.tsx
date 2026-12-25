import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  History,
  Search,
  Trash2,
} from 'lucide-react';
import type { DownloadHistoryItem } from '../types/media';
import {
  formatBytes,
  formatTurkishDateTime,
} from '../utils/formatters';
import {
  filterHistoryItems,
  summarizeHistory,
  type HistoryFilter,
} from '../utils/historyStore';

interface HistoryViewProps {
  items: DownloadHistoryItem[];
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onRedownload: (url: string) => void;
  onGoToDownloader: () => void;
}

const FILTER_TABS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'mp3', label: 'MP3' },
  { id: 'wav', label: 'WAV' },
  { id: 'video', label: 'Video' },
];

export function HistoryView({
  items,
  onDeleteItem,
  onClearAll,
  onRedownload,
  onGoToDownloader,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const summary = useMemo(() => summarizeHistory(items), [items]);
  const filtered = useMemo(
    () => filterHistoryItems(items, query, activeFilter),
    [items, query, activeFilter]
  );

  const handleCopyUrl = async (item: DownloadHistoryItem) => {
    try {
      const fullUrl = item.sourceUrl.startsWith('/')
        ? `${window.location.origin}${item.sourceUrl}`
        : item.sourceUrl;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Clipboard might be unavailable in restricted contexts
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#0F172A]">
            İndirme Geçmişi
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            İndirdiğiniz ve dönüştürdüğünüz dosyalar bu tarayıcıda saklanır.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <span className="text-xs text-[#64748B]">Tüm kayıtlar silinsin mi?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap"
                >
                  Evet, Temizle
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                >
                  Vazgeç
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#475569] transition-colors hover:border-[#CBD5E1] hover:text-[#B91C1C] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Geçmişi Temizle
              </button>
            )}
          </div>
        )}
      </div>

      {/* Summary metrics strip */}
      <div className="mt-8 grid grid-cols-1 gap-6 border-y border-[#E2E8F0] py-6 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium text-[#64748B]">Toplam kayıt</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {summary.totalCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B]">Toplam indirilen boyut</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {formatBytes(summary.totalBytes)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#64748B]">Dönüştürülen dosya</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {summary.convertedCount}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#64748B]">
            <History className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#0F172A]">
            Henüz indirme kaydı yok
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-[#64748B]">
            İndirdiğiniz video ve ses dosyaları, dönüştürme bilgileriyle birlikte burada listelenir.
          </p>
          <button
            type="button"
            onClick={onGoToDownloader}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#0F4C81] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A63]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            İlk Dosyayı İndir
          </button>
        </div>
      ) : (
        <>
          {/* Search + Filter Controls */}
          <div className="mt-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <label htmlFor="history-search" className="sr-only">
                Geçmişte ara
              </label>
              <input
                id="history-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Dosya adı, format veya adres ara…"
                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pr-3 pl-9 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
              />
            </div>

            <div
              role="tablist"
              aria-label="Format filtresi"
              className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2F6] p-1 self-start sm:self-auto"
            >
              {FILTER_TABS.map((tab) => {
                const isSelected = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-8 rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#0F172A]">
                Arama ölçütünüzle eşleşen kayıt bulunamadı.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#0F4C81] hover:underline"
              >
                Filtreleri sıfırla
              </button>
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="px-4 py-3">Dosya</th>
                    <th scope="col" className="px-4 py-3">Dönüşüm</th>
                    <th scope="col" className="px-4 py-3 text-right">Boyut</th>
                    <th scope="col" className="px-4 py-3">Tarih</th>
                    <th scope="col" className="px-4 py-3">Durum</th>
                    <th scope="col" className="px-4 py-3 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filtered.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#F8FAFC]"
                    >
                      <td className="px-4 py-3.5 max-w-[260px]">
                        <p className="truncate font-medium text-[#0F172A]">
                          {item.outputFileName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#64748B]">
                          {item.sourceUrl}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap">
                        {item.sourceFormat.toUpperCase()} → {item.outputFormat.toUpperCase()}
                        {item.bitrateKbps ? ` · ${item.bitrateKbps} kbps` : ''}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatBytes(item.sizeBytes)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatTurkishDateTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        {item.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Tamamlandı
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#B91C1C]">
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Başarısız
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onRedownload(item.sourceUrl)}
                            aria-label={`'${item.outputFileName}' dosyasını tekrar aç`}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#0F4C81] hover:bg-[#0F4C81]/10"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Tekrar İndir
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(item)}
                            aria-label={`'${item.outputFileName}' adresini kopyala`}
                            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                            title="Adresi kopyala"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            aria-label={`'${item.outputFileName}' kaydını kaldır`}
                            className="rounded-md px-2 py-1 text-xs font-medium text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            Kaldır
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
