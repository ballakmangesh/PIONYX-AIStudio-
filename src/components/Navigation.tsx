import { useState } from 'react';
import {
  Search,
  Package,
  GitCompareArrows,
  Clock,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import type {
  ActiveTab,
  CloudAccountUser,
  IntroLanguage,
  PiAuthenticatedUser,
} from '../types/pionyx';
import { t } from '../lib/i18n';

interface NavigationProps {
  activeTab: ActiveTab;
  language: IntroLanguage;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenCreate: () => void;
  matchCount: number;
  piUser: PiAuthenticatedUser | null;
  cloudUser: CloudAccountUser | null;
  onReturnWelcome: () => void;
}

const EMBLEM_IMAGE = '/src/assets/images/pionyx_emblem_1795710788844.jpg';

export function Navigation({
  activeTab,
  language,
  onSelectTab,
  onOpenCreate,
  matchCount,
  piUser,
  cloudUser,
  onReturnWelcome,
}: NavigationProps) {
  const [emblemError, setEmblemError] = useState(false);

  const accountDesktopLabel = piUser
    ? `@${piUser.username}`
    : cloudUser
      ? cloudUser.displayName.split(' ')[0]
      : t(language, 'navAccount');

  const navItems: {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: typeof Search;
    count?: number;
  }[] = [
    { id: 'need', label: t(language, 'navNeed'), mobileLabel: t(language, 'navNeed'), icon: Search },
    {
      id: 'offer',
      label: t(language, 'navOffer'),
      mobileLabel: t(language, 'navOffer'),
      icon: Package,
    },
    {
      id: 'matches',
      label: t(language, 'navMatches'),
      mobileLabel: t(language, 'navMatches'),
      icon: GitCompareArrows,
      count: matchCount,
    },
    {
      id: 'history',
      label: t(language, 'navHistory'),
      mobileLabel: t(language, 'navHistory'),
      icon: Clock,
    },
    {
      id: 'account',
      label: accountDesktopLabel,
      mobileLabel: t(language, 'navAccount'),
      icon: ShieldCheck,
    },
  ];

  return (
    <>
      {/* Desktop Top Bar — strict 3-zone contract */}
      <header className="hidden md:block sticky top-0 z-30 bg-[#0B0812]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={onReturnWelcome}
            className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]"
          >
            <span className="h-8 w-8 rounded-lg overflow-hidden border border-white/15 bg-[#141020] flex items-center justify-center shrink-0">
              {!emblemError ? (
                <img
                  src={EMBLEM_IMAGE}
                  alt="PIONYX"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-mono text-sm font-semibold text-[#F6CA65]">π</span>
              )}
            </span>
            <span>PIONYX</span>
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav aria-label="Primary navigation" className="flex items-center gap-7">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A78BFA] ${
                    isActive ? 'text-white' : 'text-[#A89FC2] hover:text-[#F4F1FA]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 max-w-[140px]">
                    <span className="truncate">{item.label}</span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono text-xs tabular-nums text-[#F6CA65]">
                        {item.count}
                      </span>
                    )}
                  </span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#E8B143]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenCreate}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'postCta')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] px-4 bg-[#0B0812]/92 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onReturnWelcome}
          className="min-h-[44px] flex items-center gap-2.5 text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="h-7 w-7 rounded-lg overflow-hidden border border-white/15 bg-[#141020] flex items-center justify-center shrink-0">
            {!emblemError ? (
              <img
                src={EMBLEM_IMAGE}
                alt="PIONYX"
                referrerPolicy="no-referrer"
                onError={() => setEmblemError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-mono text-xs font-semibold text-[#F6CA65]">π</span>
            )}
          </span>
          <span>PIONYX</span>
        </button>

        <button
          type="button"
          onClick={onOpenCreate}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#7C3AED] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{t(language, 'postCta')}</span>
        </button>
      </header>

      {/* Mobile Fixed Bottom Tab Bar (60px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0812]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-center px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#F6CA65]' : 'text-[#968CB3]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="absolute -top-1.5 -right-3 font-mono text-[10px] font-semibold tabular-nums text-[#F6CA65]">
                      {item.count}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
