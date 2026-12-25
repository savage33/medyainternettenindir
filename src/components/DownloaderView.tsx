import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clipboard,
  Download,
  FileAudio,
  FileVideo,
  History,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import type {
  AudioBitrate,
  CompletedDownload,
  DownloadHistoryItem,
  MediaCandidate,
  OutputFormat,
  ProbeResult,
  SampleMediaItem,
  TransferProgress,
} from '../types/media';
import {
  deriveOutputFilename,
  formatBytes,
  formatDuration,
  formatEta,
  formatSpeed,
  formatTurkishDateTime,
  getAvailableFormats,
} from '../utils/formatters';

interface DownloaderViewProps {
  urlInput: string;
  onUrlChange: (val: string) => void;
  focusTrigger: number;
  samples: SampleMediaItem[];
  isProbing: boolean;
  probeError: string | null;
  probedMedia: ProbeResult | null;
  outputFormat: OutputFormat;
  bitrateKbps: AudioBitrate;
  onOutputFormatChange: (fmt: OutputFormat) => void;
  onBitrateChange: (br: AudioBitrate) => void;
  onProbe: (overrideUrl?: string) => void;
  onSelectCandidate: (candidate: MediaCandidate) => void;
  onStartDownload: () => void;
  onCancelDownload: () => void;
  onSaveAgain: () => void;
  onOpenHistory: () => void;
  onQuickRedownloadUrl: (url: string) => void;
  progress: TransferProgress;
  completed: CompletedDownload | null;
  transferError: string | null;
  recentHistory: DownloadHistoryItem[];
}

const BITRATE_OPTIONS: { value: AudioBitrate; label: string; hint: string }[] = [
  { value: 128, label: '128 kbps', hint: 'Küçük dosya' },
  { value: 192, label: '192 kbps', hint: 'Dengeli kalite' },
  { value: 320, label: '320 kbps', hint: 'En yüksek kalite' },
];

