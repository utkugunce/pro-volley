"use client";

import React from "react";
import { Kadinlar2LigMetadata } from "@/types/kadinlar2Lig";
import {
  ProLeagueHeader,
  type ProLeagueHeaderConfig,
} from "@/components/layout/ProLeagueHeader";

export type Kadinlar2LigTabType =
  | "home"
  | "today"
  | "results"
  | "fixtures"
  | "standings"
  | "leaders"
  | "teams"
  | "karsilastir"
  | "statu";

const K2_HEADER_CONFIG: ProLeagueHeaderConfig = {
  activeLeague: "2-lig",
  leagueName: "Kadınlar 2. Ligi",
  searchTitle: "Kadınlar 2. Ligi Takım, Maç ve Salon Arama (Ctrl + K)",
  navAriaLabel: "2. Lig Sekmeleri",
  fallbackTvfUrl: "https://tvf.org.tr/lig/kadinlar-2-ligi",
  fallbackTotalMatches: 1100,
  headerWrapBreakpointClass: "min-[1200px]:flex-nowrap min-[1200px]:min-w-0",
  rightControlsClass: "min-w-0",
};

const GROUP_OPTIONS = Array.from({ length: 16 }, (_, i) => i + 1);

interface Kadinlar2LigHeaderProps {
  metadata: Kadinlar2LigMetadata;
  activeTab: Kadinlar2LigTabType;
  selectedGroup?: number | "all";
  onSelectGroup?: (group: number | "all") => void;
  onSelectTab: (tab: Kadinlar2LigTabType) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isLoading?: boolean;
  todayMatchesCount?: number;
  resultsCount?: number;
  /** @deprecated Favorites UI removed */
  favoritesCount?: number;
  /** @deprecated Favorites UI removed */
  showOnlyFavorites?: boolean;
  /** @deprecated Favorites UI removed */
  onToggleFavoritesOnly?: () => void;
  onOpenSearch?: () => void;
}

export const Kadinlar2LigHeader: React.FC<Kadinlar2LigHeaderProps> = ({
  selectedGroup = "all",
  onSelectGroup,
  ...props
}) => (
  <ProLeagueHeader
    metadata={props.metadata}
    config={K2_HEADER_CONFIG}
    activeTab={props.activeTab}
    onSelectTab={props.onSelectTab}
    searchQuery={props.searchQuery}
    onSearchChange={props.onSearchChange}
    todayMatchesCount={props.todayMatchesCount}
    resultsCount={props.resultsCount}
    onOpenSearch={props.onOpenSearch}
    leftSlot={
      onSelectGroup ? (
        <div className="relative">
          <select
            value={selectedGroup ?? "all"}
            onChange={(e) => {
              const v = e.target.value === "all" ? "all" : Number(e.target.value);
              onSelectGroup(v as number | "all");
            }}
            aria-label="2. Lig Grup Seçici"
            className="bg-surface hover:bg-surface-raised text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-line/70 transition-colors cursor-pointer focus:outline-none focus:border-primary shadow-xs"
          >
            <option value="all">Tüm Gruplar (16 Grup)</option>
            {GROUP_OPTIONS.map((gNo) => (
              <option key={gNo} value={gNo}>
                {gNo}. Grup
              </option>
            ))}
          </select>
        </div>
      ) : undefined
    }
  />
);
