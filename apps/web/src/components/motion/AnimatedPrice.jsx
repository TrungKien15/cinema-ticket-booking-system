import { m } from 'motion/react';
import { cn, formatCurrencyVND } from '@/lib/utils';
import { CINEMA_EASE } from './motionTokens';

export function AnimatedPrice({ value, className, ...props }) {
  return (
    <span className={cn('inline-block overflow-hidden align-bottom', className)} {...props}>
      <m.span
        key={value}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: CINEMA_EASE }}
        className="inline-block"
      >
        {formatCurrencyVND(value)}
      </m.span>
    </span>
  );
}
