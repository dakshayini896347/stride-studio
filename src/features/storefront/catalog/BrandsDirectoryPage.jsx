import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getCatalogMediaUrl } from '../../../lib/supabase/storage';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';

export function BrandsDirectoryPage() {
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadBrands() {
      if (!supabase) return;
      setLoading(true);
      const { data, error: qErr } = await supabase
        .from('brands')
        .select('id, name, slug, description, logo_path')
        .eq('is_active', true)
        .eq('is_archived', false)
        .order('name');
      if (!active) return;
      if (qErr) setError(normalizeSupabaseError(qErr, 'Unable to load brands.'));
      else setBrands(data || []);
      setLoading(false);
    }
    loadBrands();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 border-b border-surface-border pb-4">
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-ink sm:text-4xl">
          Footwear Brands
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Explore multi-brand collections available at STRIDE STUDIO.
        </p>
      </div>

      {loading ? (
        <LoadingState message="Loading brands..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : brands.length === 0 ? (
        <EmptyState title="No active brands listed" description="Check back soon for brand additions." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {brands.map((b) => {
            const logoUrl = getCatalogMediaUrl(b.logo_path);
            return (
              <Link
                key={b.id}
                to={`/brands/${b.slug}`}
                className="group flex flex-col justify-between rounded-xl border border-surface-border bg-surface p-6 hover:border-ink transition-colors"
              >
                <div>
                  {logoUrl ? (
                    <img src={logoUrl} alt={b.name} className="h-12 w-auto object-contain mb-4" />
                  ) : (
                    <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-lg bg-surface-subtle font-display text-xl font-extrabold text-ink">
                      {b.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <h2 className="font-display text-2xl font-bold uppercase text-ink group-hover:text-brand-orange-text">
                    {b.name}
                  </h2>
                  {b.description && (
                    <p className="mt-1.5 text-xs text-ink-muted line-clamp-2">{b.description}</p>
                  )}
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold uppercase text-brand-orange-text">
                  Shop {b.name} <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
