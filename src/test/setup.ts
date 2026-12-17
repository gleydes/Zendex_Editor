import '@testing-library/jest-dom/vitest';

// CodeMirror mede texto com Range/ResizeObserver, que o jsdom não
// implementa. Sem estes stubs o editor monta, mas cospe TypeError
// assíncrono e pode derrubar o smoke test sob carga.
if (typeof Range !== 'undefined') {
  Range.prototype.getClientRects = function getClientRects() {
    return [] as unknown as DOMRectList;
  };
  Range.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      toJSON: () => ({}),
    } as DOMRect;
  };
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
