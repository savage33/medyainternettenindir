import { Plus } from 'lucide-react';
import type { AppView } from '../types/media';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onNewDownload: () => void;
  historyCount: number;
}

export function Header({ activeView, onNavigate, onNewDownload, historyCount }: HeaderProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'downloader', label: 'İndirici' },
    {
      id: 'history',
      label: historyCount > 0 ? `İndirme Geçmişi (${historyCount})` : 'İndirme Geçmişi',
    },
    { id: 'guide', label: 'Vercel Rehberi' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('downloader')}
          className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F4C81] rounded-sm"
        >
          MedyaAl
        </button>

        <nav aria-label="Ana menü" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81] rounded-sm ${
                  isActive ? 'text-[#0F4C81]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#0F4C81]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNewDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B3A63] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Yeni İndirme
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobil menü"
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#E2E8F0] px-4"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'text-[#0F4C81]' : 'text-[#475569]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#0F4C81]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
