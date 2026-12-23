import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { SeoHead } from '../components/SeoHead.tsx';
import { INITIAL_REVIEWS } from '../data/catalog.ts';
import type { Review } from '../types/index.ts';

export const ReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<Review[]>(INITIAL_REVIEWS);
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/reviews');
        if (res.ok) {
          const data = (await res.json()) as { reviews: Review[] };
          if (Array.isArray(data.reviews) && data.reviews.length > 0) {
            setReviews(data.reviews);
          }
        }
      } catch {
        // Use initial reviews
      }
    })();
  }, []);

  const filtered =
    ratingFilter === 'all' ? reviews : reviews.filter((r) => r.rating === ratingFilter);

  const avgRating =
    reviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, reviews.length);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead
        title="Customer Reviews"
        description="Read verified client impressions of VÉLORA craftsmanship, tailoring, and fit."
      />

      <div className="border-b border-black/10 pb-8 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
            Verified Client Impressions
          </p>
          <h1 className="mt-1 font-editorial text-4xl text-[#111111] sm:text-5xl">
            Customer Reviews
          </h1>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex items-center gap-1 text-[#111111]">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-4 w-4 fill-current" />
              ))}
            </div>
            <span className="text-sm font-semibold tabular-nums">
              {avgRating.toFixed(1)} / 5.0 across {reviews.length} verified reviews
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 5, 4] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRatingFilter(r)}
              className={`px-4 py-2 text-xs font-medium border transition-colors ${
                ratingFilter === r
                  ? 'border-[#111111] bg-[#111111] text-white'
                  : 'border-black/15 text-[#444444] hover:border-[#111111]'
              }`}
            >
              {r === 'all' ? 'All Ratings' : `${r} Stars`}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((rev) => (
          <article key={rev.id} className="flex flex-col justify-between border border-black/10 bg-[#F5F5F5] p-6">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-[#111111]">
                  {Array.from({ length: rev.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <span className="text-xs text-[#444444]">{rev.fitFeedback}</span>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-[#111111]">{rev.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#444444]">{rev.comment}</p>
            </div>
            <div className="mt-6 border-t border-black/10 pt-4 text-xs text-[#444444]">
              <p className="font-semibold text-[#111111]">
                {rev.authorName} · {rev.authorCity}
              </p>
              <p className="mt-0.5">{rev.productName}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
