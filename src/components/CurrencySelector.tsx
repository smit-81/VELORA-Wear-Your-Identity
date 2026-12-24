import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  CURRENCIES,
  CURRENCY_GROUP_LABELS,
  type CurrencyCode,
  type CurrencyGroup,
  filterCurrencies,
  getCurrencyMeta,
} from '../utils/currency.ts';

interface CurrencySelectorProps {
  variant?: 'navbar' | 'footer' | 'mobile';
}

const GROUP_ORDER: CurrencyGroup[] = ['rupees', 'major-dollars', 'world-dollars'];

export const CurrencySelector: React.FC<CurrencySelectorProps> = ({ variant = 'navbar' }) => {
  const { currency, setCurrency, showToast } = useStore();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeMeta = getCurrencyMeta(currency);

  const groupedCurrencies = useMemo(() => {
    const matches = filterCurrencies(search);
    return GROUP_ORDER.map((group) => ({
      group,
      label: CURRENCY_GROUP_LABELS[group],
      items: matches.filter((c) => c.group === group),
    })).filter((section) => section.items.length > 0);
  }, [search]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [open]);

  const handleSelect = (code: CurrencyCode) => {
    const meta = getCurrencyMeta(code);
    setCurrency(code);
    setOpen(false);
    setSearch('');
    showToast(`Currency updated to ${meta.name} (${meta.code} ${meta.symbol})`, 'neutral');
  };

  if (variant === 'footer' || variant === 'mobile') {
    const isDark = variant === 'footer';
    const selectId = isDark ? 'footer-currency-select' : 'mobile-currency-select';

    return (
      <div className={isDark ? 'flex items-center gap-2' : 'space-y-2'}>
        <label
          htmlFor={selectId}
          className={
            isDark
              ? 'inline-flex items-center gap-1.5 text-xs text-white/60 whitespace-nowrap'
              : 'inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#444444]'
          }
        >
          <Globe className="h-3.5 w-3.5" />
          Currency
        </label>
        <select
          id={selectId}
          value={currency}
          onChange={(e) => handleSelect(e.target.value as CurrencyCode)}
          className={
            isDark
              ? 'h-8 border border-white/25 bg-[#111111] px-2.5 text-xs text-white focus:border-white focus:outline-none cursor-pointer'
              : 'h-10 w-full border border-black/20 bg-white px-3 text-xs font-medium text-[#111111] focus:border-[#111111] focus:outline-none'
          }
        >
          {GROUP_ORDER.map((group) => (
            <optgroup
              key={group}
              label={CURRENCY_GROUP_LABELS[group]}
              className={isDark ? 'bg-[#111111] text-white' : 'bg-white text-[#111111]'}
            >
              {CURRENCIES.filter((c) => c.group === group).map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} ({item.symbol}) — {item.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Select currency (current: ${activeMeta.name} ${activeMeta.code})`}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-10 items-center gap-1.5 border border-black/15 bg-white px-2.5 text-xs font-medium tracking-wider text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] whitespace-nowrap"
      >
        <Globe className="h-3.5 w-3.5 text-[#444444]" />
        <span className="tabular-nums">{activeMeta.code}</span>
        <span className="text-[#444444]">{activeMeta.symbol}</span>
        <ChevronDown
          className={`h-3 w-3 text-[#444444] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 border border-black/15 bg-white shadow-xl z-50">
          <div className="border-b border-black/10 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
                Display Currency
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close currency menu"
                className="text-[#444444] hover:text-[#111111]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#444444]/60" />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rupee, USD, CAD, AUD..."
                aria-label="Filter currencies"
                className="w-full border border-black/15 bg-[#F5F5F5] py-2 pl-8 pr-3 text-xs text-[#111111] placeholder:text-[#444444]/60 focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div
            role="listbox"
            aria-label="Available currencies"
            className="max-h-80 overflow-y-auto py-2"
          >
            {groupedCurrencies.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#444444]">
                No currency matched &ldquo;{search}&rdquo;.
              </p>
            ) : (
              groupedCurrencies.map((section) => (
                <div key={section.group} className="mb-2 last:mb-0">
                  <p className="px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#444444]/80 bg-[#F5F5F5]">
                    {section.label}
                  </p>
                  <ul>
                    {section.items.map((item) => {
                      const selected = item.code === currency;
                      return (
                        <li key={item.code}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => handleSelect(item.code)}
                            className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition-colors ${
                              selected
                                ? 'bg-[#111111] text-white'
                                : 'text-[#111111] hover:bg-[#F5F5F5]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-num font-semibold w-9 shrink-0">
                                {item.code}
                              </span>
                              <span
                                className={`truncate ${
                                  selected ? 'text-white/90' : 'text-[#444444]'
                                }`}
                              >
                                {item.name}
                              </span>
                            </span>
                            <span className="ml-2 flex items-center gap-2 shrink-0 tabular-nums font-medium">
                              <span>{item.symbol}</span>
                              {selected && <Check className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-black/10 bg-[#F5F5F5] px-3.5 py-2.5 text-[11px] leading-snug text-[#444444]">
            Prices converted from INR using indicative reference rates. Checkout settles in INR.
          </div>
        </div>
      )}
    </div>
  );
};
