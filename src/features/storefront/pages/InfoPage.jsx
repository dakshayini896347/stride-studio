import { Link } from 'react-router-dom';
import { useStoreConfig } from '../components/StoreConfigContext';

const PAGES = {
  about: {
    title: 'About STRIDE STUDIO',
    sections: [
      {
        heading: 'Who We Are',
        body: 'STRIDE STUDIO is a centrally managed, India-focused multi-brand footwear store bringing together men’s, women’s, and kids’ footwear across sneakers, running, sports, casual, formal, boots, loafers, flats, heels, sandals, slippers, and school shoes.',
      },
      {
        heading: 'Our Approach',
        body: 'Every product listed on STRIDE STUDIO features transparent INR pricing, clear UK size and colorway availability, and real-time stock verification.',
      },
    ],
  },
  contact: {
    title: 'Contact Customer Support',
    sections: [
      {
        heading: 'Store Support',
        body: 'For order questions, sizing help, or store inquiries, please reach out using the official store contact details configured below.',
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    sections: [
      {
        heading: 'How do I choose the right UK size?',
        body: 'Every product detail page includes a UK / US / EU / cm Size Guide. Measure your longest foot while standing and leave approximately 0.5 cm of toe room for athletic footwear.',
      },
      {
        heading: 'Which payment methods are supported?',
        body: 'Cash on Delivery (COD) is available where enabled in store settings. Online gateway payments via Razorpay (UPI, debit/credit cards, net banking) are scheduled for the next phase.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    sections: [
      {
        heading: 'Customer Data Protection',
        body: 'STRIDE STUDIO collects only the profile, delivery address, and order details necessary to fulfill purchases and manage customer accounts. Payment card details are never stored on our servers.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      {
        heading: 'Pricing & Availability',
        body: 'All prices are displayed in Indian Rupees (INR). Product availability, coupon eligibility, shipping fees, and applicable GST taxes are verified server-side at checkout.',
      },
    ],
  },
  shipping: {
    title: 'Shipping Policy',
    sections: [
      {
        heading: 'Delivery Across India',
        body: 'Shipping rates, free-shipping thresholds, and serviceable Indian states/PIN codes are governed by the active shipping configuration set by STRIDE STUDIO.',
      },
    ],
  },
  returns: {
    title: 'Return & Refund Policy',
    sections: [
      {
        heading: 'Return & Exchange Guidelines',
        body: 'Return windows, eligible footwear categories, and inspection rules are published once finalized by store operations. Contact support for assistance with any delivered order.',
      },
    ],
  },
};

export function InfoPage({ pageKey = 'about' }) {
  const { config } = useStoreConfig();
  const content = PAGES[pageKey] || PAGES.about;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-ink sm:text-4xl border-b border-surface-border pb-4">
        {content.title}
      </h1>

      <div className="mt-6 space-y-6">
        {content.sections.map((sec) => (
          <section key={sec.heading} className="rounded-xl border border-surface-border bg-surface p-6">
            <h2 className="font-display text-xl font-bold uppercase text-ink">{sec.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-body">{sec.body}</p>
          </section>
        ))}

        {pageKey === 'contact' && (
          <section className="rounded-xl border border-surface-border bg-surface-subtle p-6 text-sm space-y-2">
            <h2 className="font-display text-xl font-bold uppercase text-ink">Support Channels</h2>
            <p>
              <strong>Email:</strong> {config.support_email || 'Not yet configured in Store Settings'}
            </p>
            <p>
              <strong>Phone:</strong> {config.support_phone || 'Not yet configured in Store Settings'}
            </p>
          </section>
        )}

        <div className="pt-2">
          <Link to="/shop" className="text-xs font-bold uppercase text-brand-orange-text hover:underline">
            ← Continue Shopping Footwear
          </Link>
        </div>
      </div>
    </div>
  );
}
