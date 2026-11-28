import {
  Check,
  ChevronDown,
  Heart,
  ImagePlus,
  Info,
  ListMusic,
  ListPlus,
  Loader2,
  Moon,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useFavorites } from "../context/FavoritesContext";
import { usePlayer, usePlayerProgress } from "../context/PlayerContext";
import { useSleepTimer } from "../context/SleepTimerContext";
import { useTheme } from "../context/ThemeContext";
import { useArtworkPalette } from "../hooks/useArtworkPalette";
import { adminApi, type ArtworkFrame } from "../lib/api";
import { emitArtworkChanged } from "../lib/artworkEvents";
import { hapticImpact, hapticSuccess, hapticTap } from "../lib/haptics";
import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from "../utils/colorExtraction";
import { formatDuration } from "../utils/format";
import { renderWithAmharicStyle } from "../utils/scriptText";
import AddToPlaylistModal from "./AddToPlaylistModal";
import ArtworkEditor from "./ArtworkEditor";
import CoverArt from "./CoverArt";
import EditTrackMetadataModal from "./EditTrackMetadataModal";
import QueuePanel from "./QueuePanel";
import SleepTimerSheet from "./SleepTimerSheet";

interface NowPlayingProps {
  onClose: () => void;
}

// Now Playing's background is derived from the user's chosen app-wide
// accent color (Settings -> Appearance -> Accent color, including their own
// custom pick) rather than one fixed hue for every track — deliberately
// still not derived from currentTrack.gradient (that's used for the artwork
// placeholder/glow only, untouched below): the whole point is that this
// screen matches whatever color the user chose for the rest of the app, the
// same way every button/highlight/glow already does via --color-brand.
// Same 7-stop shape as the original hand-picked teal -> emerald ->
// deep-black gradient (lightness ramps down the same way at the same
// positions), just re-hued to the accent color instead of a fixed teal —
// keeps the "premium continuous blend, not two flat bands" look regardless
// of which color is active.
const NOW_PLAYING_GRADIENT_STOPS: { lightness: number; satMul: number; pos: string }[] = [
  { lightness: 0.45, satMul: 1, pos: "0%" },
  { lightness: 0.4, satMul: 1, pos: "14%" },
  { lightness: 0.31, satMul: 0.95, pos: "32%" },
  { lightness: 0.2, satMul: 0.85, pos: "52%" },
  { lightness: 0.12, satMul: 0.7, pos: "70%" },
  { lightness: 0.07, satMul: 0.5, pos: "86%" },
  { lightness: 0.03, satMul: 0.25, pos: "100%" },
];

function buildNowPlayingBackground(accentHex: string): string {
  const [h, s] = rgbToHsl(hexToRgb(accentHex));
  const stops = NOW_PLAYING_GRADIENT_STOPS.map(
    ({ lightness, satMul, pos }) => `${rgbToHex(hslToRgb([h, Math.min(1, s * satMul), lightness]))} ${pos}`
  );
  return `linear-gradient(180deg, ${stops.join(", ")})`;
}

// Slow, readable scroll speed for overflowing text — the animation's total
// duration is derived from this plus the actual overflow distance (see
// below), rather than a fixed duration, so a longer line always scrolls at
// this same unhurried pace instead of racing by to fit a fixed time.
const MARQUEE_PX_PER_SECOND = 24;
// The keyframe (index.css) spends 70% of its duration actually scrolling —
// 15% pause at the start, 15% held at the end — so the total duration has
// to be inflated by that same fraction for the *scrolling* portion alone to
// take scrollDistance / MARQUEE_PX_PER_SECOND seconds.
const MARQUEE_SCROLL_FRACTION = 0.7;
const MARQUEE_MIN_DURATION_S = 6;

