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

export function useCountdown(expiresAt, { onExpire } = {}) {
  const targetMs = useMemo(() => parseExpiresAt(expiresAt), [expiresAt]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const onExpireRef = useRef(onExpire);
  const firedForTargetRef = useRef(null);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!targetMs) {
      return undefined;
    }

    const syncTimer = setTimeout(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= targetMs && firedForTargetRef.current !== targetMs) {
        firedForTargetRef.current = targetMs;
        onExpireRef.current?.();
      }
    }, 0);

    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= targetMs && firedForTargetRef.current !== targetMs) {
        firedForTargetRef.current = targetMs;
        onExpireRef.current?.();
        clearInterval(interval);
      }
    }, 1000);

    return () => {
      clearTimeout(syncTimer);
      clearInterval(interval);
    };
  }, [targetMs]);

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
