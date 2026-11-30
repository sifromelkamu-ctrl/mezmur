import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { hexToRgb, rgbToHsl, shade } from "../utils/colorExtraction";

export interface AccentTheme {
  id: string;
  name: string;
  brand: string;
  brandDark: string;
  brandGlow: string;
}

// Trimmed to exactly three curated presets plus the always-available Custom
// picker (CUSTOM_THEME_ID, handled separately below) — simpler than offering
// a wall of swatches, and these three were the standouts (a jewel-tone
// purple/emerald/teal spread) from the larger set this used to be.
export const ACCENT_THEMES: AccentTheme[] = [
  { id: "purple", name: "Royal Purple", brand: "#7c5cff", brandDark: "#5b3fe0", brandGlow: "#a78bfa" },
  { id: "emerald", name: "Deep Emerald", brand: "#059669", brandDark: "#047857", brandGlow: "#34d399" },
  // Promoted from a hand-picked custom color to a named preset — dark/glow
  // derived the same way a custom pick's are (see resolveAccentTheme's
  // CUSTOM_THEME_ID branch: shade(base, 0.38, 1.05) / shade(base, 0.72, 0.85))
  // rather than hand-tuned, so it stays consistent with what choosing this
  // exact hex via the custom picker would have produced.
  { id: "ocean-teal", name: "Ocean Teal", brand: "#3f8798", brandDark: "#377b8b", brandGlow: "#9ec7d1" },
];

export interface AvatarColorOption {
  id: string;
  name: string;
  color: string;
}

// Selecting this "theme" (for the accent, Now Playing, or avatar picker)
// means that picker's color comes from the user's own picked hex instead of
// one of its curated presets above.
export const CUSTOM_THEME_ID = "custom";

// The "M" logo circle's own color, independent of the app's accent theme —
// a user might run an Ocean Teal accent but still want their own avatar mark
// in Royal Purple. Reuses the same three presets as the accent/Now Playing
// pickers (plus its own Custom color below) so all three color pickers in
// Settings feel like one coherent, equally-simple system.
export const AVATAR_COLOR_OPTIONS: AvatarColorOption[] = ACCENT_THEMES.map((t) => ({
  id: t.id,
  name: t.name,
  color: t.brand,
}));

// Resolves an avatarColorId (+ the live custom hex, only read when the id is
// CUSTOM_THEME_ID) to a background + a legible mark color on top of it. The
// "white" id is DEFAULT_AVATAR_COLOR_ID's sentinel for "never touched this
// setting" — kept as a fallback here rather than a listed preset, so a fresh
// install's avatar mark still renders exactly as it always has.
export function getAvatarColor(id: string, customColor: string = "#ffffff"): { background: string; text: string } {
  if (id === CUSTOM_THEME_ID) {
    const [, , lightness] = rgbToHsl(hexToRgb(customColor));
    return { background: customColor, text: lightness > 0.6 ? "#1f1a17" : "#ffffff" };
  }
  const option = AVATAR_COLOR_OPTIONS.find((o) => o.id === id);
  if (!option) return { background: "#ffffff", text: "#1f1a17" };
  return { background: option.color, text: "#ffffff" };
}

const STORAGE_KEY = "mezmur:accent-theme";
const MODE_STORAGE_KEY = "mezmur:mode";
const AVATAR_COLOR_STORAGE_KEY = "mezmur:avatar-color";
const AVATAR_CUSTOM_COLOR_STORAGE_KEY = "mezmur:avatar-custom-color";
const CUSTOM_COLOR_STORAGE_KEY = "mezmur:custom-accent-color";
const NOW_PLAYING_THEME_STORAGE_KEY = "mezmur:now-playing-theme";
const NOW_PLAYING_CUSTOM_COLOR_STORAGE_KEY = "mezmur:now-playing-custom-color";
const DEFAULT_AVATAR_COLOR_ID = "white";
// Matches DEFAULT_AVATAR_COLOR_ID's own white default — an install that picks
// Custom starts from the same white the "M" mark has always had, rather than
// jumping to some arbitrary hue.
const DEFAULT_AVATAR_CUSTOM_COLOR = "#ffffff";
const DEFAULT_THEME_ID = "ocean-teal";
const DEFAULT_CUSTOM_COLOR = "#7c5cff";
// Now Playing's color is deliberately independent of the app-wide accent
// (see CUSTOM_THEME_ID's own comment) — picking a Royal Purple accent
// shouldn't also force Now Playing purple. It defaults to CUSTOM_THEME_ID
// with this exact hex so an install that never touches the new setting
// still gets Now Playing's original hand-picked teal look, unchanged.
const DEFAULT_NOW_PLAYING_CUSTOM_COLOR = "#1cc4a3";
// Anything that was ever the app-wide *default* (not a deliberate pick) goes
// here so switching the default later migrates every install still sitting
// on the old one forward, rather than leaving them stuck on a color that's
// no longer meant to be the baseline. "green"/"royal" predate ACCENT_THEMES
// entirely; "purple" was the default from the 2026 premium rebrand; "emerald"
// briefly replaced it before Ocean Teal became the default for everyone.
const LEGACY_DEFAULT_IDS = new Set(["green", "royal", "purple", "emerald"]);

