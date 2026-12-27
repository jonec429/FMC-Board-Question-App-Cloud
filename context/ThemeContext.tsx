'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type Theme =
  | 'light'
  | 'minimal'
  | 'paper'
  | 'sage'
  | 'dark'
  | 'slate'
  | 'midnight';

export type ColorIntensity = 'standard' | 'muted' | 'mono';
export type WarmthFilter = 'neutral' | 'warm' | 'amber';
export type ReadingContrast = 'normal' | 'high';

export interface ThemeFilters {
  calmMode: boolean;
  colorIntensity: ColorIntensity;
  warmth: WarmthFilter;
  readingContrast: ReadingContrast;
}

export interface ThemeOption {
  id: Theme;
  label: string;
  description: string;
  group: 'light' | 'dark';
  swatches: {
    bg: string;
    card: string;
    accent: string;
    border: string;
  };
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'Clean & crisp',
    group: 'light',
    swatches: { bg: '#f8fafc', card: '#ffffff', accent: '#1e3a8a', border: '#e2e8f0' },
  },
  {
    id: 'minimal',
    label: 'Clean Minimal',
    description: 'Monochrome & quiet',
    group: 'light',
    swatches: { bg: '#fafafa', card: '#ffffff', accent: '#27272a', border: '#e4e4e7' },
  },
  {
    id: 'paper',
    label: 'Warm Paper',
    description: 'Soft sepia reading',
    group: 'light',
    swatches: { bg: '#f7f2e8', card: '#fdfaf4', accent: '#7c5332', border: '#e2d7c5' },
  },
  {
    id: 'sage',
    label: 'Calm Sage',
    description: 'Muted clinical teal',
    group: 'light',
    swatches: { bg: '#f2f6f4', card: '#ffffff', accent: '#2f6f62', border: '#d4e1dc' },
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Charcoal slate',
    group: 'dark',
    swatches: { bg: '#0f172a', card: '#1e293b', accent: '#3b82f6', border: '#334155' },
  },
  {
    id: 'slate',
    label: 'Soft Slate',
    description: 'Calm neutral dark',
    group: 'dark',
    swatches: { bg: '#181a1f', card: '#21242b', accent: '#8b9eb7', border: '#323742' },
  },
  {
    id: 'midnight',
    label: 'Midnight OLED',
    description: 'True pitch black',
    group: 'dark',
    swatches: { bg: '#000000', card: '#070b14', accent: '#6366f1', border: '#151d32' },
  },
];

const VALID_THEMES: Theme[] = THEME_OPTIONS.map((t) => t.id);
const DARK_THEMES = new Set<Theme>(['dark', 'slate', 'midnight']);

export const DEFAULT_THEME_FILTERS: ThemeFilters = {
  calmMode: false,
  colorIntensity: 'standard',
  warmth: 'neutral',
  readingContrast: 'normal',
};

const THEME_STORAGE_KEY = 'fmc_theme';
const FILTERS_STORAGE_KEY = 'fmc_theme_filters';

function isValidTheme(value: string | null): value is Theme {
  return value !== null && VALID_THEMES.includes(value as Theme);
}

function applyThemeToDom(t: Theme) {
  const root = document.documentElement;
  const isDark = DARK_THEMES.has(t);

  root.setAttribute('data-theme', t);
  root.classList.remove(...VALID_THEMES);

  if (isDark) {
    root.classList.add('dark');
    if (t !== 'dark') {
      root.classList.add(t);
    }
  } else {
    root.classList.add('light');
    if (t !== 'light') {
      root.classList.add(t);
    }
  }

  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = isDark ? 'dark' : 'light';
  }
}

function applyFiltersToDom(filters: ThemeFilters) {
  const root = document.documentElement;
  root.setAttribute('data-calm', filters.calmMode ? 'true' : 'false');
  root.setAttribute('data-intensity', filters.colorIntensity);
  root.setAttribute('data-warmth', filters.warmth);
  root.setAttribute('data-contrast', filters.readingContrast);
}

function parseSavedFilters(raw: string | null): ThemeFilters {
  if (!raw) return DEFAULT_THEME_FILTERS;
  try {
    const parsed = JSON.parse(raw);
    return {
      calmMode: Boolean(parsed?.calmMode),
      colorIntensity:
        parsed?.colorIntensity === 'muted' || parsed?.colorIntensity === 'mono'
          ? parsed.colorIntensity
          : 'standard',
      warmth:
        parsed?.warmth === 'warm' || parsed?.warmth === 'amber'
          ? parsed.warmth
          : 'neutral',
      readingContrast: parsed?.readingContrast === 'high' ? 'high' : 'normal',
    };
  } catch {
    return DEFAULT_THEME_FILTERS;
  }
}

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  filters: ThemeFilters;
  updateFilters: (patch: Partial<ThemeFilters>) => void;
  resetFilters: () => void;
  isDarkTheme: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  const [filters, setFiltersState] = useState<ThemeFilters>(DEFAULT_THEME_FILTERS);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(savedTheme)) {
        setThemeState(savedTheme);
        applyThemeToDom(savedTheme);
      } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const initialTheme: Theme = prefersDark ? 'dark' : 'light';
        setThemeState(initialTheme);
        applyThemeToDom(initialTheme);
      }

      const savedFilters = parseSavedFilters(localStorage.getItem(FILTERS_STORAGE_KEY));
      setFiltersState(savedFilters);
      applyFiltersToDom(savedFilters);
    } catch {
      applyThemeToDom('light');
      applyFiltersToDom(DEFAULT_THEME_FILTERS);
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && isValidTheme(e.newValue)) {
        setThemeState(e.newValue);
        applyThemeToDom(e.newValue);
      }
      if (e.key === FILTERS_STORAGE_KEY) {
        const nextFilters = parseSavedFilters(e.newValue);
        setFiltersState(nextFilters);
        applyFiltersToDom(nextFilters);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }
    applyThemeToDom(newTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    const idx = VALID_THEMES.indexOf(theme);
    const next = VALID_THEMES[(idx + 1) % VALID_THEMES.length];
    setTheme(next);
  }, [theme, setTheme]);

  const updateFilters = useCallback((patch: Partial<ThemeFilters>) => {
    setFiltersState((prev) => {
      const next: ThemeFilters = { ...prev, ...patch };
      try {
        localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      applyFiltersToDom(next);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState(DEFAULT_THEME_FILTERS);
    try {
      localStorage.removeItem(FILTERS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    applyFiltersToDom(DEFAULT_THEME_FILTERS);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        filters,
        updateFilters,
        resetFilters,
        isDarkTheme: DARK_THEMES.has(theme),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
