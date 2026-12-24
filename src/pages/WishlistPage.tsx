import React, { useState } from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { getEffectivePrice } from '../utils/commerce.ts';

export const WishlistPage: React.FC = () => {
  const { products, wishlist, toggleWishlist, addToCart, formatPrice } = useStore();
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});

  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Wishlist" description="Your curated saved pieces from VÉLORA." />

      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Saved Pieces</p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111]">
          Wishlist ({savedProducts.length})
        </h1>
      </div>

      {savedProducts.length === 0 ? (
        <div className="my-16 border border-black/10 bg-[#F5F5F5] px-6 py-20 text-center">
          <Heart className="mx-auto h-10 w-10 text-[#444444]/40" />
          <h2 className="mt-4 font-editorial text-3xl text-[#111111]">Your wishlist is empty</h2>
          <p className="mt-2 text-sm text-[#444444]">
            Tap the heart icon on any garment to curate your personal edit.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-block bg-[#111111] px-7 py-3.5 text-xs font-semibold tracking-wider uppercase text-white"
          >
            Discover Collection
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {savedProducts.map((product) => {
            const activeSize =
              selectedSizes[product.id] ??
              (product.sizes.includes('M') ? 'M' : product.sizes[0] || 'One Size');
            return (
              <div key={product.id} className="flex flex-col border border-black/10 p-4">
                <Link
                  to={`/product/${product.slug}`}
                  className="aspect-[3/4] w-full overflow-hidden bg-[#F5F5F5]"
                >
                  <ProductVisual
                    src={product.images[0]?.url || ''}
                    alt={product.name}
                    focalPosition={product.images[0]?.focalPosition}
                    className="h-full w-full"
                  />
                </Link>

                <div className="mt-4 flex flex-1 flex-col">
                  <span className="text-xs text-[#444444]">
                    {product.gender === 'men' ? 'Men' : 'Women'} · {product.category}
                  </span>
                  <Link
                    to={`/product/${product.slug}`}
                    className="mt-1 text-base font-medium text-[#111111] hover:underline"
                  >
                    {product.name}
                  </Link>
                  <span className="mt-1 text-sm font-semibold text-[#111111] tabular-nums">
                    {formatPrice(getEffectivePrice(product))}
                  </span>

                  <div className="mt-4 flex gap-2">
                    <select
                      aria-label={`Select size for ${product.name}`}
                      value={activeSize}
                      onChange={(e) =>
                        setSelectedSizes((prev) => ({ ...prev, [product.id]: e.target.value }))
                      }
                      className="h-10 border border-black/20 bg-white px-2.5 text-xs focus:outline-none"
                    >
                      {product.sizes.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        addToCart(
                          product,
                          activeSize,
                          product.colors[0]?.name || 'Obsidian Black',
                          1,
                        )
                      }
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 bg-[#111111] px-3 text-xs font-medium uppercase tracking-wider text-white hover:bg-[#333333]"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Move to Bag
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleWishlist(product.id, product.name)}
                    className="mt-2.5 inline-flex items-center justify-center gap-1.5 py-2 text-xs text-[#444444] hover:text-[#111111]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
