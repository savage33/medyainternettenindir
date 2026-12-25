import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloaderView } from './components/DownloaderView';
import { Header } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { VercelGuideView } from './components/VercelGuideView';
import type {
  AppView,
  AudioBitrate,
  CompletedDownload,
  DownloadHistoryItem,
  MediaCandidate,
  OutputFormat,
  ProbeResult,
  SampleMediaItem,
  TransferProgress,
} from './types/media';
import { downloadAndConvertMedia, triggerBrowserSave } from './utils/converter';
import { inferExtensionClient } from './utils/mediaClientHelpers';
import {
  addHistoryEntry,
  loadHistory,
  removeHistoryEntry,
  saveHistory,
} from './utils/historyStore';

const IDLE_PROGRESS: TransferProgress = {
  phase: 'idle',
  downloadPercent: 0,
  convertPercent: 0,
  overallPercent: 0,
  loadedBytes: 0,
  totalBytes: null,
  speedBps: 0,
  etaSeconds: null,
  statusText: '',
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('downloader');
  const [urlInput, setUrlInput] = useState('');
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [samples, setSamples] = useState<SampleMediaItem[]>([]);

  const [isProbing, setIsProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probedMedia, setProbedMedia] = useState<ProbeResult | null>(null);

  const [outputFormat, setOutputFormat] = useState<OutputFormat>('mp3');
  const [bitrateKbps, setBitrateKbps] = useState<AudioBitrate>(192);

  const [progress, setProgress] = useState<TransferProgress>(IDLE_PROGRESS);
  const [completed, setCompleted] = useState<CompletedDownload | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  const [history, setHistory] = useState<DownloadHistoryItem[]>(() => loadHistory());

  const abortRef = useRef<AbortController | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/samples')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: SampleMediaItem[] } | null) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setSamples(data.items);
        }
      })
      .catch(() => {
        // Sample list is optional convenience UI
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
      }
    };
  }, []);

  const revokePreviousBlob = useCallback(() => {
    if (lastBlobUrlRef.current) {
      URL.revokeObjectURL(lastBlobUrlRef.current);
      lastBlobUrlRef.current = null;
    }
  }, []);

  const handleProbe = useCallback(
    async (overrideUrl?: string) => {
      const target = (overrideUrl ?? urlInput).trim();
      if (!target) {
        setProbeError('Lütfen incelemek istediğiniz bir video veya ses adresi girin.');
        setProbedMedia(null);
        return;
      }

      abortRef.current?.abort();
      revokePreviousBlob();
      setCompleted(null);
      setTransferError(null);
      setProgress(IDLE_PROGRESS);
      setProbeError(null);
      setIsProbing(true);

      try {
        const res = await fetch('/api/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target }),
        });
        const data = (await res.json()) as ProbeResult | { ok: false; error?: string };

        if (!res.ok || !data || !data.ok) {
          const message =
            data && 'error' in data && data.error
              ? data.error
              : 'Bu adres incelenemedi. Lütfen bağlantının herkese açık olduğundan emin olun.';
          setProbedMedia(null);
          setProbeError(message);
          return;
        }

        setProbedMedia(data);
        setOutputFormat(data.kind === 'video' ? 'mp3' : data.extension === 'mp3' ? 'original' : 'mp3');
      } catch {
        setProbedMedia(null);
        setProbeError('Sunucuya bağlanılamadı. Lütfen internet bağlantınızı kontrol edin.');
      } finally {
        setIsProbing(false);
      }
    },
    [urlInput, revokePreviousBlob]
  );

  const handleSelectCandidate = useCallback((candidate: MediaCandidate) => {
    setProbedMedia((prev) => {
      if (!prev) return prev;
      const ext = inferExtensionClient(candidate.url, candidate.mimeType);
      return {
        ...prev,
        resolvedUrl: candidate.url,
        contentType: candidate.mimeType,
        kind: candidate.kind,
        extension: ext,
        fileName: `${candidate.title}.${ext}`,
        sizeBytes: null,
      };
    });
    setCompleted(null);
    setTransferError(null);
    setProgress(IDLE_PROGRESS);
  }, []);

  const handleStartDownload = useCallback(async () => {
    if (!probedMedia) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    revokePreviousBlob();
    setCompleted(null);
    setTransferError(null);

    const outExtLabel = outputFormat === 'original' ? probedMedia.extension : outputFormat;

    try {
      const result = await downloadAndConvertMedia({
        media: probedMedia,
        outputFormat,
        bitrateKbps,
        signal: controller.signal,
        onProgress: (next) => {
          setProgress(next);
        },
      });

      const blobUrl = URL.createObjectURL(result.blob);
      lastBlobUrlRef.current = blobUrl;

      const historyEntry: DownloadHistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: probedMedia.title,
        sourceUrl: probedMedia.sourceUrl,
        sourceFormat: probedMedia.extension,
        outputFormat: outExtLabel,
        outputFileName: result.fileName,
        mediaKind: result.mediaKind,
        sizeBytes: result.blob.size,
        bitrateKbps: outputFormat === 'mp3' ? bitrateKbps : undefined,
        createdAt: new Date().toISOString(),
        status: 'completed',
        converted: result.converted,
      };

      setHistory((prev) => addHistoryEntry(prev, historyEntry));
      setCompleted({
        blobUrl,
        fileName: result.fileName,
        mimeType: result.mimeType,
        sizeBytes: result.blob.size,
        sourceFormat: probedMedia.extension,
        outputFormat: outExtLabel,
        mediaKind: result.mediaKind,
        historyId: historyEntry.id,
        elapsedSec: result.elapsedSec,
      });

      triggerBrowserSave(blobUrl, result.fileName);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setProgress((prev) => ({
          ...prev,
          phase: 'cancelled',
          speedBps: 0,
          etaSeconds: null,
          statusText: 'İndirme kullanıcı tarafından iptal edildi.',
        }));
        return;
      }

      const message =
        err instanceof Error ? err.message : 'Dosya indirilirken veya dönüştürülürken hata oluştu.';
      setTransferError(message);
      setProgress((prev) => ({
        ...prev,
        phase: 'error',
        speedBps: 0,
        etaSeconds: null,
        statusText: message,
      }));

      setHistory((prev) =>
        addHistoryEntry(prev, {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: probedMedia.title,
          sourceUrl: probedMedia.sourceUrl,
          sourceFormat: probedMedia.extension,
          outputFormat: outExtLabel,
          outputFileName: probedMedia.fileName,
          mediaKind: probedMedia.kind === 'video' ? 'video' : 'audio',
          sizeBytes: 0,
          bitrateKbps: outputFormat === 'mp3' ? bitrateKbps : undefined,
          createdAt: new Date().toISOString(),
          status: 'failed',
          converted: false,
        })
      );
    }
  }, [probedMedia, outputFormat, bitrateKbps, revokePreviousBlob]);

  const handleCancelDownload = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSaveAgain = useCallback(() => {
    if (completed) {
      triggerBrowserSave(completed.blobUrl, completed.fileName);
    }
  }, [completed]);

  const handleNewDownload = useCallback(() => {
    abortRef.current?.abort();
    revokePreviousBlob();
    setUrlInput('');
    setProbedMedia(null);
    setProbeError(null);
    setTransferError(null);
    setCompleted(null);
    setProgress(IDLE_PROGRESS);
    setActiveView('downloader');
    setFocusTrigger((n) => n + 1);
  }, [revokePreviousBlob]);

  const handleQuickRedownloadUrl = useCallback(
    (url: string) => {
      setActiveView('downloader');
      setUrlInput(url);
      void handleProbe(url);
    },
    [handleProbe]
  );

  const handleDeleteHistoryItem = useCallback((id: string) => {
    setHistory((prev) => removeHistoryEntry(prev, id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        onNewDownload={handleNewDownload}
        historyCount={history.length}
      />

      <main className="flex-1">
        {activeView === 'downloader' && (
          <DownloaderView
            urlInput={urlInput}
            onUrlChange={setUrlInput}
            focusTrigger={focusTrigger}
            samples={samples}
            isProbing={isProbing}
            probeError={probeError}
            probedMedia={probedMedia}
            outputFormat={outputFormat}
            bitrateKbps={bitrateKbps}
            onOutputFormatChange={setOutputFormat}
            onBitrateChange={setBitrateKbps}
            onProbe={handleProbe}
            onSelectCandidate={handleSelectCandidate}
            onStartDownload={handleStartDownload}
            onCancelDownload={handleCancelDownload}
            onSaveAgain={handleSaveAgain}
            onOpenHistory={() => setActiveView('history')}
            onQuickRedownloadUrl={handleQuickRedownloadUrl}
            progress={progress}
            completed={completed}
            transferError={transferError}
            recentHistory={history}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            items={history}
            onDeleteItem={handleDeleteHistoryItem}
            onClearAll={handleClearHistory}
            onRedownload={handleQuickRedownloadUrl}
            onGoToDownloader={handleNewDownload}
          />
        )}

        {activeView === 'guide' && <VercelGuideView />}
      </main>

      <footer className="mt-auto border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>MedyaAl · Tarayıcı tabanlı medya indirme ve dönüştürme aracı</span>
          <span>Dönüştürme işlemleri cihazınızda gerçekleşir</span>
        </div>
      </footer>
    </div>
  );
}
