import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, ShoppingBag } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { StatusBadge } from '../../../components/StatusBadge';
import { formatDateTime, formatINR } from '../../../utils/formatters';

export function CustomerOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    if (!user || !supabase) return;
    setLoading(true);
    setError('');
    const { data, error: qErr } = await supabase
      .from('orders')
      .select('id, order_number, placed_at, fulfillment_status, payment_status, payment_method, total_amount')
      .eq('user_id', user.id)
      .order('placed_at', { ascending: false });
    if (qErr) setError(normalizeSupabaseError(qErr, 'Unable to load order history.'));
    else setOrders(data || []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 border-b border-surface-border pb-4">
        <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
          My Orders
        </h1>
        <p className="mt-1 text-xs text-ink-muted">Only orders belonging to your account are shown.</p>
      </div>

      {loading ? (
        <LoadingState message="Loading your orders..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders placed yet"
          description="Once you place an order at checkout, its status and tracking updates will appear here."
          action={
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase text-ink"
            >
              <ShoppingBag className="h-4 w-4" /> Browse Footwear
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col gap-4 rounded-xl border border-surface-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-mono text-sm font-bold text-ink">{order.order_number}</p>
                <p className="text-xs text-ink-muted">{formatDateTime(order.placed_at)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge status={order.fulfillment_status} />
                  <StatusBadge status={order.payment_status} />
                  <span className="text-[11px] uppercase text-ink-muted font-semibold">
                    {order.payment_method}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                <p className="text-base font-bold tabular-nums text-ink">
                  {formatINR(order.total_amount)}
                </p>
                <Link
                  to={`/account/orders/${order.order_number}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
