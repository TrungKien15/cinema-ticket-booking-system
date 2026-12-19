export function resolveManualChunk(id) {
  if (!id || !id.includes('node_modules')) {
    return undefined;
  }

  const normalized = id.replace(/\\/g, '/');

  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/react-router') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react';
  }

  if (normalized.includes('/node_modules/@tanstack/')) {
    return 'vendor-query';
  }

  if (normalized.includes('/node_modules/lucide-react/')) {
    return 'vendor-icons';
  }

  if (
    normalized.includes('/node_modules/motion/') ||
    normalized.includes('/node_modules/framer-motion/')
  ) {
    return 'vendor-motion';
  }

  return undefined;
}
