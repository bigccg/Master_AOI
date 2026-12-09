import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// jsdom has no canvas: let drawing code (views/Admin/components/SignInBand) skip quietly instead of logging an error.
HTMLCanvasElement.prototype.getContext = () => null;

afterEach(() => {
  cleanup();
});