// "dark" is the internal value for what the UI now labels "Gray" (its
// original and, until now, only dark option) — kept as-is rather than
// renamed, so an existing stored mezmur:mode value of "dark" keeps meaning
// exactly what it always has for anyone who already picked it. "deep-dark"
// is the new true-near-black option, additive alongside it.
export type ThemeMode = "dark" | "deep-dark" | "light";

// Derives the dark/glow variants a picked-preset theme ships with by hand,
// so a freely-chosen custom color gets the same "feels like one deliberate
// palette" treatment instead of just being reused verbatim for all three
// CSS variables.
function resolveAccentTheme(themeId: string, customColor: string): AccentTheme {
  if (themeId === CUSTOM_THEME_ID) {
    return {
      id: CUSTOM_THEME_ID,
      name: "Custom",
      brand: customColor,
      brandDark: shade(customColor, 0.38, 1.05),
      brandGlow: shade(customColor, 0.72, 0.85),
    };
  }
  return (
    ACCENT_THEMES.find((t) => t.id === themeId) ??
    ACCENT_THEMES.find((t) => t.id === DEFAULT_THEME_ID) ??
    ACCENT_THEMES[0]
  );
}

function applyTheme(theme: AccentTheme) {
  const root = document.documentElement;
  root.style.setProperty("--color-brand", theme.brand);
  root.style.setProperty("--color-brand-dark", theme.brandDark);
  root.style.setProperty("--color-brand-glow", theme.brandGlow);
}

function applyMode(mode: ThemeMode) {
  document.documentElement.classList.toggle("light", mode === "light");
  document.documentElement.classList.toggle("deep-dark", mode === "deep-dark");
  // Native status bar (clock/network/battery row) content color has to be
  // set explicitly — it doesn't auto-adapt to page background the way a
  // browser's does. Overlay lets the app draw full-bleed behind it (same
  // premium edge-to-edge look as Spotify/Apple Music) instead of the OS
  // reserving a solid bar; Style.Light/.Dark below is Capacitor's naming
  // for the *content* color, inverted from how it sounds — Dark means
  // light/white text for dark backgrounds, Light means dark/black text.
  // Both dark variants (gray and deep) want the same light-text style.
  if (Capacitor.isNativePlatform()) {
    StatusBar.setOverlaysWebView({ overlay: true });
    StatusBar.setStyle({ style: mode === "light" ? Style.Light : Style.Dark });
  }
}

