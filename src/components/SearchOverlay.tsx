import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import { getEffectivePrice } from '../utils/commerce.ts';
import { ProductVisual } from './ProductVisual.tsx';

const QUICK_TERMS = ['Silk Dress', 'Wool Overcoat', 'Selvedge Jeans', 'Leather Sneakers', 'Handbags'];

export const SearchOverlay: React.FC = () => {
  const { isSearchOpen, setIsSearchOpen, products, formatPrice } = useStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isSearchOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isSearchOpen]);

  if (!isSearchOpen) return null;

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? products
        .filter((p) =>
          `${p.name} ${p.subtitle} ${p.category} ${p.gender}`.toLowerCase().includes(trimmed),
        )
        .slice(0, 6)
    : products.filter((p) => p.featured).slice(0, 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white/98 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Search Catalog">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">
        <div className="flex items-center justify-between border-b border-black/15 pb-4">
          <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-3">
            <Search className="h-5 w-5 text-[#444444]" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tailored coats, silk dresses, selvedge denim..."
              className="w-full bg-transparent text-lg sm:text-2xl font-editorial text-[#111111] placeholder:text-[#444444]/50 focus:outline-none"
            />
            {query && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 bg-[#111111] px-4 py-2 text-xs font-medium tracking-wider uppercase text-white whitespace-nowrap"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            aria-label="Close search"
            className="ml-4 flex h-10 w-10 items-center justify-center text-[#444444] hover:text-[#111111]"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Trending Terms */}
        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-[#444444]">
          <span className="uppercase tracking-wider text-[#444444]/70">Popular Searches:</span>
          {QUICK_TERMS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setIsSearchOpen(false);
                navigate(`/search?q=${encodeURIComponent(term)}`);
              }}
              className="underline underline-offset-4 hover:text-[#111111]"
            >
              {term}
            </button>
          ))}
        </div>

        {/* Live Suggestions */}
        <div className="mt-8">
          <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
            {trimmed ? `Matching Pieces (${matches.length})` : 'Curated Highlights'}
          </p>
          {matches.length === 0 ? (
            <p className="mt-6 text-sm text-[#444444]">
              No pieces matched "{query}". Try searching by category such as Jackets, Dresses, or Sneakers.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
              {matches.map((product) => (
                <Link
                  key={product.id}
                  to={`/product/${product.slug}`}
                  onClick={() => setIsSearchOpen(false)}
                  className="group flex flex-col"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-[#F5F5F5]">
                    <ProductVisual
                      src={product.images[0]?.url || ''}
                      alt={product.name}
                      focalPosition={product.images[0]?.focalPosition}
                      className="h-full w-full"
                    />
                  </div>
                  <span className="mt-2.5 text-xs text-[#444444]">
                    {product.gender === 'men' ? 'Men' : 'Women'} · {product.category}
                  </span>
                  <span className="text-sm font-medium text-[#111111] group-hover:underline line-clamp-1">
                    {product.name}
                  </span>
                  <span className="text-xs font-semibold text-[#111111] tabular-nums">
                    {formatPrice(getEffectivePrice(product))}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
