import { ALargeSmall, Bell, BookOpenText, ChevronDown, Languages, Moon, MoonStar, Palette, Sun, Type, X } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BIBLE_SLEEP_TIMER_LABELS, useBibleAudio, type BibleSleepTimerOption } from "../../context/BibleAudioContext";
import type { ThemeMode } from "../../context/ThemeContext";
import {
  ENGLISH_FONT_FAMILY_CLASSES,
  ENGLISH_FONT_FAMILY_LABELS,
  ENGLISH_FONT_FAMILY_OPTIONS,
  ENGLISH_VERSION_LABELS,
  ENGLISH_VERSION_OPTIONS,
  FONT_FAMILY_CLASSES,
  FONT_FAMILY_LABELS,
  FONT_FAMILY_OPTIONS,
  type FontSize,
  type ReadingPrefs,
} from "../../utils/bibleReadingPrefs";

interface BibleSettingsModalProps {
  prefs: ReadingPrefs;
  updatePrefs: (partial: Partial<ReadingPrefs>) => void;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  pushSubscribed: boolean;
  pushBusy: boolean;
  onToggleNotifications: () => void;
  onClose: () => void;
}

const SELECTED =
  "bg-[var(--color-gold)] text-black border-transparent font-bold shadow-[0_2px_10px_-2px_rgba(0,0,0,0.4)]";
const UNSELECTED = "border-border text-fg-muted hover:text-fg hover:border-fg-subtle";

// Duration options first (shortest to longest), "End of current chapter"
// last — same ordering SleepTimerContext's own music sleep timer uses for
// its analogous options.
const BIBLE_SLEEP_TIMER_OPTIONS: BibleSleepTimerOption[] = [
  "off",
  "10min",
  "15min",
  "30min",
  "45min",
  "1hour",
  "end_of_chapter",
];

function Section({ icon: Icon, label, children }: { icon: ComponentType<{ size?: number }>; label: string; children: ReactNode }) {
  return (
    <section
      className="rounded-2xl p-3.5 mb-3"
      style={{
        background: "color-mix(in oklab, var(--color-fg) 4%, transparent)",
        boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--color-fg) 7%, transparent)",
      }}
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold text-fg-muted uppercase tracking-wide mb-2.5">
        <Icon size={13} />
        {label}
      </p>
      {children}
    </section>
  );
}

