import { describe, it, expect, beforeEach } from 'vitest';
import { resolveAppBase, appUrl } from '../appBase';
import { getThemeColors, observeThemeChanges } from '../../themeUtils';

describe('appBase utilities', () => {
  it('resolves base paths cleanly for nested Apache prefixes and root URLs', () => {
    expect(resolveAppBase('/aoi-web-php/programs.html')).toBe('/aoi-web-php');
    expect(resolveAppBase('/aoi-web-php/index.html')).toBe('/aoi-web-php');
    expect(resolveAppBase('/aoi-web-php/')).toBe('/aoi-web-php');
    expect(resolveAppBase('/index.html')).toBe('');
    expect(resolveAppBase('/')).toBe('');
  });

  it('builds app URLs cleanly under nested prefixes and root paths', () => {
    expect(appUrl('api/boards.php', '/aoi-web-php')).toBe('/aoi-web-php/api/boards.php');
    expect(appUrl('/api/boards.php', '/aoi-web-php')).toBe('/aoi-web-php/api/boards.php');
    expect(appUrl('programs.html', '')).toBe('/programs.html');
  });
});

describe('themeUtils', () => {
  beforeEach(() => {
    document.documentElement.style.cssText = '';
    document.documentElement.removeAttribute('data-theme');
  });

  it('falls back cleanly when CSS vars are missing or invalid without throwing', () => {
    document.documentElement.style.setProperty('--color-secondary', 'not-a-color');
    const colors = getThemeColors();
    expect(colors.primary).toBeNull();
    expect(colors.secondary).toBeNull();
  });

  it('parses oklch CSS variables into hex strings and observes data-theme changes', async () => {
    document.documentElement.style.setProperty('--color-primary', 'oklch(0.6 0.2 250)');
    document.documentElement.style.setProperty('--color-base-100', 'oklch(1 0 0)');
    const colors = getThemeColors();
    expect(colors.primary).toMatch(/^#[0-9a-f]{6}$/i);
    expect(colors['base-100']?.toLowerCase()).toBe('#ffffff');

    let called = 0;
    const observer = observeThemeChanges(() => {
      called += 1;
    });
    document.documentElement.setAttribute('data-theme', 'Dark-Purple');
    await Promise.resolve();
    expect(called).toBe(1);
    observer.disconnect();
  });
});
