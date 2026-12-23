import React from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { HERO_CAMPAIGN_IMAGES, INITIAL_REVIEWS } from '../data/catalog.ts';

export const HomePage: React.FC = () => {
  const { products } = useStore();

  const newArrivals = products.filter((p) => p.collectionTags.includes('new-arrivals')).slice(0, 4);
  const bestSellers = products.filter((p) => p.collectionTags.includes('best-sellers')).slice(0, 4);
  const trendingNow = products.filter((p) => p.collectionTags.includes('trending')).slice(0, 4);

  return (
    <div>
      <SeoHead
        title="Wear Your Identity — Luxury Contemporary Fashion"
        description="Explore VÉLORA's seasonal menswear, womenswear, footwear, and leather goods crafted in natural wool, silk, and organic cotton."
      />

      {/* 1. Full-Screen Editorial Hero */}
      <section className="relative h-[82vh] min-h-[540px] max-h-[860px] w-full overflow-hidden bg-[#111111]">
        <img
          src={HERO_CAMPAIGN_IMAGES.hero}
          alt="VÉLORA Autumn-Winter Architectural Campaign"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />

        <div className="absolute inset-0 mx-auto flex max-w-[1440px] flex-col justify-end px-4 pb-14 sm:px-8 sm:pb-20">
          <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#EAE4DA]">
            Autumn / Winter Atelier Collection
          </p>
          <h1 className="mt-3 max-w-2xl font-editorial text-5xl font-normal leading-[1.03] text-white sm:text-6xl lg:text-7xl text-balance">
            Wear Your Identity.
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
            Architectural tailoring, heavy-gauge organic cottons, and Italian calfskin essentials
            designed for quiet permanence.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              to="/new-arrivals"
              className="inline-flex h-12 items-center gap-2.5 bg-white px-7 text-xs font-semibold tracking-wider uppercase text-[#111111] transition-colors hover:bg-[#EAE4DA] whitespace-nowrap"
            >
              Shop New Arrivals
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/shop"
              className="inline-flex h-12 items-center border border-white/60 px-7 text-xs font-medium tracking-wider uppercase text-white transition-colors hover:border-white hover:bg-white/10 whitespace-nowrap"
            >
              Explore Full Catalog
            </Link>
          </div>
        </div>
      </section>

      {/* 2. New Arrivals Grid */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
              Latest Atelier Releases
            </p>
            <h2 className="mt-1 font-editorial text-3xl font-normal text-[#111111] sm:text-4xl">
              New Arrivals
            </h2>
          </div>
          <Link
            to="/new-arrivals"
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#111111] hover:underline underline-offset-4 whitespace-nowrap"
          >
            View All New Arrivals <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {newArrivals.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 3. Shop Men & Shop Women Split Editorial */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Link
            to="/men"
            className="group relative aspect-[3/4] max-h-[680px] w-full overflow-hidden bg-[#EAE4DA]"
          >
            <img
              src={HERO_CAMPAIGN_IMAGES.menEditorial}
              alt="VÉLORA Men Collection"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top transition-transform duration-700 ease-atelier group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
            <div className="absolute bottom-8 left-8 right-8 text-white">
              <p className="text-xs tracking-[0.2em] uppercase text-[#EAE4DA]">Menswear</p>
              <h2 className="mt-1 font-editorial text-4xl font-normal">Shop Men</h2>
              <p className="mt-2 text-sm text-white/80 max-w-sm">
                Structured wool overcoats, Japanese selvedge denim, and heavyweight 320GSM jersey.
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase underline underline-offset-4">
                Explore Collection <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>

          <Link
            to="/women"
            className="group relative aspect-[3/4] max-h-[680px] w-full overflow-hidden bg-[#EAE4DA]"
          >
            <img
              src={HERO_CAMPAIGN_IMAGES.womenEditorial}
              alt="VÉLORA Women Collection"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top transition-transform duration-700 ease-atelier group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
            <div className="absolute bottom-8 left-8 right-8 text-white">
              <p className="text-xs tracking-[0.2em] uppercase text-[#EAE4DA]">Womenswear</p>
              <h2 className="mt-1 font-editorial text-4xl font-normal">Shop Women</h2>
              <p className="mt-2 text-sm text-white/80 max-w-sm">
                Draped mulberry silk dresses, cashmere blazers, and matte calfskin leather goods.
              </p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase underline underline-offset-4">
                Explore Collection <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* 4. Best Sellers */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
              Signature Wardrobe Foundations
            </p>
            <h2 className="mt-1 font-editorial text-3xl font-normal text-[#111111] sm:text-4xl">
              Best Sellers
            </h2>
          </div>
          <Link
            to="/best-sellers"
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#111111] hover:underline underline-offset-4 whitespace-nowrap"
          >
            View All Best Sellers <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {bestSellers.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 5. Seasonal Editorial Banner — Travertine & Noir */}
      <section className="bg-[#EAE4DA]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-center px-6 py-14 sm:px-12 lg:col-span-5 lg:py-20">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#444444]">
              Seasonal Capsule · Footwear & Leather
            </p>
            <h2 className="mt-3 font-editorial text-4xl font-normal leading-tight text-[#111111] sm:text-5xl text-balance">
              Crafted in Calfskin & Travertine Light.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#444444]">
              Our small-batch accessories pair matte Italian box calfskin with hand-lasted court
              sneakers engineered for understated longevity. Enjoy up to 20% off curated seasonal
              archive silhouettes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/sale"
                className="inline-flex h-11 items-center gap-2 bg-[#111111] px-6 text-xs font-medium tracking-wider uppercase text-white hover:bg-[#333333]"
              >
                Shop Seasonal Archive
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/about"
                className="inline-flex h-11 items-center border border-[#111111]/30 px-6 text-xs font-medium tracking-wider uppercase text-[#111111] hover:border-[#111111]"
              >
                Our Craftsmanship
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <img
              src={HERO_CAMPAIGN_IMAGES.accessoriesStudio}
              alt="VÉLORA calfskin handbag and monochrome sneakers"
              referrerPolicy="no-referrer"
              className="h-full min-h-[360px] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 6. Trending Now + Client Testimonials */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
              Most Sought-After This Week
            </p>
            <h2 className="mt-1 font-editorial text-3xl font-normal text-[#111111] sm:text-4xl">
              Trending Now
            </h2>
          </div>
          <Link
            to="/trending"
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#111111] hover:underline underline-offset-4 whitespace-nowrap"
          >
            View Trending Collection <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {trendingNow.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {/* Client Voices */}
        <div className="mt-20 border-t border-black/10 pt-14">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
                Verified Client Voices
              </p>
              <h2 className="mt-1 font-editorial text-3xl font-normal text-[#111111]">
                Worn Across India
              </h2>
            </div>
            <Link
              to="/reviews"
              className="text-xs font-semibold tracking-wider uppercase text-[#111111] hover:underline underline-offset-4"
            >
              Read All Reviews
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {INITIAL_REVIEWS.slice(0, 3).map((review) => (
              <div key={review.id} className="border border-black/10 bg-[#F5F5F5] p-6">
                <div className="flex items-center gap-1 text-[#111111]">
                  {Array.from({ length: review.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <h3 className="mt-3 text-base font-semibold text-[#111111]">{review.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#444444]">{review.comment}</p>
                <p className="mt-4 text-xs text-[#444444]">
                  {review.authorName} · {review.authorCity} · {review.productName}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
