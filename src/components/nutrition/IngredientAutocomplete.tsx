import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, ChevronDown, Check } from 'lucide-react';

export interface AutocompleteOption<T = unknown> {
  id: string;
  label: string;
  category?: string;
  meta?: string;
  searchText?: string;
  data: T;
}

interface IngredientAutocompleteProps<T = unknown> {
  value: string;
  options: AutocompleteOption<T>[];
  onChange: (value: string) => void;
  onSelect: (option: AutocompleteOption<T>) => void;
  onClear?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  emptyCustomHint?: string;
  ariaLabel?: string;
}

function renderHighlightedText(text: string, rawQuery: string, isHighlighted: boolean) {
  const query = rawQuery.trim();
  if (!query) {
    return <span>{text}</span>;
  }

  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerQuery);
  if (matchIdx === -1) {
    return <span>{text}</span>;
  }

  const before = text.slice(0, matchIdx);
  const matched = text.slice(matchIdx, matchIdx + query.length);
  const after = text.slice(matchIdx + query.length);

  return (
    <span>
      {before}
      <strong
        className={
          isHighlighted
            ? 'font-extrabold text-emerald-800 dark:text-emerald-200 underline decoration-emerald-500/60 underline-offset-2'
            : 'font-extrabold text-emerald-700 dark:text-emerald-300'
        }
      >
        {matched}
      </strong>
      {after}
    </span>
  );
}

