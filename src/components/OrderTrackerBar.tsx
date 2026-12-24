import React from 'react';
import { Check, Package } from 'lucide-react';
import type { OrderStatus } from '../types/index.ts';

export const ORDER_TRACKING_STAGES: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

interface OrderTrackerBarProps {
  status: OrderStatus;
  compact?: boolean;
  className?: string;
}

export const OrderTrackerBar: React.FC<OrderTrackerBarProps> = ({
  status,
  compact = false,
  className = '',
}) => {
  if (status === 'Cancelled') {
    return (
      <div
        className={`border border-black/15 bg-[#F5F5F5] px-4 py-3 text-xs text-[#444444] ${className}`}
      >
        This order has been cancelled. Contact VÉLORA Client Concierge for assistance.
      </div>
    );
  }

  const activeIndex = ORDER_TRACKING_STAGES.indexOf(status);

  return (
    <div
      className={`grid grid-cols-1 gap-3 ${
        compact ? 'sm:grid-cols-5 sm:gap-2' : 'sm:grid-cols-5 sm:gap-4'
      } ${className}`}
      role="list"
      aria-label={`Order progress: ${status}`}
    >
      {ORDER_TRACKING_STAGES.map((stage, idx) => {
        const done = idx <= activeIndex;
        const current = idx === activeIndex;
        return (
          <div
            key={stage}
            role="listitem"
            aria-current={current ? 'step' : undefined}
            className={`border-t-2 pt-2.5 transition-colors ${
              done
                ? 'border-[#111111] text-[#111111]'
                : 'border-black/15 text-[#444444]/60'
            }`}
          >
            <div className={`flex items-center gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'} font-semibold`}>
              {done ? (
                <Check className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} shrink-0`} />
              ) : (
                <Package className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} shrink-0`} />
              )}
              <span className="truncate">{stage}</span>
            </div>
            {!compact && current && (
              <p className="mt-1 text-[11px] font-normal text-[#444444]">Current Stage</p>
            )}
          </div>
        );
      })}
    </div>
  );
};
