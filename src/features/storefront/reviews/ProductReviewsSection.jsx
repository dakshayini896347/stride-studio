import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Star } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../../hooks/useToast';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDate } from '../../../utils/formatters';

export function ProductReviewsSection({ productId, productName }) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!supabase || !productId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('product_reviews')
      .select('id, user_id, rating, title, body, is_verified_purchase, moderation_status, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });
    if (!error) setReviews(data || []);
    setLoading(false);
  }, [productId]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const approvedReviews = reviews.filter((r) => r.moderation_status === 'approved');
  const myReviews = reviews.filter((r) => user && r.user_id === user.id && r.moderation_status !== 'approved');

  const avgRating =
    approvedReviews.length > 0
      ? (
          approvedReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / approvedReviews.length
        ).toFixed(1)
      : null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user || !supabase) return;
    if (!title.trim() && !body.trim()) {
      showToast('Enter a review title or comment.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('product_reviews').insert({
        product_id: productId,
        user_id: user.id,
        rating: Number(rating),
        title: title.trim() || null,
        body: body.trim() || null,
        moderation_status: 'pending',
      });
      if (error) throw error;
      setTitle('');
      setBody('');
      setRating(5);
      showToast('Review submitted and awaiting moderation.', 'success');
      loadReviews();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to submit review.'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-14 border-t border-surface-border pt-10">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-ink sm:text-3xl">
            Customer Reviews
          </h2>
          {avgRating ? (
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-ink tabular-nums">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
              <span>
                {avgRating} / 5.0 ({approvedReviews.length} verified/approved review
                {approvedReviews.length === 1 ? '' : 's'})
              </span>
            </p>
          ) : (
            <p className="mt-1 text-xs text-ink-muted">No approved reviews yet for {productName}.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          {myReviews.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Your Pending / Moderated Submissions
              </p>
              {myReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < rev.rating ? 'fill-amber-400 text-amber-500' : 'text-surface-border'
                          }`}
                        />
                      ))}
                    </div>
                    <StatusBadge status={rev.moderation_status} />
                  </div>
                  {rev.title && <p className="mt-2 font-semibold text-ink">{rev.title}</p>}
                  {rev.body && <p className="mt-1 text-xs text-ink-body">{rev.body}</p>}
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-ink-muted">Loading reviews...</p>
          ) : approvedReviews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-surface-border p-6 text-xs text-ink-muted">
              Be the first customer to review this pair after trying it.
            </div>
          ) : (
            <ul className="space-y-4">
              {approvedReviews.map((rev) => (
                <li
                  key={rev.id}
                  className="rounded-lg border border-surface-border bg-surface p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
                            i < rev.rating ? 'fill-amber-400 text-amber-500' : 'text-surface-border'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-ink-muted">
                      {rev.is_verified_purchase && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Verified Purchase
                        </span>
                      )}
                      <span>{formatDate(rev.created_at)}</span>
                    </div>
                  </div>
                  {rev.title && <p className="mt-2 font-bold text-ink">{rev.title}</p>}
                  {rev.body && <p className="mt-1 text-xs leading-relaxed text-ink-body">{rev.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-surface-border bg-surface-subtle p-5">
            <h3 className="font-display text-lg font-bold uppercase text-ink">Write a Review</h3>
            {!isAuthenticated ? (
              <div className="mt-3 text-xs text-ink-muted space-y-3">
                <p>Sign in to your customer account to submit a product review.</p>
                <Link
                  to="/account/login"
                  className="inline-block rounded-lg bg-ink px-4 py-2 text-xs font-bold uppercase text-white hover:bg-ink-secondary"
                >
                  Sign In to Review
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-3 space-y-3">
                <div>
                  <label htmlFor="review-rating" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Rating
                  </label>
                  <select
                    id="review-rating"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
                  >
                    <option value={5}>5 Stars — Excellent</option>
                    <option value={4}>4 Stars — Good</option>
                    <option value={3}>3 Stars — Average</option>
                    <option value={2}>2 Stars — Fair</option>
                    <option value={1}>1 Star — Poor</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="review-title" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Review Title
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Summarize your experience"
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="review-body" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Review Details
                  </label>
                  <textarea
                    id="review-body"
                    rows={3}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Share fit, comfort, and build feedback..."
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <p className="text-[11px] text-ink-muted">
                  Reviews undergo moderation before public display. Verified-purchase badges are assigned automatically only for delivered orders.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
