import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { useToast } from '../../../hooks/useToast';
import { useStoreConfig } from './StoreConfigContext';

export function StorefrontFooter() {
  const { config } = useStoreConfig();
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribedMsg, setSubscribedMsg] = useState('');

  async function handleSubscribe(e) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      showToast('Enter a valid email address.', 'error');
      return;
    }
    if (!supabase) return;
    setSubmitting(true);
    setSubscribedMsg('');
    try {
      const { error } = await supabase
        .from('newsletter_subscribers')
        .insert({ email: clean, is_active: true });
      if (error) {
        if (error.code === '23505') {
          setSubscribedMsg('This email is already subscribed to STRIDE STUDIO updates.');
          return;
        }
        throw error;
      }
      setEmail('');
      setSubscribedMsg('Subscribed! You will receive new drop alerts and seasonal offers.');
      showToast('Subscribed to STRIDE STUDIO updates.', 'success');
    } catch {
      showToast('Newsletter signup requires the Phase 2 database migration.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <footer className="relative overflow-hidden bg-[#070709] text-white mt-16 border-t border-white/10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-orange/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 h-64 w-64 rounded-full bg-brand-orange/10 blur-3xl"
      />

      {/* Newsletter panel */}
      <div className="relative z-10 border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-orange">
              Stay in the loop
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-wide text-white sm:text-4xl">
              New Drops &amp; Seasonal Offers
            </h2>
            <p className="mt-1.5 text-xs text-white/70 max-w-md">
              Subscribe for new multi-brand arrivals across Men, Women, and Kids footwear.
            </p>
          </div>

          <form onSubmit={handleSubscribe} className="w-full max-w-md space-y-2">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address for newsletter
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-3 text-sm text-white placeholder:text-white/45 transition-colors focus:border-brand-orange focus:bg-white/[0.09] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-orange px-6 py-3 text-xs font-bold uppercase tracking-wider text-ink shadow-[0_10px_25px_-8px_rgba(254,102,1,0.6)] hover:bg-brand-orange-hover disabled:opacity-50 transition-all duration-200"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Joining...' : 'Subscribe'}</span>
              </button>
            </div>
            {subscribedMsg && <p className="text-xs text-emerald-400">{subscribedMsg}</p>}
          </form>
        </div>
      </div>

      {/* Structured footer columns */}
      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div>
          <img src="/logo.webp" alt="STRIDE STUDIO" className="h-14 w-auto object-contain mb-3" />
          <p className="text-xs leading-relaxed text-white/70">
            {config.tagline || 'Step in Style'} — India&apos;s multi-brand destination for men&apos;s,
            women&apos;s, and kids&apos; footwear.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-white mb-3">Shop</h3>
          <ul className="space-y-2 text-xs text-white/75">
            <li><Link to="/men" className="hover:text-brand-orange">Men&apos;s Footwear</Link></li>
            <li><Link to="/women" className="hover:text-brand-orange">Women&apos;s Footwear</Link></li>
            <li><Link to="/kids" className="hover:text-brand-orange">Kids&apos; Footwear</Link></li>
            <li><Link to="/shop?collection=running" className="hover:text-brand-orange">Sports &amp; Performance</Link></li>
            <li><Link to="/brands" className="hover:text-brand-orange">Shop by Brand</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-white mb-3">Customer Care</h3>
          <ul className="space-y-2 text-xs text-white/75">
            <li><Link to="/about" className="hover:text-brand-orange">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-brand-orange">Contact Support</Link></li>
            <li><Link to="/faq" className="hover:text-brand-orange">FAQ</Link></li>
            <li><Link to="/account/orders" className="hover:text-brand-orange">Track &amp; View Orders</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-white mb-3">Policies &amp; Payments</h3>
          <ul className="space-y-2 text-xs text-white/75">
            <li><Link to="/shipping-policy" className="hover:text-brand-orange">Shipping Policy</Link></li>
            <li><Link to="/return-policy" className="hover:text-brand-orange">Return &amp; Refund Policy</Link></li>
            <li><Link to="/privacy-policy" className="hover:text-brand-orange">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-brand-orange">Terms &amp; Conditions</Link></li>
          </ul>
          <p className="mt-4 text-[11px] text-white/55">
            {config.cod_enabled
              ? 'Supported at checkout: Cash on Delivery (where eligible). Online gateway coming in Phase 3.'
              : 'Payment gateway integration scheduled for Phase 3.'}
          </p>
        </div>
      </div>

      <div className="border-t border-ink-secondary">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-[11px] text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} {config.store_name || 'STRIDE STUDIO'}. All rights reserved.</p>
          <p>
            {config.support_email ? `Support: ${config.support_email}` : 'India · Currency: INR'}
          </p>
        </div>
      </div>
    </footer>
  );
}
