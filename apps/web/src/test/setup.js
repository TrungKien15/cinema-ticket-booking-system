import '@testing-library/jest-dom';

if (typeof window !== 'undefined') {
  window.scrollTo = () => {};
}

// Fix Node undici Request + jsdom AbortSignal realm mismatch in React Router Data Router tests
const NativeRequest = globalThis.Request;
let needsSignalShim = false;

if (NativeRequest && typeof AbortController === 'function') {
  try {
    new NativeRequest('http://localhost/', { signal: new AbortController().signal });
  } catch {
    needsSignalShim = true;
  }
}

if (needsSignalShim) {
  globalThis.Request = class TestRequest extends NativeRequest {
    constructor(input, init) {
      if (init && init.signal) {
        const { signal: _signal, ...rest } = init;
        super(input, rest);
      } else {
        super(input, init);
      }
    }
  };
}