// Scrolls its text horizontally only when it doesn't fit in one line —
// short text just sits still, matching how Spotify/Apple Music do it. Used
// for the title, artist name, and album title, all of which can overflow
// with a long enough name.
function MarqueeText({
  text,
  className,
  wrapperClassName = "",
  style,
}: {
  text: string;
  className: string;
  wrapperClassName?: string;
  style?: React.CSSProperties;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useLayoutEffect(() => {
    setOverflowPx(0);
    const raf = requestAnimationFrame(() => {
      if (containerRef.current && textRef.current) {
        setOverflowPx(Math.max(0, textRef.current.scrollWidth - containerRef.current.clientWidth));
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [text]);

  const overflowing = overflowPx > 0;
  const durationS = Math.max(MARQUEE_MIN_DURATION_S, overflowPx / MARQUEE_PX_PER_SECOND / MARQUEE_SCROLL_FRACTION);

  return (
    <div ref={containerRef} className={`overflow-hidden whitespace-nowrap ${wrapperClassName}`}>
      <span
        ref={textRef}
        className={`${className} ${overflowing ? "marquee-text" : "inline-block truncate max-w-full"}`}
        style={{
          ...style,
          ...(overflowing
            ? ({ ["--marquee-distance" as string]: `${overflowPx}px`, animationDuration: `${durationS}s` } as React.CSSProperties)
            : {}),
        }}
      >
        {renderWithAmharicStyle(text)}
      </span>
    </div>
  );
}

const SWIPE_DISMISS_THRESHOLD = 90;
// Lower than it looks necessary in isolation — with touch-action now handing
// horizontal movement to us immediately (see the artwork's touchAction:
// "pan-y" below) rather than after the browser's own gesture-disambiguation
// delay, a shorter distance reads as equally deliberate but noticeably
// snappier to actually swipe.
const SWIPE_SKIP_THRESHOLD = 45;
const LONG_PRESS_MS = 550;
const DOUBLE_TAP_MS = 300;

export default function NowPlaying({ onClose }: NowPlayingProps) {
  const {
    currentTrack,
    queue,
    isPlaying,
    shuffle,
    repeat,
    togglePlay,
    next,
    prev,
    seek,
    toggleShuffle,
    toggleRepeat,
    playTrack,
  } = usePlayer();
  const progress = usePlayerProgress();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { remainingLabel } = useSleepTimer();
  const { resolvedNowPlayingTheme } = useTheme();
  const nowPlayingBackground = useMemo(
    () => buildNowPlayingBackground(resolvedNowPlayingTheme.brand),
    [resolvedNowPlayingTheme.brand]
  );
  const [showQueue, setShowQueue] = useState(false);
  const [showAddToPlaylist, setShowAddToPlaylist] = useState(false);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [showSongInfo, setShowSongInfo] = useState(false);
  const [likeBurst, setLikeBurst] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [showArtworkEditor, setShowArtworkEditor] = useState(false);
  const [showMetadataEditor, setShowMetadataEditor] = useState(false);
  const [justShared, setJustShared] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  // Same deep-link + navigator.share + clipboard-fallback pattern
  // ConcertDetail's own Share button already uses. Links to the track's
  // album/artist page (whichever it actually has — a standalone single with
  // no linked artist has neither) rather than a nonexistent per-track page,
  // since individual tracks don't have their own route.
  const handleShare = async () => {
    if (!currentTrack) return;
    const path = currentTrack.albumId
      ? `/album/${currentTrack.albumId}`
      : currentTrack.artistId
        ? `/artist/${currentTrack.artistId}`
        : "/";
    const url = `${window.location.origin}${window.location.pathname}#${path}`;
    const title = currentTrack.artistName ? `${currentTrack.title} — ${currentTrack.artistName}` : currentTrack.title;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        hapticSuccess();
        return;
      } catch {
        // user cancelled or share failed — fall through to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setJustShared(true);
      hapticSuccess();
      setTimeout(() => setJustShared(false), 1800);
    } catch {
      // clipboard unavailable — silently ignore, same as Bible's own fallback
    }
  };

  // Admin-only, and only for a standalone Single — a track that belongs to
  // an album has no artwork of its own (Album Artwork Is Master Artwork:
  // the album's own cover is what CoverArt shows here already, via
  // readOnlyArtwork below), so there's nothing of its own to add or replace.
  const canEditSingleCover = user?.role === "admin" && Boolean(currentTrack) && !currentTrack?.albumId;
  // Same admin/single scoping as above, for title/artist name instead of
  // artwork — an album track's metadata is edited from Admin Library
  // Management instead, where the whole album is in view.
  const canEditSingleMeta = canEditSingleCover;

  const handleCoverFilePick = async (file: File) => {
    if (!currentTrack) return;
    setUploadingCover(true);
    try {
      const { track: updated } = await adminApi.uploadCover(file, { trackId: currentTrack.id });
      emitArtworkChanged({
        entityType: "track",
        entityId: currentTrack.id,
        patch: { coverUrl: updated?.coverUrl ?? null, artworkFrame: null },
      });
    } finally {
      setUploadingCover(false);
    }
  };

  // Opened via our own always-visible button below rather than CoverArt's
  // built-in edit pencil, which only reveals on CSS :hover — invisible on a
  // touchscreen phone, which is what this whole app targets. Same recenter/
  // zoom/rotate/flip editor and save path CoverArt itself uses internally.
  const handleArtworkFrameSave = async (frame: ArtworkFrame) => {
    if (!currentTrack) return;
    await adminApi.setArtworkFrame("track", currentTrack.id, frame);
    emitArtworkChanged({ entityType: "track", entityId: currentTrack.id, patch: { artworkFrame: frame } });
  };

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);
  const longPressFired = useRef(false);
  const sheetTouchStart = useRef<{ x: number; y: number } | null>(null);
  const artworkSlotRef = useRef<HTMLDivElement>(null);
  const [artworkSize, setArtworkSize] = useState(0);

  // The artwork slot is a flex-1 region whose height varies with whatever
  // song info/controls need below it, so a square (and therefore a true
  // circle, not an oval) can't be expressed with aspect-ratio CSS alone —
  // aspect-ratio only holds when the height side is unconstrained, but here
  // both width and height are separately constrained by layout. Measuring
  // the slot and picking the smaller side guarantees a perfect square.
  //
  // Capping at 76% of the slot's width (Spotify-style proportions, rather
  // than edge-to-edge) is what's actually behind the inset look — on a
  // width-bound layout this leaves the artwork with visible side margins;
  // on a height-bound one (e.g. landscape) the height cap still wins, so it
  // never overflows vertically either way.
  useLayoutEffect(() => {
    const el = artworkSlotRef.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setArtworkSize(Math.min(width * 0.76, height, 420));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
    };
  }, []);

  // The soft glow behind the artwork — unlike the screen's own fixed
  // background above, this one *does* track the artwork's real dominant
  // colors (sampled from the photo itself when one's loaded), same palette
  // extraction Card.tsx's portrait artist cards already use.
  const artworkPalette = useArtworkPalette(currentTrack?.coverUrl, currentTrack?.gradient ?? ["#134e4a", "#0b0b0d"]);

  if (!currentTrack) return null;

  const duration = currentTrack.duration;
  const progressPct = duration ? (progress / duration) * 100 : 0;

  const handleArtworkTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
    longPressFired.current = false;
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      setShowSongInfo(true);
    }, LONG_PRESS_MS);
  };

  const handleArtworkTouchMove = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleArtworkTouchEnd = (e: React.TouchEvent) => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    if (longPressFired.current || !touchStart.current) {
      touchStart.current = null;
      return;
    }
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;
    touchStart.current = null;

    if (Math.abs(dx) > SWIPE_SKIP_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else prev();
      return;
    }

    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const now = Date.now();
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        if (!isFavorite(currentTrack.id)) toggleFavorite(currentTrack);
        setLikeBurst(true);
        setTimeout(() => setLikeBurst(false), 700);
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
    }
  };

  // Swipe-down-to-dismiss on the whole sheet (not just the artwork).
  const handleSheetTouchStart = (e: React.TouchEvent) => {
    sheetTouchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    if (!sheetTouchStart.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - sheetTouchStart.current.x;
    const dy = touch.clientY - sheetTouchStart.current.y;
    sheetTouchStart.current = null;
    if (dy > SWIPE_DISMISS_THRESHOLD && Math.abs(dy) > Math.abs(dx)) onClose();
  };

  return createPortal(
    <>
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-y-contain backdrop-blur-2xl"
      onTouchStart={handleSheetTouchStart}
      onTouchEnd={handleSheetTouchEnd}
    >
      <div className="absolute inset-0 -z-10" style={{ backgroundImage: nowPlayingBackground }} />

      <div className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-2 shrink-0">
        <button
          onClick={onClose}
          className="w-11 h-11 -ml-1 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-90 transition-all"
          aria-label="Minimize player"
        >
          <ChevronDown size={26} />
        </button>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/75">Now Playing</p>
        <button
          onClick={() => (user ? setShowAddToPlaylist(true) : navigate("/auth"))}
          className="w-11 h-11 -mr-1 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-90 transition-all"
          aria-label="Add to playlist"
        >
          <ListPlus size={22} />
        </button>
      </div>

      <div className="flex-1 flex flex-col px-6 min-h-0 items-center">
        <div ref={artworkSlotRef} className="flex-1 min-h-0 w-full flex items-center justify-center mb-4">
          <div
            className="relative select-none"
            style={{
              width: artworkSize || undefined,
              height: artworkSize || undefined,
              // Without this, the browser spends the first several pixels of
              // every touch move "deciding" whether it's a page pan or our
              // own gesture (iOS Safari in particular), which is what made
              // swipe-to-skip feel laggy/unresponsive — telling it up front
              // that only vertical panning is its concern hands horizontal
              // movement to our touch handlers immediately.
              touchAction: "pan-y",
            }}
            onTouchStart={handleArtworkTouchStart}
            onTouchMove={handleArtworkTouchMove}
            onTouchEnd={handleArtworkTouchEnd}
            onDoubleClick={() => {
              if (!isFavorite(currentTrack.id)) toggleFavorite(currentTrack);
              setLikeBurst(true);
              setTimeout(() => setLikeBurst(false), 700);
            }}
          >
            {/* Soft glow behind the artwork, sized larger than it and
                blurred — colored from the artwork's own extracted palette
                (see artworkPalette above), not the screen's fixed
                background, so it actually reflects what's on the cover. */}
            <div
              aria-hidden
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 rounded-full pointer-events-none"
              style={{
                width: "135%",
                height: "135%",
                background: `radial-gradient(circle, ${artworkPalette.primary}80 0%, ${artworkPalette.secondary}40 45%, transparent 75%)`,
                filter: "blur(48px)",
              }}
            />
            <CoverArt
              gradient={currentTrack.gradient}
              size="lg"
              photoUrl={currentTrack.coverUrl}
              entityType="track"
              entityId={currentTrack.id}
              artworkFrame={currentTrack.artworkFrame}
              readOnlyArtwork={Boolean(currentTrack.albumId)}
              // Suppressed in favor of our own always-visible edit button
              // below — CoverArt's built-in one only reveals on :hover,
              // which never fires on a touchscreen phone.
              hideEditButton={canEditSingleCover}
              className={`shadow-2xl rounded-[22px] w-full h-full ${isPlaying ? "ring-2 ring-white/30" : ""}`}
            />
            {likeBurst && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <Heart size={90} className="text-white drop-shadow-2xl animate-[icon-twinkle_0.7s_ease-out]" fill="white" />
              </div>
            )}
            {canEditSingleCover && (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    coverFileInputRef.current?.click();
                  }}
                  disabled={uploadingCover}
                  className="absolute bottom-2 left-2 w-9 h-9 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-white active:scale-90 transition-all disabled:opacity-60"
                  aria-label={currentTrack.coverUrl ? "Replace cover art" : "Add cover art"}
                >
                  {uploadingCover ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <ImagePlus size={16} />
                  )}
                </button>
                {currentTrack.coverUrl && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowArtworkEditor(true);
                    }}
                    className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-white active:scale-90 transition-all"
                    aria-label="Recenter, zoom, or crop cover art"
                  >
                    <Pencil size={15} />
                  </button>
                )}
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCoverFilePick(file);
                    e.target.value = "";
                  }}
                />
              </>
            )}
          </div>
        </div>

        {showArtworkEditor && currentTrack?.coverUrl && (
          <ArtworkEditor
            photoUrl={currentTrack.coverUrl}
            initialFrame={currentTrack.artworkFrame}
            onClose={() => setShowArtworkEditor(false)}
            onSave={async (frame: ArtworkFrame) => {
              await handleArtworkFrameSave(frame);
              setShowArtworkEditor(false);
            }}
          />
        )}

        {showMetadataEditor && currentTrack && (
          <EditTrackMetadataModal
            track={currentTrack}
            onClose={() => setShowMetadataEditor(false)}
            onSaved={() => setShowMetadataEditor(false)}
          />
        )}

        <div className="w-full max-w-xs mx-auto shrink-0">
          <div className="mb-6 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <MarqueeText
                text={currentTrack.title}
                className="text-2xl font-bold text-white"
                style={{ textShadow: "0 2px 16px rgba(0,0,0,0.35)" }}
              />
              <MarqueeText
                text={currentTrack.artistName ?? ""}
                className="text-base text-white/85"
                wrapperClassName="mt-1"
              />
              {currentTrack.albumTitle && (
                <MarqueeText
                  text={currentTrack.albumTitle}
                  className="text-xs text-white/70"
                  wrapperClassName="mt-0.5"
                />
              )}
            </div>
            {canEditSingleMeta && (
              <button
                onClick={() => setShowMetadataEditor(true)}
                className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors mt-0.5"
                aria-label="Edit song details"
              >
                <Pencil size={15} />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => {
                hapticTap();
                toggleFavorite(currentTrack);
              }}
              className={`flex flex-col items-center gap-1 ${isFavorite(currentTrack.id) ? "text-brand" : "text-white/70"} active:scale-90 transition-all`}
              aria-label={isFavorite(currentTrack.id) ? "Remove from Favorites" : "Add to Favorites"}
            >
              <Heart size={21} fill={isFavorite(currentTrack.id) ? "currentColor" : "none"} />
            </button>
            <button
              onClick={() => setShowQueue(true)}
              className="flex flex-col items-center gap-1 text-white/70 hover:text-white active:scale-90 transition-all"
              aria-label="Show queue"
            >
              <ListMusic size={21} />
            </button>
            <button
              onClick={() => setShowSleepTimer(true)}
              className={`flex flex-col items-center gap-1 ${remainingLabel ? "text-brand" : "text-white/70 hover:text-white"} active:scale-90 transition-all`}
              aria-label="Sleep timer"
            >
              <Moon size={21} />
            </button>
            <button
              onClick={handleShare}
              className="flex flex-col items-center gap-1 text-white/70 hover:text-white active:scale-90 transition-all"
              aria-label="Share"
            >
              {justShared ? <Check size={21} className="text-brand" /> : <Share2 size={21} />}
            </button>
          </div>
          {remainingLabel && <p className="text-center text-xs text-brand -mt-4 mb-5">{remainingLabel}</p>}

          <div className="mb-3">
            <input
              type="range"
              className="seek-xl w-full"
              style={{ ["--progress" as string]: `${progressPct}%` }}
              min={0}
              max={duration || 0}
              value={Math.min(progress, duration)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Seek"
            />
            <div className="flex items-center justify-between text-xs text-white/80 mt-2">
              <span>{formatDuration(progress)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 mb-6 px-1">
            <button
              onClick={toggleShuffle}
              className={`${shuffle ? "text-brand" : "text-white/60 hover:text-white/90"} active:scale-90 transition-all`}
              aria-label="Shuffle"
            >
              <Shuffle size={18} />
            </button>
            <button onClick={prev} className="text-white active:scale-90 transition-all" aria-label="Previous">
              <SkipBack size={32} fill="currentColor" />
            </button>
            <button
              onClick={() => {
                hapticImpact();
                togglePlay();
              }}
              className={`w-20 h-20 rounded-full bg-white flex items-center justify-center text-black active:scale-95 hover:scale-105 transition-all shadow-2xl ${
                isPlaying ? "glow-pulse" : ""
              }`}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause size={32} fill="black" /> : <Play size={32} fill="black" className="ml-1.5" />}
            </button>
            <button onClick={next} className="text-white active:scale-90 transition-all" aria-label="Next">
              <SkipForward size={32} fill="currentColor" />
            </button>
            <button
              onClick={toggleRepeat}
              className={`${repeat ? "text-brand" : "text-white/60 hover:text-white/90"} active:scale-90 transition-all`}
              aria-label="Repeat"
            >
              {repeat ? <Repeat1 size={18} /> : <Repeat size={18} />}
            </button>
          </div>
        </div>
      </div>
      <div className="pb-[calc(env(safe-area-inset-bottom)+16px)] shrink-0" />
      {showQueue && (
        <QueuePanel
          currentTrack={currentTrack}
          queue={queue}
          onSelect={(track) => {
            playTrack(track, queue);
            setShowQueue(false);
          }}
          onClose={() => setShowQueue(false)}
        />
      )}
    </div>
    {showAddToPlaylist && (
      <AddToPlaylistModal track={currentTrack} onClose={() => setShowAddToPlaylist(false)} />
    )}
    {showSleepTimer && <SleepTimerSheet onClose={() => setShowSleepTimer(false)} />}
    {showSongInfo && (
      <div className="fixed inset-0 z-[60] flex items-end justify-center" onClick={() => setShowSongInfo(false)}>
        <div className="absolute inset-0 bg-black/60" />
        <div
          className="relative bg-[#161618] rounded-t-3xl w-full max-w-md p-6 pb-[calc(env(safe-area-inset-bottom)+24px)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-5" />
          <div className="flex items-center gap-2 mb-4">
            <Info size={18} className="text-brand" />
            <h2 className="text-base font-bold text-white">Song Information</h2>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-white/50">Title</dt>
              <dd className="text-white text-right">
                {renderWithAmharicStyle(currentTrack.title)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-white/50">Artist</dt>
              <dd className="text-white text-right">
                {renderWithAmharicStyle(currentTrack.artistName ?? "")}
              </dd>
            </div>
            {currentTrack.albumTitle && (
              <div className="flex justify-between gap-4">
                <dt className="text-white/50">Album</dt>
                <dd className="text-white text-right">
                  {renderWithAmharicStyle(currentTrack.albumTitle)}
                </dd>
              </div>
            )}
            {currentTrack.genre && (
              <div className="flex justify-between gap-4">
                <dt className="text-white/50">Genre</dt>
                <dd className="text-white text-right">{currentTrack.genre}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-white/50">Duration</dt>
              <dd className="text-white text-right">{formatDuration(currentTrack.duration)}</dd>
            </div>
          </dl>
          <button
            onClick={() => setShowSongInfo(false)}
            className="w-full mt-6 bg-white/10 hover:bg-white/15 text-white text-sm font-semibold py-3 rounded-full transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    )}
    </>,
    document.body
  );
}
