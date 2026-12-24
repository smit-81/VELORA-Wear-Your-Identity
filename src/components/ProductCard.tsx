import React from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/index.ts';
import { getDiscountPercentage, getEffectivePrice } from '../utils/commerce.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { isInWishlist, toggleWishlist, addToCart, formatPrice } = useStore();
  const wishlisted = isInWishlist(product.id);
  const effectivePrice = getEffectivePrice(product);
  const discountPct = getDiscountPercentage(product.priceInr, product.discountPriceInr);
  const primaryImg = product.images[0];

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const defaultSize = product.sizes.includes('M')
      ? 'M'
      : product.sizes[Math.floor(product.sizes.length / 2)] || 'One Size';
    const defaultColor = product.colors[0]?.name || 'Obsidian Black';
    addToCart(product, defaultSize, defaultColor, 1);
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id, product.name);
  };

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F5F5F5]">
        <Link
          to={`/product/${product.slug}`}
          className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
        >
          <ProductVisual
            src={primaryImg?.url || ''}
            alt={product.name}
            focalPosition={primaryImg?.focalPosition}
            zoomScale={primaryImg?.zoomScale || 1.04}
            className="h-full w-full"
          />
        </Link>

        <button
          type="button"
          onClick={handleWishlist}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center bg-white/90 text-[#111111] transition-colors hover:bg-[#111111] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>

        {product.stock > 0 ? (
          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`Quick add ${product.name} to bag`}
            className="absolute right-3 bottom-3 left-3 flex h-10 items-center justify-center gap-2 bg-[#111111]/95 px-4 text-xs font-medium tracking-wider text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus:opacity-100 hover:bg-[#111111] whitespace-nowrap"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Quick Add ({product.sizes.includes('M') ? 'M' : product.sizes[0]})
          </button>
        ) : (
          <div className="absolute right-3 bottom-3 left-3 bg-white/90 py-2 text-center text-xs font-medium text-[#444444]">
            Sold Out
          </div>
        )}
      </div>

      <div className="mt-3.5 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-xs text-[#444444]">
          <span>
            {product.gender === 'men' ? 'Men' : 'Women'} · {product.category}
          </span>
          {discountPct > 0 && (
            <span className="font-medium text-[#111111] tabular-nums">-{discountPct}%</span>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="text-[15px] font-medium text-[#111111] leading-snug hover:underline underline-offset-4 line-clamp-1"
        >
          {product.name}
        </Link>

        <div className="mt-0.5 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[15px] font-semibold text-[#111111]">
              {formatPrice(effectivePrice)}
            </span>
            {product.discountPriceInr && product.discountPriceInr < product.priceInr && (
              <span className="text-xs text-[#444444] line-through">
                {formatPrice(product.priceInr)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5" aria-label={`${product.colors.length} color options`}>
            {product.colors.slice(0, 3).map((color) => (
              <span
                key={color.name}
                title={color.name}
                style={{ backgroundColor: color.hex }}
                className="h-3 w-3 border border-black/15"
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
};
