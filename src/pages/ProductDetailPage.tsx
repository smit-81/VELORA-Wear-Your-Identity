import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Heart,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard.tsx';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Product, Review } from '../types/index.ts';
import {
  FREE_STANDARD_SHIPPING_THRESHOLD,
  getDiscountPercentage,
  getEffectivePrice,
} from '../utils/commerce.ts';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { firebaseUser, submitReviewCloud } = useFirebase();
  const {
    products,
    addToCart,
    toggleWishlist,
    isInWishlist,
    user,
    showToast,
    apiFetch,
    formatPrice,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(() =>
    products.find((p) => p.slug === slug) ?? null,
  );
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'material' | 'delivery' | null>('material');

  // Review form state
  const [reviewName, setReviewName] = useState(user?.fullName || '');
  const [reviewCity, setReviewCity] = useState('Mumbai');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewFit, setReviewFit] = useState<'Runs Small' | 'True to Size' | 'Runs Large'>(
    'True to Size',
  );
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    setActiveImageIdx(0);
    setQuantity(1);

    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/${slug}`);
        if (res.ok) {
          const data = (await res.json()) as {
            product: Product;
            reviews: Review[];
            related: Product[];
          };
          if (active) {
            setProduct(data.product);
            setReviews(data.reviews);
            setRelated(data.related);
            setSelectedSize(
              data.product.sizes.includes('M')
                ? 'M'
                : data.product.sizes[0] || 'One Size',
            );
            setSelectedColor(data.product.colors[0]?.name || 'Obsidian Black');
          }
        } else {
          const localMatch = products.find((p) => p.slug === slug) ?? null;
          if (active) {
            setProduct(localMatch);
            if (localMatch) {
              setSelectedSize(localMatch.sizes[0] || 'M');
              setSelectedColor(localMatch.colors[0]?.name || 'Obsidian Black');
              setRelated(
                products
                  .filter((p) => p.id !== localMatch.id && p.gender === localMatch.gender)
                  .slice(0, 4),
              );
            }
          }
        }
      } catch {
        const localMatch = products.find((p) => p.slug === slug) ?? null;
        if (active && localMatch) {
          setProduct(localMatch);
          setSelectedSize(localMatch.sizes[0] || 'M');
          setSelectedColor(localMatch.colors[0]?.name || 'Obsidian Black');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [slug, products]);

  useEffect(() => {
    if (user?.fullName && !reviewName) {
      setReviewName(user.fullName);
    }
  }, [user, reviewName]);

  if (loading && !product) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="aspect-[3/4] bg-[#F5F5F5] animate-pulse lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <div className="h-8 w-3/4 bg-[#F5F5F5] animate-pulse" />
            <div className="h-6 w-1/3 bg-[#F5F5F5] animate-pulse" />
            <div className="h-32 w-full bg-[#F5F5F5] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <SeoHead title="Piece Not Found" />
        <h1 className="font-editorial text-4xl text-[#111111]">Piece Not Found</h1>
        <p className="mt-3 text-sm text-[#444444]">
          This garment may have retired from the seasonal archive.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-block bg-[#111111] px-6 py-3 text-xs font-medium uppercase tracking-wider text-white"
        >
          Browse Collection
        </Link>
      </div>
    );
  }

  const effectivePrice = getEffectivePrice(product);
  const discountPct = getDiscountPercentage(product.priceInr, product.discountPriceInr);
  const wishlisted = isInWishlist(product.id);
  const activeImg = product.images[activeImageIdx] ?? product.images[0];

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          authorName: reviewName,
          authorCity: reviewCity,
          rating: reviewRating,
          fitFeedback: reviewFit,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      const data = (await res.json()) as { review?: Review; error?: string };
      if (!res.ok || !data.review) {
        showToast(data.error || 'Could not post review.', 'error');
      } else {
        if (firebaseUser?.emailVerified) {
          try {
            await submitReviewCloud(firebaseUser.uid, {
              productId: product.id,
              productName: product.name,
              authorName: reviewName,
              authorCity: reviewCity,
              rating: reviewRating,
              title: reviewTitle,
              comment: reviewComment,
              fitFeedback: reviewFit,
            });
          } catch {
            // Non-blocking cloud sync fallback
          }
        }
        setReviews((prev) => [data.review!, ...prev]);
        setReviewTitle('');
        setReviewComment('');
        showToast('Thank you for sharing your review.', 'success');
      }
    } catch {
      showToast('Failed to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 sm:py-12">
      <SeoHead title={product.name} description={product.description} />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#444444]">
        <Link to="/" className="hover:text-[#111111]">Home</Link>
        <span>/</span>
        <Link to={product.gender === 'men' ? '/men' : '/women'} className="hover:text-[#111111]">
          {product.gender === 'men' ? 'Men' : 'Women'}
        </Link>
        <span>/</span>
        <Link
          to={`/${product.gender}?category=${encodeURIComponent(product.category)}`}
          className="hover:text-[#111111]"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-[#111111] font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: Product Photograph Gallery */}
        <div className="lg:col-span-7">
          {product.images.length > 1 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              {/* Thumbnails */}
              <div className="order-2 flex gap-3 sm:order-1 sm:col-span-2 sm:flex-col">
                {product.images.map((img, idx) => (
                  <button
                    key={`${img.url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`aspect-[3/4] w-20 sm:w-full overflow-hidden border transition-colors ${
                      activeImageIdx === idx ? 'border-[#111111]' : 'border-black/10 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ProductVisual
                      src={img.url}
                      alt={`${product.name} — ${img.label}`}
                      focalPosition={img.focalPosition}
                      zoomScale={img.zoomScale || 1}
                      hoverZoom={false}
                      className="h-full w-full"
                    />
                  </button>
                ))}
              </div>

              {/* Primary Stage */}
              <div className="group relative order-1 aspect-[3/4] w-full overflow-hidden bg-[#F5F5F5] sm:order-2 sm:col-span-10">
                <ProductVisual
                  src={activeImg?.url || ''}
                  alt={product.name}
                  focalPosition={activeImg?.focalPosition}
                  zoomScale={activeImg?.zoomScale || 1}
                  className="h-full w-full"
                />
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom product photograph"
                  className="absolute bottom-4 right-4 flex h-10 items-center gap-1.5 bg-white/95 px-3.5 text-xs font-medium text-[#111111] shadow-sm hover:bg-[#111111] hover:text-white transition-colors"
                >
                  <ZoomIn className="h-4 w-4" />
                  Zoom
                </button>
              </div>
            </div>
          ) : (
            <div className="group relative mx-auto aspect-[3/4] w-full max-w-[680px] overflow-hidden bg-[#F2F1EE]">
              <ProductVisual
                src={activeImg?.url || ''}
                alt={product.name}
                focalPosition={activeImg?.focalPosition || '50% 25%'}
                zoomScale={1}
                className="h-full w-full"
              />
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom product photograph"
                className="absolute bottom-4 right-4 flex h-10 items-center gap-1.5 bg-white/95 px-3.5 text-xs font-medium text-[#111111] shadow-sm hover:bg-[#111111] hover:text-white transition-colors"
              >
                <ZoomIn className="h-4 w-4" />
                Zoom
              </button>
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <div className="flex items-center justify-between text-xs text-[#444444]">
              <span>
                {product.gender === 'men' ? 'Menswear' : 'Womenswear'} · {product.category} ·{' '}
                <span className="font-mono-num">{product.sku}</span>
              </span>
              <a
                href="#reviews-section"
                className="inline-flex items-center gap-1 text-[#111111] hover:underline"
              >
                <Star className="h-3.5 w-3.5 fill-current" />
                <span className="tabular-nums">{product.rating}</span>
                <span className="text-[#444444]">({product.reviewCount})</span>
              </a>
            </div>

            <h1 className="mt-2 font-editorial text-3xl font-normal text-[#111111] sm:text-4xl">
              {product.name}
            </h1>
            <p className="mt-1.5 text-sm text-[#444444]">{product.subtitle}</p>

            {/* Price */}
            <div className="mt-5 flex items-baseline gap-3 border-b border-black/10 pb-5 tabular-nums">
              <span className="text-2xl font-semibold text-[#111111]">
                {formatPrice(effectivePrice)}
              </span>
              {product.discountPriceInr && product.discountPriceInr < product.priceInr && (
                <>
                  <span className="text-base text-[#444444] line-through">
                    {formatPrice(product.priceInr)}
                  </span>
                  <span className="text-xs font-semibold text-[#111111]">
                    Save {discountPct}%
                  </span>
                </>
              )}
              <span className="ml-auto text-xs text-[#444444]">Inclusive of all taxes</span>
            </div>

            {/* Color Selection */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[#444444]">Color</span>
                <span className="font-medium text-[#111111]">{selectedColor}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedColor(c.name)}
                    aria-label={`Select color ${c.name}`}
                    className={`flex h-9 w-9 items-center justify-center border transition-all ${
                      selectedColor === c.name
                        ? 'border-[#111111] ring-1 ring-[#111111] ring-offset-2'
                        : 'border-black/20 hover:border-[#111111]'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {selectedColor === c.name && (
                      <Check
                        className={`h-3.5 w-3.5 ${
                          c.hex === '#F7F7F5' || c.hex === '#EAE4DA'
                            ? 'text-[#111111]'
                            : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[#444444]">
                  Select Size
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1 font-medium text-[#111111] underline underline-offset-4"
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Size Guide
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-5 gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`h-11 border text-xs font-medium transition-colors ${
                      selectedSize === size
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-black/15 bg-white text-[#111111] hover:border-[#111111]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity + Actions */}
            <div className="mt-6 flex flex-col gap-3">
              <div className="flex gap-3">
                <div className="inline-flex h-12 items-center border border-black/20">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-full w-11 items-center justify-center text-[#111111] hover:bg-[#F5F5F5]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm font-medium tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    className="flex h-full w-11 items-center justify-center text-[#111111] hover:bg-[#F5F5F5]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => addToCart(product, selectedSize, selectedColor, quantity)}
                  className="flex h-12 flex-1 items-center justify-center gap-2 bg-[#111111] px-6 text-xs font-semibold tracking-wider uppercase text-white transition-colors hover:bg-[#333333] disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {product.stock > 0 ? 'Add to Shopping Bag' : 'Currently Sold Out'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id, product.name)}
                className="flex h-11 w-full items-center justify-center gap-2 border border-black/20 text-xs font-medium tracking-wider uppercase text-[#111111] hover:border-[#111111]"
              >
                <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
                {wishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
              </button>
            </div>

            {/* Stock & Description */}
            <p className="mt-4 text-xs text-[#444444]">
              {product.stock > 10
                ? 'In Stock · Ready to dispatch within 24 hours'
                : product.stock > 0
                ? `Limited Atelier Stock · Only ${product.stock} pieces remaining`
                : 'Out of Stock · Join dispatch for restock alerts'}
            </p>

            <p className="mt-5 text-sm leading-relaxed text-[#444444]">{product.description}</p>

            {/* Accordions */}
            <div className="mt-6 divide-y divide-black/10 border-t border-b border-black/10">
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion((prev) => (prev === 'material' ? null : 'material'))
                  }
                  className="flex w-full items-center justify-between py-4 text-left text-xs font-semibold tracking-wider uppercase text-[#111111]"
                >
                  Material & Garment Care
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openAccordion === 'material' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'material' && (
                  <p className="pb-4 text-sm leading-relaxed text-[#444444]">
                    {product.materialAndCare}
                  </p>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion((prev) => (prev === 'delivery' ? null : 'delivery'))
                  }
                  className="flex w-full items-center justify-between py-4 text-left text-xs font-semibold tracking-wider uppercase text-[#111111]"
                >
                  Delivery & Complimentary Returns
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      openAccordion === 'delivery' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'delivery' && (
                  <div className="pb-4 space-y-2 text-sm text-[#444444]">
                    <p className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-[#111111]" />
                      Complimentary Standard Delivery on orders over{' '}
                      {formatPrice(FREE_STANDARD_SHIPPING_THRESHOLD)} (3–5 business days).
                    </p>
                    <p>
                      Express 1–2 day air shipping & Same-Day Mumbai/Delhi concierge available at
                      checkout. 15-day effortless doorstep return pickup.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section id="reviews-section" className="mt-20 border-t border-black/10 pt-14">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
              Client Feedback
            </p>
            <h2 className="mt-1 font-editorial text-3xl text-[#111111]">
              Reviews ({reviews.length || product.reviewCount})
            </h2>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex items-center gap-1 text-[#111111]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.round(product.rating) ? 'fill-current' : ''}`}
                  />
                ))}
              </div>
              <span className="text-sm font-semibold text-[#111111] tabular-nums">
                {product.rating} out of 5
              </span>
            </div>

            {/* Write a Review Form */}
            <form onSubmit={handleSubmitReview} className="mt-8 border border-black/10 bg-[#F5F5F5] p-6 space-y-4">
              <h3 className="font-editorial text-2xl text-[#111111]">Write a Review</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rev-name" className="block text-xs font-medium text-[#444444]">
                    Your Name
                  </label>
                  <input
                    id="rev-name"
                    type="text"
                    required
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rev-city" className="block text-xs font-medium text-[#444444]">
                    City
                  </label>
                  <input
                    id="rev-city"
                    type="text"
                    value={reviewCity}
                    onChange={(e) => setReviewCity(e.target.value)}
                    className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rev-rating" className="block text-xs font-medium text-[#444444]">
                    Rating
                  </label>
                  <select
                    id="rev-rating"
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                  >
                    <option value={5}>5 Stars — Exceptional</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Good</option>
                    <option value={2}>2 Stars — Fair</option>
                    <option value={1}>1 Star — Poor</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rev-fit" className="block text-xs font-medium text-[#444444]">
                    Fit Impression
                  </label>
                  <select
                    id="rev-fit"
                    value={reviewFit}
                    onChange={(e) =>
                      setReviewFit(e.target.value as 'Runs Small' | 'True to Size' | 'Runs Large')
                    }
                    className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                  >
                    <option value="True to Size">True to Size</option>
                    <option value="Runs Small">Runs Small</option>
                    <option value="Runs Large">Runs Large</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="rev-title" className="block text-xs font-medium text-[#444444]">
                  Headline
                </label>
                <input
                  id="rev-title"
                  type="text"
                  required
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Summarize your impression"
                  className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="rev-comment" className="block text-xs font-medium text-[#444444]">
                  Review
                </label>
                <textarea
                  id="rev-comment"
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share notes on fabric, drape, and sizing..."
                  className="mt-1 w-full border border-black/15 bg-white px-3 py-2 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="h-11 w-full bg-[#111111] text-xs font-semibold tracking-wider uppercase text-white hover:bg-[#333333] disabled:opacity-50"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="border border-black/10 p-8 text-sm text-[#444444]">
                No client reviews yet for this specific garment. Be the first to share your thoughts.
              </div>
            ) : (
              reviews.map((rev) => (
                <article key={rev.id} className="border border-black/10 p-6">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-1 text-[#111111]">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="text-xs text-[#444444]">
                      Fit: {rev.fitFeedback}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-semibold text-[#111111]">{rev.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#444444]">{rev.comment}</p>
                  <p className="mt-4 text-xs text-[#444444]">
                    {rev.authorName} · {rev.authorCity}
                    {rev.verifiedPurchase ? ' · Verified Client' : ''}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-black/10 pt-14">
          <h2 className="font-editorial text-3xl text-[#111111]">Complete the Silhouette</h2>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed Product Image"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom view"
            className="absolute top-6 right-6 flex h-11 w-11 items-center justify-center bg-white text-[#111111]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="max-h-[90vh] max-w-3xl overflow-hidden bg-white">
            <img
              src={activeImg?.url}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="max-h-[88vh] w-auto object-contain"
            />
          </div>
        </div>
      )}

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Size Guide"
        >
          <div className="w-full max-w-lg bg-white p-6 sm:p-8 border border-black/15">
            <div className="flex items-center justify-between border-b border-black/10 pb-4">
              <h2 className="font-editorial text-2xl text-[#111111]">VÉLORA Atelier Size Guide</h2>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="Close size guide"
                className="text-[#444444] hover:text-[#111111]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#444444]">
              Measurements shown in inches for tailored standard fit. Size down for a closer silhouette on boxy styles.
            </p>
            <table className="mt-5 w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-black/15 text-[#444444]">
                  <th className="py-2.5">Size</th>
                  <th className="py-2.5">Chest (in)</th>
                  <th className="py-2.5">Waist (in)</th>
                  <th className="py-2.5">Shoulder (in)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {[
                  ['XS', '34–36', '27–28', '16.8'],
                  ['S', '36–38', '29–30', '17.4'],
                  ['M', '38–40', '31–32', '18.0'],
                  ['L', '40–42', '33–34', '18.6'],
                  ['XL', '42–44', '35–36', '19.2'],
                ].map((row) => (
                  <tr key={row[0]}>
                    <td className="py-2.5 font-semibold text-[#111111]">{row[0]}</td>
                    <td className="py-2.5 text-[#444444]">{row[1]}</td>
                    <td className="py-2.5 text-[#444444]">{row[2]}</td>
                    <td className="py-2.5 text-[#444444]">{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
