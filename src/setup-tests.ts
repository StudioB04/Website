import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll } from "vitest";

/**
 * jsdom does not implement `matchMedia`, which the design system hooks read (`useWindowSize`, used by `MainNavigation` to choose
 * between the expanded menu and the dialog menu). Without it, any render of the layout crashes. By default no query matches (narrow screen);
 * a test can replace this stub with `vi.stubGlobal("matchMedia", …)`.
 */
beforeAll(() => {
  Object.defineProperty(globalThis, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => {
  cleanup();
});
