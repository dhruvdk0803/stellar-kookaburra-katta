import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { createReview, fetchReviews, type Review } from '@/api/catalog';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

export const useReviews = (productId: string) =>
  useQuery({ queryKey: ['reviews', productId], queryFn: () => fetchReviews(productId), staleTime: 60_000 });

export const averageRating = (reviews: Review[]) =>
  reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;

export const Stars = ({ rating, className }: { rating: number; className?: string }) => (
  <span role="img" aria-label={`${rating.toFixed(1).replace('.0', '')} out of 5 stars`} className={cn('inline-flex gap-0.5', className)}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Star key={star} aria-hidden="true" className={cn('h-4 w-4', star <= Math.round(rating) ? 'fill-signal-deep text-signal-deep' : 'text-gray-300')} />
    ))}
  </span>
);

const ReviewForm = ({ productId }: { productId: string }) => {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const submit = useMutation({
    mutationFn: () => createReview(productId, { rating, comment: comment.trim() }),
    onSuccess: (review) => {
      queryClient.setQueryData<Review[]>(['reviews', productId], (current = []) => [review, ...current]);
      setComment('');
      setRating(5);
      toast.success('Thanks, your review is posted.');
    },
    onError: (error) => toast.error(`Your review was not posted: ${getErrorMessage(error)}`),
  });

  return (
    <form onSubmit={(event) => { event.preventDefault(); if (comment.trim()) submit.mutate(); }} className="max-w-xl">
      <fieldset>
        <legend className="font-semibold">Your rating</legend>
        <div className="-ml-2 mt-1 flex">
          {[1, 2, 3, 4, 5].map((star) => (
            <label key={star} className="cursor-pointer p-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <input type="radio" name="rating" value={star} checked={rating === star} onChange={() => setRating(star)} className="sr-only" />
              <span className="sr-only">{star} {star === 1 ? 'star' : 'stars'}</span>
              <Star aria-hidden="true" className={cn('h-7 w-7', star <= rating ? 'fill-signal-deep text-signal-deep' : 'text-gray-300')} />
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-text" className="mt-3 block font-semibold">Your review</label>
      <textarea id="review-text" rows={4} required maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="How is the finish, fit or quality?" className="field mt-1.5" />
      <button type="submit" disabled={submit.isPending || !comment.trim()} className="btn btn-ink mt-3">{submit.isPending ? 'Posting…' : 'Post review'}</button>
    </form>
  );
};

const ProductReviews = ({ productId }: { productId: string }) => {
  const { user } = useAuth();
  const { data: reviews = [], isError } = useReviews(productId);

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-40 border-t border-gray-200 py-10 sm:py-14">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
        <div>
          <h2 id="reviews-title" className="title text-2xl sm:text-3xl">Reviews</h2>
          {reviews.length > 0 ? (
            <p className="mt-3 flex items-center gap-2 text-lg"><Stars rating={averageRating(reviews)} />{averageRating(reviews).toFixed(1)} from {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</p>
          ) : (
            <p className="mt-3 text-gray-700">{isError ? 'Reviews could not be loaded right now.' : 'No reviews yet. If you’ve used this, tell the next buyer how it went.'}</p>
          )}
          <div className="mt-6">
            {user ? <ReviewForm productId={productId} /> : <p><Link to="/login" className="link">Sign in</Link> to write a review.</p>}
          </div>
        </div>
        {reviews.length > 0 && (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {reviews.map((review) => (
              <li key={review.id} className="py-5">
                <div className="flex items-center justify-between gap-4">
                  <Stars rating={review.rating} />
                  <time dateTime={review.created_at} className="text-sm text-gray-600">{new Date(review.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                </div>
                <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">{review.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default ProductReviews;
