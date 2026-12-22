export type KioskThemeId =
  | 'dartmouth-red'
  | 'gallery-light'
  | 'maritime-dark'
  | 'dartmouth-dark';

export interface KioskThemeOption {
  id: KioskThemeId;
  name: string;
  subtitle: string;
  mode: 'light' | 'dark';
  swatches: [string, string, string, string]; // [background, primary, accent, surface]
}

export const DEFAULT_KIOSK_THEME: KioskThemeId = 'dartmouth-red';
export const THEME_LS_KEY = 'dartmouth_museum_theme_v1';

export const KIOSK_THEMES: KioskThemeOption[] = [
  {
    id: 'dartmouth-red',
    name: 'Dartmouth Heritage Red',
    subtitle: 'Light gallery alabaster with Dartmouth Museum #800000 & #510000 reds',
    mode: 'light',
    swatches: ['#faf8f5', '#510000', '#800000', '#ffffff'],
  },
  {
    id: 'gallery-light',
    name: 'Gallery Alabaster',
    subtitle: 'Bright museum white & warm limestone with classic navy & bronze',
    mode: 'light',
    swatches: ['#f6f4ef', '#1f3b5c', '#a8741a', '#ffffff'],
  },
  {
    id: 'maritime-dark',
    name: 'Maritime Slate & Brass',
    subtitle: 'Low-glare dark slate (#10161d) & warm brass (#d99b26) for dim galleries',
    mode: 'dark',
    swatches: ['#10161d', '#1d2836', '#d99b26', '#161f29'],
  },
  {
    id: 'dartmouth-dark',
    name: 'Dartmouth Crimson Dark',
    subtitle: 'Low-light burgundy (#510000 / #800000) with warm parchment & gold',
    mode: 'dark',
    swatches: ['#160b0d', '#510000', '#b31b1b', '#221114'],
  },
];

export function isValidKioskTheme(value: unknown): value is KioskThemeId {
  return KIOSK_THEMES.some((t) => t.id === value);
}

export function getStoredKioskTheme(): KioskThemeId {
  try {
    const raw = localStorage.getItem(THEME_LS_KEY);
    if (isValidKioskTheme(raw)) return raw;
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_KIOSK_THEME;
}

export function setStoredKioskTheme(theme: KioskThemeId): KioskThemeId {
  const valid = isValidKioskTheme(theme) ? theme : DEFAULT_KIOSK_THEME;
  try {
    localStorage.setItem(THEME_LS_KEY, valid);
  } catch {
    // Ignore
  }
  return valid;
}
