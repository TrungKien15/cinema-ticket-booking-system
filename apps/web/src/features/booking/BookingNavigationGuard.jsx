import { useContext, useEffect } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

// Signing in keeps the held seats: the login page returns to this booking, which is restored from sessionStorage.
const EXCLUDED_PATHS = ['/booking/payment-return', '/booking/confirmation', '/login'];

function isExcludedNextPath(pathname = '') {
  return EXCLUDED_PATHS.some((prefix) => pathname.startsWith(prefix));
}

function DataRouterNavigationBlocker({ shouldBlock, onConfirmLeave }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!shouldBlock) return false;
    if (currentLocation.pathname === nextLocation.pathname) return false;
    if (isExcludedNextPath(nextLocation.pathname)) return false;
    return true;
  });

  const handleConfirm = async () => {
    await onConfirmLeave?.();
    blocker.proceed?.();
  };

  return (
    <Dialog open={blocker.state === 'blocked'}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rời khỏi quá trình đặt vé?</DialogTitle>
          <DialogDescription>
            Bạn đang giữ ghế cho suất chiếu này. Nếu rời khỏi trang, các ghế đang giữ sẽ được nhả
            lại cho khách khác.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => blocker.reset?.()}>
            Ở lại trang
          </Button>
          <Button variant="destructive" onClick={handleConfirm}>
            Rời trang & nhả ghế
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Guards both in-app SPA navigation (useBlocker when inside Data Router)
 * and external browser unload / tab close (beforeunload) while holding seats.
 */
export function BookingNavigationGuard({ shouldBlock, onConfirmLeave }) {
  useEffect(() => {
    if (!shouldBlock || typeof window === 'undefined') {
      return undefined;
    }

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [shouldBlock]);

  const dataRouterCtx = useContext(UNSAFE_DataRouterContext);
  if (!dataRouterCtx) {
    return null;
  }

  return (
    <DataRouterNavigationBlocker
      shouldBlock={shouldBlock}
      onConfirmLeave={onConfirmLeave}
    />
  );
}