interface ThemeContextValue {
  themeId: string;
  setThemeId: (id: string) => void;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  avatarColorId: string;
  setAvatarColorId: (id: string) => void;
  // The custom avatar hex itself, and the setter that both stores it and
  // switches avatarColorId to CUSTOM_THEME_ID — same pattern as the accent
  // custom color below.
  avatarCustomColor: string;
  setAvatarCustomColor: (hex: string) => void;
  // The custom accent hex itself, and the setter that both stores it and
  // switches themeId to CUSTOM_THEME_ID so picking a color also selects it.
  customColor: string;
  setCustomColor: (hex: string) => void;
  // Whatever's actually active right now — one of ACCENT_THEMES or the
  // custom-color-derived one — so any screen (Settings, Now Playing) that
  // needs "the current app color" reads one thing instead of re-deriving
  // it from themeId/customColor itself.
  resolvedTheme: AccentTheme;
  // Now Playing's own color — same shape as the accent theme fields above,
  // but a fully separate selection so choosing an app-wide accent never
  // also changes Now Playing, and vice versa.
  nowPlayingThemeId: string;
  setNowPlayingThemeId: (id: string) => void;
  nowPlayingCustomColor: string;
  setNowPlayingCustomColor: (hex: string) => void;
  resolvedNowPlayingTheme: AccentTheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<string>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored || LEGACY_DEFAULT_IDS.has(stored)) return DEFAULT_THEME_ID;
    return stored;
  });
  const [mode, setModeState] = useState<ThemeMode>(
    () => (localStorage.getItem(MODE_STORAGE_KEY) as ThemeMode | null) ?? "light"
  );
  const [avatarColorId, setAvatarColorIdState] = useState<string>(
    () => localStorage.getItem(AVATAR_COLOR_STORAGE_KEY) ?? DEFAULT_AVATAR_COLOR_ID
  );
  const [avatarCustomColor, setAvatarCustomColorState] = useState<string>(
    () => localStorage.getItem(AVATAR_CUSTOM_COLOR_STORAGE_KEY) ?? DEFAULT_AVATAR_CUSTOM_COLOR
  );
  const [customColor, setCustomColorState] = useState<string>(
    () => localStorage.getItem(CUSTOM_COLOR_STORAGE_KEY) ?? DEFAULT_CUSTOM_COLOR
  );
  const [nowPlayingThemeId, setNowPlayingThemeIdState] = useState<string>(
    () => localStorage.getItem(NOW_PLAYING_THEME_STORAGE_KEY) ?? CUSTOM_THEME_ID
  );
  const [nowPlayingCustomColor, setNowPlayingCustomColorState] = useState<string>(
    () => localStorage.getItem(NOW_PLAYING_CUSTOM_COLOR_STORAGE_KEY) ?? DEFAULT_NOW_PLAYING_CUSTOM_COLOR
  );

  const resolvedTheme = useMemo(() => resolveAccentTheme(themeId, customColor), [themeId, customColor]);
  const resolvedNowPlayingTheme = useMemo(
    () => resolveAccentTheme(nowPlayingThemeId, nowPlayingCustomColor),
    [nowPlayingThemeId, nowPlayingCustomColor]
  );

  useEffect(() => {
    applyTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    applyMode(mode);
  }, [mode]);

  const setThemeId = (id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setThemeIdState(id);
  };

  const setMode = (next: ThemeMode) => {
    localStorage.setItem(MODE_STORAGE_KEY, next);
    setModeState(next);
  };

  const setAvatarColorId = (id: string) => {
    localStorage.setItem(AVATAR_COLOR_STORAGE_KEY, id);
    setAvatarColorIdState(id);
  };

  const setAvatarCustomColor = (hex: string) => {
    localStorage.setItem(AVATAR_CUSTOM_COLOR_STORAGE_KEY, hex);
    setAvatarCustomColorState(hex);
    setAvatarColorId(CUSTOM_THEME_ID);
  };

  const setCustomColor = (hex: string) => {
    localStorage.setItem(CUSTOM_COLOR_STORAGE_KEY, hex);
    setCustomColorState(hex);
    setThemeId(CUSTOM_THEME_ID);
  };

  const setNowPlayingThemeId = (id: string) => {
    localStorage.setItem(NOW_PLAYING_THEME_STORAGE_KEY, id);
    setNowPlayingThemeIdState(id);
  };

  const setNowPlayingCustomColor = (hex: string) => {
    localStorage.setItem(NOW_PLAYING_CUSTOM_COLOR_STORAGE_KEY, hex);
    setNowPlayingCustomColorState(hex);
    setNowPlayingThemeId(CUSTOM_THEME_ID);
  };

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        setThemeId,
        mode,
        setMode,
        avatarColorId,
        setAvatarColorId,
        avatarCustomColor,
        setAvatarCustomColor,
        customColor,
        setCustomColor,
        resolvedTheme,
        nowPlayingThemeId,
        setNowPlayingThemeId,
        nowPlayingCustomColor,
        setNowPlayingCustomColor,
        resolvedNowPlayingTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
