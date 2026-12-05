import React from 'react';
import { ArrowLeft, Plus, Search, X } from 'lucide-react';

interface MasterDetailLayoutProps {
  title: string;
  subtitle?: string;
  countLabel?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  addButtonLabel?: string;
  onAddNew?: () => void;
  topSlot?: React.ReactNode;
  listContent: React.ReactNode;
  detailContent: React.ReactNode;
  mobileShowDetail: boolean;
  onMobileBack: () => void;
  mobileBackLabel?: string;
  leftWidthClass?: string;
  detailClassName?: string;
}

export const MasterDetailLayout: React.FC<MasterDetailLayoutProps> = ({
  title,
  subtitle,
  countLabel,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Cari data...',
  addButtonLabel = 'Tambah Baru',
  onAddNew,
  topSlot,
  listContent,
  detailContent,
  mobileShowDetail,
  onMobileBack,
  mobileBackLabel = 'Kembali ke Daftar',
  leftWidthClass = 'w-full lg:w-[380px] xl:w-[420px]',
  detailClassName = 'p-4 sm:p-6 xl:p-8',
}) => {
  return (
    <div className="w-full h-full flex flex-col lg:flex-row overflow-hidden bg-slate-50 dark:bg-slate-950 print:block print:h-auto print:overflow-visible">
      {/* LEFT PANEL: MASTER LIST */}
      <section
        aria-label={`Daftar ${title}`}
        className={`${leftWidthClass} shrink-0 border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full min-h-0 print:hidden ${
          mobileShowDetail ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Sticky Master Header & Search/Action Bar */}
        <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shrink-0">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {title}
                </h2>
                {countLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold tabular-nums shrink-0">
                    {countLabel}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            {onAddNew && (
              <button
                type="button"
                onClick={onAddNew}
                className="px-3.5 py-2 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{addButtonLabel}</span>
              </button>
            )}
          </div>

          {topSlot}

          {onSearchChange && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full min-h-[44px] md:min-h-0 pl-9 pr-9 py-2 text-base md:text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-colors"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Master Items */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 pb-28 lg:pb-4 pb-safe-dock">
          {listContent}
        </div>
      </section>

      {/* RIGHT PANEL: DETAIL & WORKSPACE */}
      <section
        aria-label={`Detail ${title}`}
        className={`flex-1 min-w-0 bg-slate-50/60 dark:bg-slate-950/60 overflow-y-auto h-full min-h-0 pb-28 lg:pb-8 pb-safe-dock print:overflow-visible print:h-auto print:bg-white print:p-0 ${
          mobileShowDetail ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
        }`}
      >
        {/* Mobile Back to List Header */}
        <div className="lg:hidden sticky top-0 z-20 px-3 py-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 print:hidden shrink-0">
          <button
            type="button"
            onClick={onMobileBack}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{mobileBackLabel}</span>
          </button>
          <span className="text-[11px] font-semibold text-slate-400 truncate max-w-[140px]">
            {title}
          </span>
        </div>

        <div className={`flex-1 min-w-0 ${detailClassName} print:p-0`}>
          {detailContent}
        </div>
      </section>
    </div>
  );
};