export function DownloaderView({
  urlInput,
  onUrlChange,
  focusTrigger,
  samples,
  isProbing,
  probeError,
  probedMedia,
  outputFormat,
  bitrateKbps,
  onOutputFormatChange,
  onBitrateChange,
  onProbe,
  onSelectCandidate,
  onStartDownload,
  onCancelDownload,
  onSaveAgain,
  onOpenHistory,
  onQuickRedownloadUrl,
  progress,
  completed,
  transferError,
  recentHistory,
}: DownloaderViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const statusAnchorRef = useRef<HTMLDivElement>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus();
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (progress.phase === 'downloading' || progress.phase === 'completed') {
      statusAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [progress.phase]);

  const isBusy = progress.phase === 'downloading' || progress.phase === 'converting';
  const formatOptions = probedMedia
    ? getAvailableFormats(probedMedia.kind, probedMedia.extension)
    : [];
  const projectedFileName = probedMedia
    ? deriveOutputFilename(probedMedia.fileName, probedMedia.extension, outputFormat)
    : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onProbe();
  };

  const handlePaste = async () => {
    setPasteNotice(null);
    if (!navigator.clipboard?.readText) {
      setPasteNotice('Panoya erişilemedi. Adresi doğrudan kutucuğa yapıştırabilirsiniz.');
      inputRef.current?.focus();
      return;
    }
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        onUrlChange(text);
        inputRef.current?.focus();
      } else {
        setPasteNotice('Panoda yapıştırılacak bir metin bulunamadı.');
      }
    } catch {
      setPasteNotice('Tarayıcı pano izni vermedi. Ctrl+V veya Cmd+V ile yapıştırın.');
      inputRef.current?.focus();
    }
  };

  const needsConversion =
    probedMedia !== null &&
    outputFormat !== 'original' &&
    !(outputFormat === 'wav' && probedMedia.extension === 'wav');

  return (
    <div className="mx-auto max-w-4xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      {/* Main Hero & URL Form */}
      <section aria-labelledby="downloader-heading" className="mb-7">
        <h1
          id="downloader-heading"
          className="max-w-2xl text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl leading-tight"
        >
          İnternet adresinden indir, istediğin formata dönüştür.
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm sm:text-base leading-relaxed text-[#475569]">
          Video veya ses dosyası bağlantısını yapıştırın. Dönüştürme işlemi doğrudan tarayıcınızda
          gerçekleşir; MP3 veya WAV olarak indirip anlık ilerlemeyi takip edebilirsiniz.
        </p>

        <form onSubmit={handleSubmit} className="mt-5" noValidate>
          <label
            htmlFor="media-url-input"
            className="block text-sm font-medium text-[#0F172A] mb-2"
          >
            Video veya ses adresi
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                id="media-url-input"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://ornek.com/video.mp4"
                value={urlInput}
                onChange={(e) => {
                  onUrlChange(e.target.value);
                  setPasteNotice(null);
                }}
                disabled={isBusy}
                className="h-12 w-full rounded-lg border border-[#CBD5E1] bg-white px-4 pr-24 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15 disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
              />
              <button
                type="button"
                onClick={handlePaste}
                disabled={isBusy}
                aria-label="Panodan adres yapıştır"
                className="absolute top-1/2 right-2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
                Yapıştır
              </button>
            </div>
            <button
              type="submit"
              disabled={isProbing || isBusy}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#0F4C81] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A63] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
            >
              {isProbing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  İnceleniyor…
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Adresi İncele
                </>
              )}
            </button>
          </div>

          {pasteNotice && (
            <p className="mt-2 text-xs text-[#64748B]" role="status">
              {pasteNotice}
            </p>
          )}

          {probeError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{probeError}</p>
            </div>
          )}
        </form>

        {/* Ready-to-test real sample streams */}
        {samples.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
            <span className="font-medium text-[#475569]">Hemen dene:</span>
            {samples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isBusy || isProbing}
                onClick={() => {
                  onUrlChange(sample.url);
                  onProbe(sample.url);
                }}
                className="font-medium text-[#0F4C81] underline decoration-[#0F4C81]/30 underline-offset-4 transition-colors hover:text-[#0B3A63] hover:decoration-[#0B3A63] disabled:opacity-50 whitespace-nowrap"
              >
                {sample.title} ({sample.durationSec} sn WAV)
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Probed Media & Format Selection Panel */}
      {probedMedia && (
        <section
          aria-labelledby="media-config-heading"
          className="mb-6 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#E2E8F0] pb-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0F4C81]">
                {probedMedia.kind === 'video' ? (
                  <FileVideo className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <FileAudio className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="media-config-heading"
                  className="text-lg font-semibold text-[#0F172A] break-words"
                >
                  {probedMedia.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B] tabular-nums">
                  <span>{probedMedia.kind === 'video' ? 'Video' : 'Ses'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{probedMedia.extension.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{formatBytes(probedMedia.sizeBytes)}</span>
                  {probedMedia.durationSec ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatDuration(probedMedia.durationSec)}</span>
                    </>
                  ) : null}
                  {probedMedia.isSample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Örnek stüdyo kaydı</span>
                    </>
                  )}
                </div>
                {probedMedia.resolverNote && (
                  <p className="mt-2 text-xs text-[#475569]">{probedMedia.resolverNote}</p>
                )}
              </div>
            </div>
          </div>

          {/* Embedded page candidates picker (if HTML page returned multiple streams) */}
          {probedMedia.candidates && probedMedia.candidates.length > 1 && (
            <div className="mt-5 border-b border-[#E2E8F0] pb-5">
              <p className="mb-2.5 text-xs font-medium text-[#475569]">
                Sayfada bulunan medya akışları ({probedMedia.candidates.length})
              </p>
              <div className="grid gap-2">
                {probedMedia.candidates.map((cand) => {
                  const isSelected = cand.url === probedMedia.resolvedUrl;
                  return (
                    <button
                      key={cand.url}
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSelectCandidate(cand)}
                      className={`flex items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'border-[#0F4C81] bg-[#0F4C81]/5 text-[#0F172A]'
                          : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                      }`}
                    >
                      <span className="truncate font-medium">{cand.title}</span>
                      <span className="shrink-0 font-mono text-[#64748B]">
                        {cand.kind === 'video' ? 'Video' : 'Ses'} · {cand.mimeType.split(';')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Format selector */}
          <div className="mt-5">
            <p className="text-sm font-medium text-[#0F172A]">Çıktı formatı</p>
            <div
              role="radiogroup"
              aria-label="Çıktı formatı seçimi"
              className={`mt-2.5 grid gap-3 ${
                formatOptions.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
              }`}
            >
              {formatOptions.map((option) => {
                const selected = outputFormat === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isBusy}
                    onClick={() => onOutputFormatChange(option.id)}
                    className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81] disabled:opacity-60 ${
                      selected
                        ? 'border-[#0F4C81] bg-[#0F4C81]/[0.04]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">{option.label}</span>
                      <span
                        className={`font-mono text-xs font-medium ${
                          selected ? 'text-[#0F4C81]' : 'text-[#64748B]'
                        }`}
                      >
                        {option.extensionLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      {option.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* MP3 bitrate selector */}
          {outputFormat === 'mp3' && (
            <div className="mt-5">
              <p className="text-sm font-medium text-[#0F172A]">MP3 ses kalitesi</p>
              <div
                role="radiogroup"
                aria-label="MP3 bit hızı"
                className="mt-2.5 inline-flex flex-wrap gap-1 rounded-lg bg-[#F1F5F9] p-1"
              >
                {BITRATE_OPTIONS.map((opt) => {
                  const selected = bitrateKbps === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isBusy}
                      onClick={() => onBitrateChange(opt.value)}
                      className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                        selected
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {opt.label} · {opt.hint}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Output summary + Primary Download Action */}
          <div
            ref={statusAnchorRef}
            className="mt-5 flex flex-col gap-4 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">Kaydedilecek dosya adı</p>
              <p className="mt-0.5 truncate font-mono text-sm font-medium text-[#0F172A]">
                {projectedFileName}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isBusy ? (
                <button
                  type="button"
                  onClick={onCancelDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  İptal Et
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStartDownload}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C81] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A63] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {needsConversion ? 'İndir ve Dönüştür' : 'İndir'}
                </button>
              )}
            </div>
          </div>

          {/* Live Transfer & Conversion Progress */}
          {(isBusy || progress.phase === 'cancelled') && (
            <div
              data-testid="progress-panel"
              role="status"
              aria-live="polite"
              className="mt-6 border-t border-[#E2E8F0] pt-5"
            >
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium text-[#0F172A]">
                  {progress.phase === 'cancelled' ? 'İşlem iptal edildi.' : progress.statusText}
                </span>
                <span className="font-mono text-sm font-semibold text-[#0F4C81] tabular-nums">
                  %{progress.overallPercent}
                </span>
              </div>

              <div
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.overallPercent}
                aria-label="İndirme ve dönüştürme ilerlemesi"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-150 ${
                    progress.phase === 'cancelled' ? 'bg-[#94A3B8]' : 'bg-[#0F4C81]'
                  }`}
                  style={{ width: `${Math.max(progress.overallPercent, isBusy ? 3 : 0)}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] font-mono tabular-nums">
                <span>
                  İndirilen: {formatBytes(progress.loadedBytes)}
                  {progress.totalBytes ? ` / ${formatBytes(progress.totalBytes)}` : ''}
                </span>
                {progress.phase === 'downloading' && progress.speedBps > 0 && (
                  <span>Hız: {formatSpeed(progress.speedBps)}</span>
                )}
                {progress.phase === 'downloading' && progress.etaSeconds !== null && (
                  <span>Kalan: {formatEta(progress.etaSeconds)}</span>
                )}
                {needsConversion && (
                  <span>
                    İndirme %{progress.downloadPercent} · Dönüştürme %{progress.convertPercent}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Transfer error */}
          {transferError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{transferError}</p>
            </div>
          )}

          {/* Completion summary + playable preview */}
          {completed && progress.phase === 'completed' && (
            <div
              data-testid="completed-panel"
              className="mt-6 border-t border-[#E2E8F0] pt-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Dosya hazır ve indirme başlatıldı
                    </p>
                    <p className="mt-1 text-xs text-[#64748B] font-mono tabular-nums">
                      {completed.fileName} · {completed.sourceFormat.toUpperCase()} →{' '}
                      {completed.outputFormat.toUpperCase()} · {formatBytes(completed.sizeBytes)} ·{' '}
                      {completed.elapsedSec.toFixed(1)} sn
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onSaveAgain}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Tekrar Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-[#0F4C81] transition-colors hover:bg-[#0F4C81]/5 whitespace-nowrap"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    Geçmişte Gör
                  </button>
                </div>
              </div>

              {completed.mediaKind === 'audio' ? (
                <audio
                  controls
                  src={completed.blobUrl}
                  className="mt-4 h-10 w-full"
                  aria-label="İndirilen ses önizlemesi"
                />
              ) : (
                <video
                  controls
                  src={completed.blobUrl}
                  className="mt-4 max-h-72 w-full rounded-lg bg-[#0F172A]"
                  aria-label="İndirilen video önizlemesi"
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* Compact Recent Downloads Strip */}
      {recentHistory.length > 0 && (
        <section aria-labelledby="recent-downloads-heading" className="mt-10">
          <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
            <h2 id="recent-downloads-heading" className="text-sm font-semibold text-[#0F172A]">
              Son indirmeler
            </h2>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:text-[#0B3A63] whitespace-nowrap"
            >
              Tüm geçmişi gör
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <ul className="divide-y divide-[#E2E8F0]">
            {recentHistory.slice(0, 3).map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#0F172A]">
                    {item.outputFileName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] font-mono tabular-nums">
                    {item.sourceFormat.toUpperCase()} → {item.outputFormat.toUpperCase()} ·{' '}
                    {formatBytes(item.sizeBytes)} · {formatTurkishDateTime(item.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickRedownloadUrl(item.sourceUrl)}
                  className="self-start sm:self-center text-xs font-medium text-[#0F4C81] hover:text-[#0B3A63] whitespace-nowrap shrink-0"
                >
                  Tekrar Aç
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
