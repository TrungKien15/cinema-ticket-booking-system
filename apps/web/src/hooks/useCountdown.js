import { useEffect, useMemo, useRef, useState } from 'react';

export function parseExpiresAt(expiresAt) {
  if (!expiresAt) return null;
  if (typeof expiresAt === 'number') {
    return Number.isFinite(expiresAt) ? expiresAt : null;
  }
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) ? ts : null;
}

export function formatCountdownMs(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function useCountdown(expiresAt, { onExpire, clockOffsetMs = 0 } = {}) {
  const targetMs = useMemo(() => parseExpiresAt(expiresAt), [expiresAt]);
  const offset = Number.isFinite(Number(clockOffsetMs)) ? Number(clockOffsetMs) : 0;
  const [nowMs, setNowMs] = useState(() => Date.now() + offset);
  const onExpireRef = useRef(onExpire);
  const firedForTargetRef = useRef(null);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!targetMs) {
      return undefined;
    }

    const checkAndSync = () => {
      const adjustedNow = Date.now() + offset;
      setNowMs(adjustedNow);
      if (adjustedNow >= targetMs && firedForTargetRef.current !== targetMs) {
        firedForTargetRef.current = targetMs;
        onExpireRef.current?.();
        return true;
      }
      return false;
    };

    const syncTimer = setTimeout(checkAndSync, 0);

    const interval = setInterval(() => {
      if (checkAndSync()) {
        clearInterval(interval);
      }
    }, 1000);

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        if (checkAndSync()) {
          clearInterval(interval);
        }
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearTimeout(syncTimer);
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [offset, targetMs]);

  if (!targetMs) {
    return {
      isActive: false,
      remainingMs: 0,
      secondsLeft: 0,
      formatted: '00:00',
      isExpired: false,
      isUrgent: false,
    };
  }

  const remainingMs = Math.max(0, targetMs - nowMs);
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const isExpired = remainingMs <= 0;
  const isUrgent = !isExpired && remainingMs <= 60 * 1000;

  return {
    isActive: true,
    remainingMs,
    secondsLeft,
    formatted: formatCountdownMs(remainingMs),
    isExpired,
    isUrgent,
  };
}
