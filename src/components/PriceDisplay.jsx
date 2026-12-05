import { computeDiscountPercent, formatINR } from '../utils/formatters';

export function PriceDisplay({ mrp, sellingPrice, compact = false }) {
  const discountPct = computeDiscountPercent(mrp, sellingPrice);
  const hasDiscount = Number(sellingPrice) < Number(mrp);

  return (
    <div className={`flex items-baseline gap-2 tabular-nums ${compact ? 'text-xs' : 'text-sm'}`}>
      <span className="font-bold text-ink">{formatINR(sellingPrice)}</span>
      {hasDiscount && (
        <>
          <span className="text-ink-muted line-through text-xs">{formatINR(mrp)}</span>
          <span className="text-xs font-semibold text-brand-orange-text">
            {discountPct}% off
          </span>
        </>
      )}
    </div>
  );
}
