"use client";

import React from "react";
import { Trophy } from "lucide-react";
import { Kadinlar2LigMetadata } from "@/types/kadinlar2Lig";
import { SultanlarTabType } from "@/utils/sultanlarLigiRoutes";
import {
  ProLeagueHeader,
  type ProLeagueHeaderConfig,
} from "@/components/layout/ProLeagueHeader";

const SULTANLAR_HEADER_CONFIG: ProLeagueHeaderConfig = {
  activeLeague: "sultanlar",
  leagueName: "Vodafone Sultanlar Ligi",
  searchTitle: "Vodafone Sultanlar Ligi Takım, Maç ve Salon Arama (Ctrl + K)",
  navAriaLabel: "Sultanlar Ligi Sekmeleri",
  fallbackTvfUrl: "https://tvf.org.tr/lig/sultanlar-ligi",
  fallbackTotalMatches: 77,
  headerWrapBreakpointClass: "min-[1360px]:flex-nowrap",
  rightControlsClass: "shrink-0",
};

interface SultanlarLigiHeaderProps {
  metadata: Kadinlar2LigMetadata;
  activeTab: SultanlarTabType;
  onSelectTab: (tab: SultanlarTabType) => void;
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

export const SultanlarLigiHeader: React.FC<SultanlarLigiHeaderProps> = (props) => (
  <ProLeagueHeader
    metadata={props.metadata}
    config={SULTANLAR_HEADER_CONFIG}
    activeTab={props.activeTab}
    onSelectTab={props.onSelectTab}
    searchQuery={props.searchQuery}
    onSearchChange={props.onSearchChange}
    todayMatchesCount={props.todayMatchesCount}
    resultsCount={props.resultsCount}
    onOpenSearch={props.onOpenSearch}
    leftSlot={
      <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface text-xs font-semibold text-white border border-line/60">
        <Trophy size={13} className="text-amber-400" />
        <span>14 Takım • Tek Grup</span>
      </div>
    }
  />
);
