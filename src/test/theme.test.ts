import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_KIOSK_THEME,
  KIOSK_THEMES,
  getStoredKioskTheme,
  setStoredKioskTheme,
} from '../lib/theme';
import { fetchKioskTheme, saveKioskTheme } from '../lib/firebase';

describe('Kiosk Display Themes', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('includes Dartmouth Museum heritage red (#800000 / #510000) and light/dark options', () => {
    const dartmouthRed = KIOSK_THEMES.find((t) => t.id === 'dartmouth-red');
    expect(dartmouthRed).toBeDefined();
    expect(dartmouthRed?.mode).toBe('light');
    expect(dartmouthRed?.swatches).toContain('#800000');
    expect(dartmouthRed?.swatches).toContain('#510000');

    expect(KIOSK_THEMES.some((t) => t.id === 'gallery-light' && t.mode === 'light')).toBe(true);
    expect(KIOSK_THEMES.some((t) => t.id === 'maritime-dark' && t.mode === 'dark')).toBe(true);
    expect(KIOSK_THEMES.some((t) => t.id === 'dartmouth-dark' && t.mode === 'dark')).toBe(true);
  });

  it('persists and retrieves active kiosk theme locally and via settings helper', async () => {
    expect(getStoredKioskTheme()).toBe(DEFAULT_KIOSK_THEME);

    await saveKioskTheme('gallery-light', 'curator@dartmouthmuseum.org');
    expect(getStoredKioskTheme()).toBe('gallery-light');
    expect(await fetchKioskTheme()).toBe('gallery-light');

    setStoredKioskTheme('dartmouth-dark');
    expect(await fetchKioskTheme()).toBe('dartmouth-dark');
  });
});
