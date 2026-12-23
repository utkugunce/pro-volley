"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ClipboardCheck, ExternalLink, Search, Printer } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Kadinlar2LigMetadata } from "@/types/kadinlar2Lig";
import { triggerHaptic } from "@/utils/haptics";
import { SettingsControls } from "@/components/SettingsControls";
import { formatSyncDateTime } from "@/utils/formatSyncDate";
import { LeagueSwitcher } from "@/components/layout/LeagueSwitcher";
import {
  getVolleyboxTournamentMatchesUrl,
  toVolleyboxMatchesUrl,
} from "@/utils/volleyboxWorkbench";

export type ProLeagueHeaderTabKey =
  | "home"
  | "results"
  | "today"
  | "fixtures"
  | "standings"
  | "statu";

export interface ProLeagueHeaderConfig {
  activeLeague: "sultanlar" | "1-lig" | "2-lig";
  leagueName: string;
  searchTitle: string;
  navAriaLabel: string;
  fallbackTvfUrl: string;
  fallbackTotalMatches: number;
  headerWrapBreakpointClass: string;
  rightControlsClass: string;
}

export interface ProLeagueHeaderProps<TTab extends string> {
  metadata: Kadinlar2LigMetadata;
  config: ProLeagueHeaderConfig;
  activeTab: TTab;
  onSelectTab: (tab: TTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  todayMatchesCount?: number;
  resultsCount?: number;
  onOpenSearch?: () => void;
  /** BrandLogo ve LeagueSwitcher yanında gösterilecek lig rozeti veya grup seçici */
  leftSlot?: React.ReactNode;
}

const TAB_DEFS: { key: ProLeagueHeaderTabKey; label: string }[] = [
  { key: "home", label: "ANASAYFA" },
  { key: "results", label: "SONUÇLAR" },
  { key: "today", label: "GÜNÜN MAÇLARI" },
  { key: "fixtures", label: "FİKSTÜR" },
  { key: "standings", label: "PUAN DURUMU" },
  { key: "statu", label: "STATÜ" },
];

export function ProLeagueHeader<TTab extends string>({
  metadata,
  config,
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  todayMatchesCount = 0,
  resultsCount = 0,
  onOpenSearch,
  leftSlot,
}: ProLeagueHeaderProps<TTab>) {
  const [showLinksModal, setShowLinksModal] = useState(false);
  const syncDateTime = metadata?.guncellenme_zamani
    ? formatSyncDateTime(metadata.guncellenme_zamani)
    : null;
  const vbMatchesUrl =
    getVolleyboxTournamentMatchesUrl(config.leagueName, "Türkiye") ||
    toVolleyboxMatchesUrl(metadata?.resmi_kaynaklar?.volleybox_turnuva);

  return (
    <header className="bg-canvas text-white sticky top-0 z-30 border-b border-line/70 pt-[env(safe-area-inset-top,0px)]">
      {/* 1. Üst Global Bar */}
      <div
        className={`max-w-screen-2xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap ${config.headerWrapBreakpointClass} items-center justify-between border-b border-line/50 gap-x-2.5 gap-y-1.5`}
      >
        <div
          className={`flex items-center gap-2.5 sm:gap-3 flex-wrap ${config.headerWrapBreakpointClass} [&>*:not(.hdr-tagline)]:shrink-0`}
        >
          <BrandLogo onClick={() => onSelectTab("home" as TTab)} />
          <LeagueSwitcher activeLeague={config.activeLeague} />
          {leftSlot}
        </div>

        {/* Sağ Taraf: Arama, Kokpit, Kaynaklar, Son Çekim, Ayarlar, Yazdır */}
        <div className={`flex items-center gap-1.5 sm:gap-2 ml-auto ${config.rightControlsClass}`}>
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface-raised text-ink-2 hover:text-white border border-line/60 transition-colors active:scale-[0.98] cursor-pointer"
              title={config.searchTitle}
            >
              <Search size={13} className="text-ink-3" />
              <span className="hidden md:inline font-medium text-[11px]">Hızlı Arama</span>
              <kbd className="hidden md:inline-flex items-center text-[9px] font-mono text-ink-3 px-1">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Volleybox Kokpit Kısayolu */}
          <Link
            href="/volleybox"
            prefetch={false}
            className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors active:scale-[0.98]"
            title="TVF → Volleybox Maç Giriş Kokpiti"
          >
            <ClipboardCheck size={13} className="text-emerald-400" />
            <span className="hidden sm:inline">Kokpit</span>
          </Link>

          {/* Resmi Kaynaklar Dropdown / Buton */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLinksModal((prev) => !prev)}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface-raised text-ink-2 hover:text-white border border-line/60 transition-colors cursor-pointer"
              title="Resmi TVF ve Volleybox Sayfaları"
            >
              <ExternalLink size={12} className="text-primary" />
              <span className="hidden lg:inline text-[11px] font-medium">Kaynaklar</span>
            </button>

            {showLinksModal && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowLinksModal(false)} />
                <div className="absolute right-0 mt-2 w-72 bg-surface-raised border border-line rounded-xl shadow-xl p-2 z-50 text-xs">
                  <div className="p-2 border-b border-line">
                    <p className="font-bold text-ink">{config.leagueName}</p>
                    <p className="text-[11px] text-ink-3">Resmi TVF ve Volleybox Verileri</p>
                  </div>
                  <div className="py-1">
                    {vbMatchesUrl && (
                      <a
                        href={vbMatchesUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-surface text-emerald-300 hover:text-emerald-200 font-semibold transition-colors"
                      >
                        <span>Volleybox Turnuva (Maçlar Sekmesi)</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    <a
                      href={metadata?.resmi_kaynaklar?.tvf_puan_durumu || config.fallbackTvfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-surface text-ink hover:text-primary transition-colors"
                    >
                      <span>TVF Resmi Puan Durumu</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href={metadata?.resmi_kaynaklar?.tvf_fikstur || config.fallbackTvfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-surface text-ink hover:text-primary transition-colors"
                    >
                      <span>TVF Resmi Fikstür</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href="https://women.volleybox.net/tr/tournaments/turkey"
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-surface text-ink hover:text-primary transition-colors"
                    >
                      <span>Volleybox Türkiye Turnuvaları</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Son Güncelleme Rozeti */}
          {syncDateTime && (
            <div
              className="hidden min-[1100px]:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface text-[11px] font-mono text-ink-3 border border-line/60"
              title={`Son otomatik TVF senkronizasyonu: ${syncDateTime.full}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>TVF Canlı: {syncDateTime.full}</span>
            </div>
          )}

          {/* Ayarlar & Yazdır */}
          <div className="flex items-center gap-1">
            <SettingsControls />
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Yazdır"
              className="p-1.5 rounded-lg bg-surface hover:bg-surface-raised text-ink-2 hover:text-white border border-line/60 transition-colors cursor-pointer hidden sm:flex"
              title="Sayfayı Yazdır (Ctrl + P)"
            >
              <Printer size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. ANA SEKMELER */}
      <div className="max-w-screen-2xl mx-auto px-2 sm:px-4 flex items-center justify-between gap-2">
        <nav
          aria-label={config.navAriaLabel}
          className="flex items-center gap-1 sm:gap-2 text-[11px] sm:text-xs font-semibold overflow-x-auto no-scrollbar"
        >
          {TAB_DEFS.map(({ key, label }) => {
            const count =
              key === "results"
                ? resultsCount > 0
                  ? resultsCount
                  : null
                : key === "today"
                ? todayMatchesCount > 0
                  ? todayMatchesCount
                  : null
                : key === "fixtures"
                ? metadata?.toplam_mac_sayisi || config.fallbackTotalMatches
                : null;

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  triggerHaptic();
                  onSelectTab(key as TTab);
                }}
                className={`flex items-center gap-1.5 py-2.5 px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer whitespace-nowrap duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === key
                    ? "border-primary text-white"
                    : "border-transparent text-ink-2 hover:text-white"
                }`}
              >
                <span>{label}</span>
                {count !== null && (
                  <span className="text-[10px] font-display font-medium tabular-nums text-ink-3">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Canlı Filtreleme Arama Input (Masaüstü) */}
        <div className="relative hidden lg:block w-48 shrink-0 py-1">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Takım, salon ara..."
            className="w-full bg-surface border border-line/60 rounded-lg pl-7 pr-2.5 py-1 text-xs text-ink placeholder-ink-3 focus:outline-none focus:border-primary/40 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-3 hover:text-white px-1 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
