import React, { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { CollectionTag, FilterState, Gender } from '../types/index.ts';
import { filterAndSortProducts } from '../utils/commerce.ts';

interface CollectionPageProps {
  title: string;
  subtitle: string;
  presetGender?: 'all' | Gender;
  presetCollection?: 'all' | CollectionTag | 'sale';
  isSearchPage?: boolean;
}

const ALL_CATEGORIES = [
  'T-Shirts',
  'Shirts',
  'Jeans',
  'Trousers',
  'Jackets',
  'Hoodies',
  'Sneakers',
  'Dresses',
  'Tops',
  'Skirts',
  'Handbags',
];

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', '28', '30', '32', '34', 'UK 8', 'UK 9', 'One Size'];
const ALL_COLORS = [
  { name: 'Obsidian Black', hex: '#111111' },
  { name: 'Optic White', hex: '#F7F7F5' },
  { name: 'Warm Travertine', hex: '#EAE4DA' },
  { name: 'Slate Charcoal', hex: '#444444' },
  { name: 'Raw Indigo', hex: '#233247' },
  { name: 'Sage Olive', hex: '#586145' },
  { name: 'Camel Sand', hex: '#C7B090' },
];

export const CollectionPage: React.FC<CollectionPageProps> = ({
  title,
  subtitle,
  presetGender = 'all',
  presetCollection = 'all',
  isSearchPage = false,
}) => {
  const { products, formatPrice } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';

  const [filters, setFilters] = useState<FilterState>({
    gender: presetGender,
    collection: presetCollection,
    category: initialCategory,
    size: 'all',
    color: 'all',
    minPrice: 0,
    maxPrice: 30000,
    search: initialQuery,
    sort: 'popular',
  });

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      gender: presetGender,
      collection: presetCollection,
      category: searchParams.get('category') || 'all',
      search: searchParams.get('q') || '',
    }));
  }, [presetGender, presetCollection, searchParams]);

  const results = useMemo(() => filterAndSortProducts(products, filters), [products, filters]);

  const visibleCategories = useMemo(() => {
    if (filters.gender === 'men') {
      return ['T-Shirts', 'Shirts', 'Jeans', 'Trousers', 'Jackets', 'Hoodies', 'Sneakers'];
    }
    if (filters.gender === 'women') {
      return ['Dresses', 'Tops', 'Jeans', 'Trousers', 'Jackets', 'Skirts', 'Handbags'];
    }
    return ALL_CATEGORIES;
  }, [filters.gender]);

  const visibleSizes = useMemo(() => {
    if (filters.gender === 'men') {
      return ['XS', 'S', 'M', 'L', 'XL', '28', '30', '32', '34', 'UK 8', 'UK 9', 'UK 10'];
    }
    if (filters.gender === 'women') {
      return ['XS', 'S', 'M', 'L', 'XL', '24', '26', '28', '30', '32', 'One Size'];
    }
    return ALL_SIZES;
  }, [filters.gender]);

  const resetFilters = () => {
    setFilters({
      gender: presetGender,
      collection: presetCollection,
      category: 'all',
      size: 'all',
      color: 'all',
      minPrice: 0,
      maxPrice: 30000,
      search: '',
      sort: 'popular',
    });
    setSearchParams({});
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 sm:py-14">
      <SeoHead title={title} description={subtitle} />

      {/* Header */}
      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
          VÉLORA Atelier Archive
        </p>
        <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-editorial text-4xl font-normal text-[#111111] sm:text-5xl">
              {title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#444444]">{subtitle}</p>
          </div>
          <p className="text-xs font-medium text-[#444444] tabular-nums">
            Showing {results.length} {results.length === 1 ? 'piece' : 'pieces'}
          </p>
        </div>

        {/* Search bar on Search/Shop pages */}
        {(isSearchPage || filters.search) && (
          <div className="mt-6 max-w-xl">
            <label htmlFor="collection-search" className="sr-only">
              Search pieces
            </label>
            <div className="flex border border-black/20 bg-white">
              <input
                id="collection-search"
                type="search"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                placeholder="Search by garment, fabric, or color..."
                className="w-full px-4 py-2.5 text-sm focus:outline-none"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, search: '' }))}
                  className="px-3 text-xs text-[#444444] hover:text-[#111111]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          className="inline-flex h-10 items-center gap-2 border border-black/20 px-4 text-xs font-medium uppercase tracking-wider text-[#111111] lg:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
        </button>

        <div className="hidden lg:flex items-center gap-2 text-xs text-[#444444]">
          <span>Active:</span>
          <span>
            {filters.gender === 'all' ? 'All Genders' : filters.gender === 'men' ? 'Men' : 'Women'}
          </span>
          <span>·</span>
          <span>{filters.category === 'all' ? 'All Categories' : filters.category}</span>
          {filters.size !== 'all' && (
            <>
              <span>·</span>
              <span>Size {filters.size}</span>
            </>
          )}
          {filters.color !== 'all' && (
            <>
              <span>·</span>
              <span>{filters.color}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          <label htmlFor="sort-select" className="text-xs text-[#444444]">
            Sort by
          </label>
          <select
            id="sort-select"
            value={filters.sort}
            onChange={(e) =>
              setFilters((f) => ({ ...f, sort: e.target.value as FilterState['sort'] }))
            }
            className="h-10 border border-black/20 bg-white px-3 text-xs font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
          >
            <option value="popular">Most Popular</option>
            <option value="newest">Newest First</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Main Content + Sidebar */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <aside
          className={`lg:col-span-3 ${mobileFiltersOpen ? 'block' : 'hidden'} lg:block space-y-7`}
        >
          <div className="flex items-center justify-between border-b border-black/10 pb-3">
            <h2 className="font-editorial text-xl font-medium text-[#111111]">Filter By</h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-[#444444] underline underline-offset-4 hover:text-[#111111]"
            >
              Reset All
            </button>
          </div>

          {/* Gender */}
          {presetGender === 'all' && (
            <div>
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[#444444]">
                Department
              </h3>
              <div className="mt-3 flex gap-2">
                {(['all', 'men', 'women'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, gender: g, category: 'all' }))}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors ${
                      filters.gender === g
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-black/15 text-[#444444] hover:border-[#111111]'
                    }`}
                  >
                    {g === 'all' ? 'All' : g === 'men' ? 'Men' : 'Women'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Category */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#444444]">
              Category
            </h3>
            <div className="mt-3 flex flex-col space-y-1.5">
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, category: 'all' }))}
                className={`text-left py-1 text-sm transition-colors ${
                  filters.category === 'all'
                    ? 'font-semibold text-[#111111] underline underline-offset-4'
                    : 'text-[#444444] hover:text-[#111111]'
                }`}
              >
                All Categories
              </button>
              {visibleCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, category: cat }))}
                  className={`text-left py-1 text-sm transition-colors ${
                    filters.category === cat
                      ? 'font-semibold text-[#111111] underline underline-offset-4'
                      : 'text-[#444444] hover:text-[#111111]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Size */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#444444]">Size</h3>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {visibleSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    setFilters((f) => ({ ...f, size: f.size === sz ? 'all' : sz }))
                  }
                  className={`h-9 border text-xs font-medium transition-colors ${
                    filters.size === sz
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-black/15 text-[#444444] hover:border-[#111111]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Color */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#444444]">
              Color
            </h3>
            <div className="mt-3 space-y-2">
              {ALL_COLORS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      color: f.color === color.name ? 'all' : color.name,
                    }))
                  }
                  className={`flex w-full items-center gap-2.5 py-1 text-left text-sm ${
                    filters.color === color.name
                      ? 'font-semibold text-[#111111]'
                      : 'text-[#444444] hover:text-[#111111]'
                  }`}
                >
                  <span
                    style={{ backgroundColor: color.hex }}
                    className="h-4 w-4 border border-black/20 shrink-0"
                  />
                  <span>{color.name}</span>
                  {filters.color === color.name && <X className="ml-auto h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#444444]">
              Price Range
            </h3>
            <div className="mt-3 space-y-1.5 text-sm">
              {[
                { label: 'All Prices', min: 0, max: 30000 },
                { label: `Under ${formatPrice(4000)}`, min: 0, max: 3999 },
                { label: `${formatPrice(4000)} – ${formatPrice(9000)}`, min: 4000, max: 9000 },
                { label: `${formatPrice(9000)} & Above`, min: 9000, max: 30000 },
              ].map((range) => {
                const active = filters.minPrice === range.min && filters.maxPrice === range.max;
                return (
                  <button
                    key={range.label}
                    type="button"
                    onClick={() =>
                      setFilters((f) => ({ ...f, minPrice: range.min, maxPrice: range.max }))
                    }
                    className={`block py-1 text-left ${
                      active
                        ? 'font-semibold text-[#111111] underline underline-offset-4'
                        : 'text-[#444444] hover:text-[#111111]'
                    }`}
                  >
                    {range.label}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {results.length === 0 ? (
            <div className="border border-black/10 bg-[#F5F5F5] px-6 py-16 text-center">
              <h2 className="font-editorial text-3xl text-[#111111]">No matching pieces found</h2>
              <p className="mt-2 text-sm text-[#444444]">
                Try clearing one of your active filters or adjusting your search query.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 bg-[#111111] px-6 py-3 text-xs font-medium tracking-wider uppercase text-white hover:bg-[#333333]"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