// One place for everything about how a visitor reads the Bible section —
// language, English translation, Amharic font, text size, light/dark
// appearance, and the daily-verse reminder — instead of these being spread
// across the chapter reader's own small popover and a lone bell icon. A
// full-screen overlay rather than a bottom sheet, since it has enough
// sections to be worth its own dedicated screen. Portaled to document.body
// like BibleListModal, for the same stacking-context reason documented
// there (nested z-50 would still paint below the bottom nav's fixed z-30).
export default function BibleSettingsModal({
  prefs,
  updatePrefs,
  mode,
  setMode,
  pushSubscribed,
  pushBusy,
  onToggleNotifications,
  onClose,
}: BibleSettingsModalProps) {
  const { sleepOption, sleepRemainingLabel, setSleepOption } = useBibleAudio();
  const [sleepExpanded, setSleepExpanded] = useState(false);
  const sleepSummary = sleepOption === "off" ? "Off" : sleepRemainingLabel ?? BIBLE_SLEEP_TIMER_LABELS[sleepOption];
  const [languageExpanded, setLanguageExpanded] = useState(false);
  const languageSummary =
    prefs.language === "am"
      ? `አማርኛ · ${FONT_FAMILY_LABELS[prefs.fontFamily]}`
      : `English · ${prefs.englishVersion.toUpperCase()} · ${ENGLISH_FONT_FAMILY_LABELS[prefs.englishFontFamily]}`;
  return createPortal(
    <div
      className="bible-scope fixed inset-0 z-50 bg-elevated overflow-y-auto overscroll-y-contain p-5 pb-10"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 2rem)" }}
    >
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-agbalumo text-xl font-bold text-gold">Bible Settings</h2>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-hover transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-fg-muted mb-5">Customize how you read and hear scripture.</p>

        <Section icon={Bell} label="ማሳሰቢያ · Daily reminder">
          <button
            onClick={onToggleNotifications}
            disabled={pushBusy}
            className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-colors disabled:opacity-60 ${
              pushSubscribed ? "border-transparent bg-white/10" : "border-border hover:bg-hover"
            }`}
          >
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{ background: pushSubscribed ? "var(--color-gold)" : "var(--color-elevated-hover)" }}
            >
              <Bell size={16} className={pushSubscribed ? "text-black" : "text-fg-muted"} fill={pushSubscribed ? "currentColor" : "none"} />
            </span>
            <span className="flex-1 text-left">
              <span className="block text-sm font-semibold text-fg">Daily verse notification</span>
              <span className="block text-xs text-fg-muted mt-0.5">
                {pushSubscribed ? "On — you'll get a daily verse" : "Off — tap to enable"}
              </span>
            </span>
          </button>
        </Section>

        <Section icon={Moon} label="የእንቅልፍ ሰዓት · Sleep timer">
          <button
            onClick={() => setSleepExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-border hover:bg-hover transition-colors"
          >
            <span
              className="text-sm font-bold truncate"
              style={{ color: sleepOption === "off" ? "var(--color-fg)" : "var(--color-gold-dark)" }}
            >
              {sleepSummary}
            </span>
            <ChevronDown
              size={15}
              className={`shrink-0 text-fg-muted transition-transform ${sleepExpanded ? "rotate-180" : ""}`}
            />
          </button>

          {sleepExpanded && (
            <div className="mt-2.5">
              <p className="text-xs text-fg-muted mb-2.5">
                Stop listening automatically — picks up again fresh next time, not from where it left off.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {BIBLE_SLEEP_TIMER_OPTIONS.map((o) => (
                  <button
                    key={o}
                    onClick={() => setSleepOption(o)}
                    className={`rounded-md border px-2 py-2.5 text-left transition-colors ${
                      sleepOption === o ? SELECTED : UNSELECTED
                    }`}
                  >
                    <span className="block text-xs font-bold">{BIBLE_SLEEP_TIMER_LABELS[o]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Section>

        <Section icon={Languages} label="ቋንቋ · Language">
          <button
            onClick={() => setLanguageExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-border hover:bg-hover transition-colors"
          >
            <span className="text-sm font-bold text-fg truncate">{languageSummary}</span>
            <ChevronDown
              size={15}
              className={`shrink-0 text-fg-muted transition-transform ${languageExpanded ? "rotate-180" : ""}`}
            />
          </button>

          {languageExpanded && (
            <div className="mt-2.5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updatePrefs({ language: "am" })}
                  className={`flex-1 py-2.5 rounded-md font-semibold text-sm border transition-colors ${
                    prefs.language === "am" ? SELECTED : UNSELECTED
                  }`}
                >
                  አማርኛ
                </button>
                <button
                  onClick={() => updatePrefs({ language: "en" })}
                  className={`flex-1 py-2.5 rounded-md font-semibold text-sm border transition-colors ${
                    prefs.language === "en" ? SELECTED : UNSELECTED
                  }`}
                >
                  English
                </button>
              </div>

              {prefs.language === "en" && (
                <div>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold text-fg-muted uppercase tracking-wide mb-1.5">
                    <BookOpenText size={11} />
                    Version
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {ENGLISH_VERSION_OPTIONS.map((v) => (
                      <button
                        key={v}
                        onClick={() => updatePrefs({ englishVersion: v })}
                        className={`rounded-md border px-2 py-2 text-left transition-colors ${
                          prefs.englishVersion === v ? SELECTED : UNSELECTED
                        }`}
                      >
                        <span className="block text-xs font-bold uppercase">{v}</span>
                        <span className="block text-[10px] font-semibold opacity-80 leading-tight">{ENGLISH_VERSION_LABELS[v]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="flex items-center gap-1.5 text-[10px] font-bold text-fg-muted uppercase tracking-wide mb-1.5">
                  <Type size={11} />
                  {prefs.language === "am" ? "የፊደል ቅርፅ · Font" : "Font"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {prefs.language === "am"
                    ? FONT_FAMILY_OPTIONS.map((f) => (
                        <button
                          key={f}
                          onClick={() => updatePrefs({ fontFamily: f })}
                          className={`rounded-md border px-2 py-2 text-left transition-colors ${
                            prefs.fontFamily === f ? SELECTED : UNSELECTED
                          }`}
                        >
                          <span className={`block text-[1rem] leading-none mb-1 ${FONT_FAMILY_CLASSES[f]}`}>ብርሃን</span>
                          <span className="block text-[10px] font-semibold opacity-80">{FONT_FAMILY_LABELS[f]}</span>
                        </button>
                      ))
                    : ENGLISH_FONT_FAMILY_OPTIONS.map((f) => (
                        <button
                          key={f}
                          onClick={() => updatePrefs({ englishFontFamily: f })}
                          className={`rounded-md border px-2 py-2 text-left transition-colors ${
                            prefs.englishFontFamily === f ? SELECTED : UNSELECTED
                          }`}
                        >
                          <span className={`block text-[1rem] leading-none mb-1 ${ENGLISH_FONT_FAMILY_CLASSES[f]}`}>Aa</span>
                          <span className="block text-[10px] font-semibold opacity-80">{ENGLISH_FONT_FAMILY_LABELS[f]}</span>
                        </button>
                      ))}
                </div>
              </div>
            </div>
          )}
        </Section>

        <Section icon={ALargeSmall} label="የፊደል መጠን · Text size">
          <div className="flex items-center gap-2">
            {(["sm", "md", "lg", "xl"] as FontSize[]).map((s) => (
              <button
                key={s}
                onClick={() => updatePrefs({ fontSize: s })}
                className={`flex-1 py-2 rounded-md font-semibold border transition-colors ${
                  s === "sm" ? "text-xs" : s === "md" ? "text-sm" : s === "lg" ? "text-[1rem]" : "text-lg"
                } ${prefs.fontSize === s ? SELECTED : UNSELECTED}`}
              >
                Aa
              </button>
            ))}
          </div>
        </Section>

        <Section icon={Palette} label="ገጽታ · Appearance">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode("light")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-md font-semibold text-sm border transition-colors ${
                mode === "light" ? SELECTED : UNSELECTED
              }`}
            >
              <Sun size={14} />
              Light
            </button>
            <button
              onClick={() => setMode("dark")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-md font-semibold text-sm border transition-colors ${
                mode === "dark" ? SELECTED : UNSELECTED
              }`}
            >
              <Moon size={14} />
              Gray
            </button>
            <button
              onClick={() => setMode("deep-dark")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-md font-semibold text-sm border transition-colors ${
                mode === "deep-dark" ? SELECTED : UNSELECTED
              }`}
            >
              <MoonStar size={14} />
              Deep Dark
            </button>
          </div>
        </Section>
      </div>
    </div>,
    document.body
  );
}