export function IngredientAutocomplete<T = unknown>({
  value,
  options,
  onChange,
  onSelect,
  onClear,
  placeholder = 'Ketik / cari bahan baku...',
  disabled = false,
  className = '',
  inputClassName = '',
  emptyCustomHint = 'Lanjut ketik atau tekan Enter untuk memakai nama bahan kustom',
  ariaLabel = 'Cari dan pilih bahan baku',
}: IngredientAutocompleteProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [dropdownStyle, setDropdownStyle] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useRef(`autocomplete-listbox-${Math.random().toString(36).slice(2, 9)}`).current;

  const trimmedQuery = value.trim().toLowerCase();

  const MAX_VISIBLE_OPTIONS = 120;

  // Prioritize startsWith matches at the top, followed by secondary includes/keyword matches
  const {
    startsWithTotal,
    secondaryTotal,
    visibleStartsWith,
    visibleSecondary,
    visibleFlatOptions,
    totalMatches,
  } = useMemo(() => {
    if (!trimmedQuery) {
      const sortedAll = [...options].sort((a, b) =>
        a.label.localeCompare(b.label, 'id', { sensitivity: 'base' })
      );
      const sliced = sortedAll.slice(0, MAX_VISIBLE_OPTIONS);
      return {
        startsWithTotal: sortedAll.length,
        secondaryTotal: 0,
        visibleStartsWith: sliced,
        visibleSecondary: [] as AutocompleteOption<T>[],
        visibleFlatOptions: sliced,
        totalMatches: sortedAll.length,
      };
    }

    const starts: AutocompleteOption<T>[] = [];
    const secondary: AutocompleteOption<T>[] = [];

    for (const opt of options) {
      const labelLower = opt.label.toLowerCase();
      if (labelLower.startsWith(trimmedQuery)) {
        starts.push(opt);
      } else {
        const haystack = `${labelLower} ${(opt.category || '').toLowerCase()} ${(opt.searchText || '').toLowerCase()}`;
        if (haystack.includes(trimmedQuery)) {
          secondary.push(opt);
        }
      }
    }

    starts.sort((a, b) => {
      const aExact = a.label.toLowerCase() === trimmedQuery ? 0 : 1;
      const bExact = b.label.toLowerCase() === trimmedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      return a.label.localeCompare(b.label, 'id', { sensitivity: 'base' });
    });

    secondary.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));

    const visStarts = starts.slice(0, MAX_VISIBLE_OPTIONS);
    const remainingSlots = Math.max(0, MAX_VISIBLE_OPTIONS - visStarts.length);
    const visSecondary = secondary.slice(0, remainingSlots);

    return {
      startsWithTotal: starts.length,
      secondaryTotal: secondary.length,
      visibleStartsWith: visStarts,
      visibleSecondary: visSecondary,
      visibleFlatOptions: [...visStarts, ...visSecondary],
      totalMatches: starts.length + secondary.length,
    };
  }, [options, trimmedQuery]);

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const viewportWidth = vv ? vv.width : window.innerWidth;
    const viewportHeight = vv ? vv.height : window.innerHeight;
    const offsetTop = vv ? vv.offsetTop : 0;
    const offsetLeft = vv ? vv.offsetLeft : 0;

    const margin = 8;
    const desiredMinWidth = viewportWidth < 640 ? Math.min(320, viewportWidth - margin * 2) : 300;
    const width = Math.min(Math.max(rect.width, desiredMinWidth), viewportWidth - margin * 2);

    let left = rect.left;
    if (left + width > offsetLeft + viewportWidth - margin) {
      left = Math.max(offsetLeft + margin, offsetLeft + viewportWidth - width - margin);
    }
    if (left < offsetLeft + margin) {
      left = offsetLeft + margin;
    }

    const spaceBelow = offsetTop + viewportHeight - rect.bottom - margin;
    const spaceAbove = rect.top - offsetTop - margin;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(140, Math.min(280, availableSpace - 6));

    setDropdownStyle({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      maxHeight,
      openUpward,
    });
  }, []);

  // Recompute dropdown position on open, resize, scroll, or mobile virtual keyboard changes
  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = () => {
      updatePosition();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleScrollOrResize);
      vv.addEventListener('scroll', handleScrollOrResize);
    }

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      if (vv) {
        vv.removeEventListener('resize', handleScrollOrResize);
        vv.removeEventListener('scroll', handleScrollOrResize);
      }
    };
  }, [isOpen, updatePosition, visibleFlatOptions.length]);

  // Close when clicking/tapping outside both input container and portal dropdown
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsidePointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      setIsOpen(false);
      setHighlightedIndex(-1);
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [isOpen]);

  // Keep highlighted option scrolled into view during keyboard navigation
  useEffect(() => {
    if (!isOpen || highlightedIndex < 0) return;
    const targetEl = itemRefs.current[highlightedIndex];
    if (targetEl) {
      targetEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  // Reset highlighted index when filtered list shrinks
  useEffect(() => {
    if (highlightedIndex >= visibleFlatOptions.length) {
      setHighlightedIndex(visibleFlatOptions.length > 0 ? 0 : -1);
    }
  }, [visibleFlatOptions.length, highlightedIndex]);

  const handleSelectOption = (option: AutocompleteOption<T>) => {
    onSelect(option);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleClearInput = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onChange('');
    onClear?.();
    setIsOpen(true);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const handleToggleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        inputRef.current?.focus();
      }
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(visibleFlatOptions.length > 0 ? 0 : -1);
      } else if (visibleFlatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % visibleFlatOptions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(visibleFlatOptions.length > 0 ? visibleFlatOptions.length - 1 : -1);
      } else if (visibleFlatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev <= 0 ? visibleFlatOptions.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Enter') {
      if (isOpen) {
        e.preventDefault();
        if (highlightedIndex >= 0 && visibleFlatOptions[highlightedIndex]) {
          handleSelectOption(visibleFlatOptions[highlightedIndex]);
        } else {
          setIsOpen(false);
          setHighlightedIndex(-1);
        }
      }
      return;
    }

    if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
      return;
    }

    if (e.key === 'Tab') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const normalizedValueLower = value.trim().toLowerCase();

  const renderOptionButton = (opt: AutocompleteOption<T>, flatIdx: number) => {
    const isHighlighted = flatIdx === highlightedIndex;
    const isSelected = Boolean(normalizedValueLower && opt.label.toLowerCase() === normalizedValueLower);

    return (
      <button
        key={opt.id}
        ref={(el) => {
          itemRefs.current[flatIdx] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        onMouseDown={(e) => {
          // Prevent input blur before selection fires
          e.preventDefault();
        }}
        onMouseEnter={() => setHighlightedIndex(flatIdx)}
        onClick={() => handleSelectOption(opt)}
        className={`w-full text-left px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] flex items-start justify-between gap-2 transition-colors duration-100 cursor-pointer border-b border-slate-100/80 dark:border-slate-800/70 last:border-b-0 ${
          isHighlighted
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-slate-900 dark:text-slate-100'
            : isSelected
            ? 'bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100'
            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs leading-snug">
            <span className="font-medium truncate">
              {renderHighlightedText(opt.label, value, isHighlighted)}
            </span>
          </div>
          {(opt.category || opt.meta) && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
              {opt.category ? <span>{opt.category}</span> : null}
              {opt.category && opt.meta ? <span className="mx-1 text-slate-300 dark:text-slate-600">·</span> : null}
              {opt.meta ? <span>{opt.meta}</span> : null}
            </div>
          )}
        </div>
        {isSelected && (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        )}
      </button>
    );
  };

  itemRefs.current = [];

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none shrink-0" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-label={ariaLabel}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
            }
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal);
            if (!isOpen) setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full min-h-[44px] sm:min-h-[34px] pl-7 ${
            value && !disabled ? 'pr-14' : 'pr-8'
          } py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-colors ${inputClassName}`}
        />

        <div className="absolute right-1 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearInput}
              aria-label="Bersihkan pilihan bahan baku"
              title="Bersihkan bahan baku"
              className="w-7 h-7 sm:w-5 sm:h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {!disabled && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleToggleOpen}
              aria-label={isOpen ? 'Tutup daftar bahan baku' : 'Buka daftar bahan baku'}
              title={isOpen ? 'Tutup daftar' : 'Lihat semua bahan baku'}
              className="w-7 h-7 sm:w-5 sm:h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {isOpen &&
        dropdownStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: dropdownStyle.top,
              left: dropdownStyle.left,
              width: dropdownStyle.width,
              maxHeight: dropdownStyle.maxHeight,
              transform: dropdownStyle.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="z-[90] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-y-auto overscroll-contain animate-in fade-in duration-100"
          >
            {visibleFlatOptions.length === 0 ? (
              <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Tidak ada kecocokan di master bahan
                </div>
                <div className="text-[11px] leading-relaxed">{emptyCustomHint}</div>
              </div>
            ) : (
              <div>
                {trimmedQuery && visibleStartsWith.length > 0 && (
                  <div>
                    <div className="sticky top-0 z-10 px-3 py-1.5 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-700/80 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                      <span>Diawali &ldquo;{value.trim()}&rdquo;</span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {startsWithTotal.toLocaleString('id-ID')}
                      </span>
                    </div>
                    {visibleStartsWith.map((opt, idx) => renderOptionButton(opt, idx))}
                  </div>
                )}

                {!trimmedQuery &&
                  visibleStartsWith.map((opt, idx) => renderOptionButton(opt, idx))}

                {trimmedQuery && visibleSecondary.length > 0 && (
                  <div>
                    <div className="sticky top-0 z-10 px-3 py-1.5 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-xs border-y border-slate-200/80 dark:border-slate-700/80 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>Kecocokan Lanjutan</span>
                      <span className="tabular-nums">{secondaryTotal.toLocaleString('id-ID')}</span>
                    </div>
                    {visibleSecondary.map((opt, idx) =>
                      renderOptionButton(opt, visibleStartsWith.length + idx)
                    )}
                  </div>
                )}

                {totalMatches > visibleFlatOptions.length && (
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200/80 dark:border-slate-700/80 text-[10px] font-medium text-slate-500 dark:text-slate-400 text-center">
                    Menampilkan {visibleFlatOptions.length} dari{' '}
                    {totalMatches.toLocaleString('id-ID')} hasil — ketik nama bahan untuk menyaring lebih spesifik
                  </div>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
