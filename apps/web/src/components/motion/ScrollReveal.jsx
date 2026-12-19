import { m } from 'motion/react';
import { CINEMA_EASE } from './motionTokens';

export function ScrollReveal({ children, className, delay = 0 }) {
  if (typeof IntersectionObserver === 'undefined') {
    return <div className={className}>{children}</div>;
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.36, ease: CINEMA_EASE, delay }}
      className={className}
    >
      {children}
    </m.div>
  );
}
