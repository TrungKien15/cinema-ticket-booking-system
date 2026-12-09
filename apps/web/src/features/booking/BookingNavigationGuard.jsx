import { useContext } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const EXCLUDED_PATHS = ['/booking/payment-return', '/booking/confirmation'];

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
 * Only attaches useBlocker when mounted inside a Data Router (createBrowserRouter / createMemoryRouter),
 * avoiding runtime errors in standalone component tests using MemoryRouter.
 */
export function BookingNavigationGuard({ shouldBlock, onConfirmLeave }) {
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
