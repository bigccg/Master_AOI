// The template's extra SweetAlert2 styling must not reach the AOI popups
// (aoi/flash.ts), which keep SweetAlert2's own look and animations.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Swal from 'sweetalert2';
import { showFlash } from '@/aoi/flash';

// jsdom has no matchMedia (SweetAlert2's success icon and flash.ts read it).
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

const css = readFileSync('src/utility/Sweet_alert/Swal_custom.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const parsedRules = () =>
  (css.match(/[^{}]+\{[^{}]*\}/g) ?? [])
    .map((raw) => {
      const idx = raw.indexOf('{');
      return {
        selector: raw.slice(0, idx).trim(),
        body: raw.slice(idx + 1, -1),
      };
    })
    .filter((r) => !/^\d+%$/.test(r.selector));

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  Swal.close();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.body.className = '';
  document.documentElement.className = '';
});

test("does not redefine SweetAlert2's own keyframes", () => {
  expect(css).not.toMatch(/@keyframes\s+swal2-/);
});

test('animations and button hover only on popups that opt in with .smf-swal', () => {
  const scoped = parsedRules().filter((r) => /animation:|transform:\s*translateY\(-1px\)/.test(r.body));
  expect(scoped.length).toBeGreaterThan(0);
  scoped.forEach((r) =>
    r.selector
      .split(',')
      .forEach((sel) => expect(sel.trim()).toMatch(/^\.smf-swal\b/)),
  );
});

test('backdrop blur and tint do not apply to flash toasts or no-backdrop modals', () => {
  const containerBackdropRules = parsedRules().filter((r) =>
    /backdrop-filter:|background(-color)?:/i.test(r.body),
  );
  const blurRules = containerBackdropRules.filter((r) => /backdrop-filter:/i.test(r.body));
  expect(blurRules.length).toBeGreaterThan(0);

  showFlash('ok', 'Signed in');
  const toastContainer = Swal.getContainer();
  expect(toastContainer).not.toBeNull();
  for (const rule of containerBackdropRules) {
    expect(toastContainer!.matches(rule.selector)).toBe(false);
  }

  void Swal.fire({ titleText: 'No backdrop', backdrop: false });
  const noBackdropContainer = Swal.getContainer();
  expect(noBackdropContainer).not.toBeNull();
  for (const rule of containerBackdropRules) {
    expect(noBackdropContainer!.matches(rule.selector)).toBe(false);
  }

  void Swal.fire({ titleText: 'Modal' });
  const modalContainer = Swal.getContainer();
  expect(modalContainer).not.toBeNull();
  expect(blurRules.some((rule) => modalContainer!.matches(rule.selector))).toBe(true);
});
