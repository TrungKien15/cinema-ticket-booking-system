import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export function Popover({ open, onOpenChange, children, className }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        onOpenChange?.(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {children}
    </div>
  );
}

export function PopoverContent({ open, className, children, ...props }) {
  if (!open) return null;

  return (
    <div
      className={cn(
        'absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-white/10 bg-[#11141C] text-[#EEF0F5] shadow-2xl',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
