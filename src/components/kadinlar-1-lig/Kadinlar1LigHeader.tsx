"use client";

import React from "react";
import { Kadinlar2LigMetadata } from "@/types/kadinlar2Lig";
import { Kadinlar1LigTabType } from "@/utils/kadinlar1LigRoutes";
import {
  ProLeagueHeader,
  type ProLeagueHeaderConfig,
} from "@/components/layout/ProLeagueHeader";

const K1_HEADER_CONFIG: ProLeagueHeaderConfig = {
  activeLeague: "1-lig",
  leagueName: "Arabica Coffee House Kadınlar Voleybol 1. Ligi",
  searchTitle: "Arabica Coffee House Kadınlar Voleybol 1. Ligi Takım, Maç ve Salon Arama (Ctrl + K)",
  navAriaLabel: "1. Lig Sekmeleri",
  fallbackTvfUrl: "https://tvf.org.tr/lig/kadinlar-1-ligi",
  fallbackTotalMatches: 130,
  headerWrapBreakpointClass: "min-[1200px]:flex-nowrap min-[1200px]:min-w-0",
  rightControlsClass: "min-w-0",
};

interface Kadinlar1LigHeaderProps {
  metadata: Kadinlar2LigMetadata;
  activeTab: Kadinlar1LigTabType;
  selectedGroup: number | "all";
  onSelectGroup: (group: number | "all") => void;
  onSelectTab: (tab: Kadinlar1LigTabType) => void;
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

export const Kadinlar1LigHeader: React.FC<Kadinlar1LigHeaderProps> = ({
  selectedGroup,
  onSelectGroup,
  ...props
}) => (
  <ProLeagueHeader
    metadata={props.metadata}
    config={K1_HEADER_CONFIG}
    activeTab={props.activeTab}
    onSelectTab={props.onSelectTab}
    searchQuery={props.searchQuery}
    onSearchChange={props.onSearchChange}
    todayMatchesCount={props.todayMatchesCount}
    resultsCount={props.resultsCount}
    onOpenSearch={props.onOpenSearch}
    leftSlot={
      <div className="relative">
        <select
          value={selectedGroup}
          onChange={(e) => {
            const v = e.target.value === "all" ? "all" : Number(e.target.value);
            onSelectGroup(v as number | "all");
          }}
          aria-label="1. Lig Grup Seçici"
          className="bg-surface hover:bg-surface-raised text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-line/70 transition-colors cursor-pointer focus:outline-none focus:border-primary shadow-xs"
        >
          <option value="all">Tüm Gruplar (28 Takım)</option>
          <option value={1}>A Grubu (14 Takım)</option>
          <option value={2}>B Grubu (14 Takım)</option>
        </select>
      </div>
    }
  />
);
