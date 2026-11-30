import { Bell, ChevronRight, Flame, Heart, Music, Plus, Shuffle, Sparkles, User } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ArtTile from "../components/home/ArtTile";
import Card from "../components/Card";
import ConcertSongTile from "../components/home/ConcertSongTile";
import ContinueListeningCard from "../components/home/ContinueListeningCard";
import HeroCarousel, { type HeroSlide } from "../components/home/HeroCarousel";
import NotificationsPanel from "../components/home/NotificationsPanel";
import QuickActionGrid, { type QuickAction } from "../components/home/QuickActionGrid";
import SectionRow from "../components/SectionRow";
import { devotionalLineOfTheDay } from "../data/devotionalLines";
import { useAuth } from "../context/useAuth";
import { useFavorites } from "../context/FavoritesContext";
import { useLanguage } from "../context/LanguageContext";
import { usePlayer } from "../context/PlayerContext";
import { isConcertAlbumItem, isConcertSongItem } from "../lib/concerts";
import { cachedDetailFetch } from "../lib/detailCache";
import {
  albumsApi,
  artistsApi,
  concertsApi,
  featuredBannersApi,
  podcastsApi,
  sermonsApi,
  singlesApi,
  tracksApi,
  type ApiAlbum,
  type ApiArtist,
  type ApiFeaturedBanner,
  type ApiPodcast,
  type ApiConcertItem,
  type ApiSermon,
  type ApiTrack,
} from "../lib/api";
import { getContinueListeningIds } from "../lib/recentlyPlayed";

function greetingKey(): "goodMorning" | "goodAfternoon" | "goodEvening" {
  const hour = new Date().getHours();
  if (hour < 12) return "goodMorning";
  if (hour < 18) return "goodAfternoon";
  return "goodEvening";
}

// Home fully unmounts every time you navigate to another tab (React Router
// only keeps the active route's component alive), so without this, tapping
// back to Home re-ran all 9 list fetches from an empty state every single
// time — a full "Loading..." flash even seconds after you'd just seen this
// exact data. Module-scope (outside the component, so it survives unmount)
// cache of the last-fetched results: a remount seeds its state from here
// synchronously (no loading flash at all) and re-fetches in the background
// to pick up anything new, swapping in silently once it resolves instead of
// blanking the screen first.
interface HomeData {
  artists: ApiArtist[];
  albums: ApiAlbum[];
  // Only ever the up-to-12 tracks Continue Listening actually needs (see
  // the fetch below) — never the full catalog. trackCount is the real
  // catalog-wide total, fetched separately as a plain number.
  tracks: ApiTrack[];
  trackCount: number;
  sermons: ApiSermon[];
  podcasts: ApiPodcast[];
  featuredBanners: ApiFeaturedBanner[];
  concerts: ApiConcertItem[];
  concertAlbumTracks: ApiTrack[];
  singles: ApiTrack[];
}
let homeDataCache: HomeData | null = null;

export default function Home() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { favorites } = useFavorites();
  const { currentTrack, isPlaying, playTrack, shuffle, toggleShuffle } = usePlayer();
  const [artists, setArtists] = useState<ApiArtist[]>(() => homeDataCache?.artists ?? []);
  const [albums, setAlbums] = useState<ApiAlbum[]>(() => homeDataCache?.albums ?? []);
  const [tracks, setTracks] = useState<ApiTrack[]>(() => homeDataCache?.tracks ?? []);
  const [trackCount, setTrackCount] = useState<number>(() => homeDataCache?.trackCount ?? 0);
  const [sermons, setSermons] = useState<ApiSermon[]>(() => homeDataCache?.sermons ?? []);
  const [podcasts, setPodcasts] = useState<ApiPodcast[]>(() => homeDataCache?.podcasts ?? []);
  const [featuredBanners, setFeaturedBanners] = useState<ApiFeaturedBanner[]>(() => homeDataCache?.featuredBanners ?? []);
  const [concerts, setConcerts] = useState<ApiConcertItem[]>(() => homeDataCache?.concerts ?? []);
  const [concertAlbumTracks, setConcertAlbumTracks] = useState<ApiTrack[]>(() => homeDataCache?.concertAlbumTracks ?? []);
  const [singles, setSingles] = useState<ApiTrack[]>(() => homeDataCache?.singles ?? []);
  // Only the very first fetch this session (no cache yet) should show the
  // loading state — a background refresh on a remount swaps data in
  // silently once it resolves, never blanking what's already on screen.
  const [loading, setLoading] = useState(!homeDataCache);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    // allSettled, not all — every section below already guards on its own
    // array being non-empty, so a single slow/failing endpoint (e.g. one
    // heavy query timing out) should only mean that one section stays
    // empty, not blank out every other section that came back fine. With
    // Promise.all, one rejection skips every setter (none of the 9 run),
    // which is exactly what turned "the tracks query is slow today" into
    // "Home shows a full No music imported yet screen" during testing.
    Promise.allSettled([
      artistsApi.list(),
      albumsApi.list(),
      // Continue Listening only ever needs these specific ≤12 ids — never
      // the full catalog (that used to be the single slowest request on
      // this whole page; see tracksApi.byIds's own comment). The catalog
      // -wide count for the "Songs" stat tile is its own plain number.
      tracksApi.byIds(getContinueListeningIds()),
      tracksApi.count(),
      sermonsApi.list(),
      podcastsApi.list(),
      featuredBannersApi.list(),
      concertsApi.list(),
      concertsApi.tracks(),
      singlesApi.list(),
    ])
      .then(([ar, al, tr, tc, se, po, fb, co, cat, si]) => {
        const next: HomeData = {
          artists: ar.status === "fulfilled" ? ar.value : homeDataCache?.artists ?? [],
          albums: al.status === "fulfilled" ? al.value : homeDataCache?.albums ?? [],
          tracks: tr.status === "fulfilled" ? tr.value : homeDataCache?.tracks ?? [],
          trackCount: tc.status === "fulfilled" ? tc.value.count : homeDataCache?.trackCount ?? 0,
          sermons: se.status === "fulfilled" ? se.value : homeDataCache?.sermons ?? [],
          podcasts: po.status === "fulfilled" ? po.value : homeDataCache?.podcasts ?? [],
          featuredBanners: fb.status === "fulfilled" ? fb.value : homeDataCache?.featuredBanners ?? [],
          concerts: co.status === "fulfilled" ? co.value : homeDataCache?.concerts ?? [],
          concertAlbumTracks: cat.status === "fulfilled" ? cat.value : homeDataCache?.concertAlbumTracks ?? [],
          singles: si.status === "fulfilled" ? si.value : homeDataCache?.singles ?? [],
        };
        homeDataCache = next;
        setArtists(next.artists);
        setAlbums(next.albums);
        setTracks(next.tracks);
        setTrackCount(next.trackCount);
        setSermons(next.sermons);
        setPodcasts(next.podcasts);
        setFeaturedBanners(next.featuredBanners);
        setConcerts(next.concerts);
        setConcertAlbumTracks(next.concertAlbumTracks);
        setSingles(next.singles);
      })
      .finally(() => setLoading(false));
  }, []);

  const devotionalLine = useMemo(() => devotionalLineOfTheDay(), []);

  // Regular Albums/New Releases must never include Concert Albums — Concerts
  // is a dedicated category fetched separately above (concertsApi.list(),
  // see server/src/routes/concerts.ts), never derived from this list. This
  // filter is a belt-and-suspenders guard in case a "live"-tagged album ever
  // shows up in the general albums response.
  const catalogAlbums = useMemo(() => albums.filter((a) => a.albumType !== "live"), [albums]);
  // "New Releases" means newly posted to Mezmur, not the content's own
  // nominal release year — sorts by createdAt (when it was actually
  // imported) so an old recording imported today still surfaces here.
  const newReleases = useMemo(
    () =>
      [...catalogAlbums]
        .sort((a, b) => (b.createdAt ? Date.parse(b.createdAt) : 0) - (a.createdAt ? Date.parse(a.createdAt) : 0))
        .slice(0, 12),
    [catalogAlbums]
  );
  const continueListening = useMemo(() => {
    const ids = getContinueListeningIds();
    // Standalone Concert Songs are ApiTrack-shaped but live in `concerts`,
    // not the general `tracks` list — playing one from the Concerts row
    // still logs it via recordPlayed(), but a lookup against `tracks` alone
    // would silently drop it here since it's never actually in that array.
    // A track played from inside a Concert Album is excluded from `tracks`
    // the same way, so it needs its own flattened list too (see
    // concertsApi.tracks()) — neither kind of concert content should be
    // held to a different Continue Listening bar than anything else.
    const concertSongs = concerts.filter(isConcertSongItem);
    // Keeps recency order but collapses to just the most-recently-played
    // track per album — playing several tracks off the same album otherwise
    // repeated that album's tiles down the whole row. A single most-recent
    // card is enough to resume from, and its own card already links into
    // the full album (see ContinueListeningCard's albumHref) to pick up any
    // other track from it. Tracks with no album (standalone singles) have
    // nothing to collapse into, so every one of those still gets its own
    // card.
    const seenAlbums = new Set<string>();
    const result: ApiTrack[] = [];
    for (const id of ids) {
      const tr =
        tracks.find((t) => t.id === id) ??
        concertSongs.find((t) => t.id === id) ??
        concertAlbumTracks.find((t) => t.id === id);
      if (!tr) continue;
      if (tr.albumId) {
        if (seenAlbums.has(tr.albumId)) continue;
        seenAlbums.add(tr.albumId);
      }
      result.push(tr);
    }
    return result;
  }, [tracks, concerts, concertAlbumTracks]);

  // A Continue Listening card for a track that belongs to a Concert Album
  // must link to /concert/:id (ConcertDetail), never /album/:id — Concert
  // Albums are excluded from GET /api/albums, so AlbumDetail can't resolve
  // one anyway. See ContinueListeningCard's albumHref prop.
  const concertAlbumIds = useMemo(
    () => new Set(concerts.filter(isConcertAlbumItem).map((c) => c.id)),
    [concerts]
  );

  const playAlbum = useCallback(
    async (id: string) => {
      const full = await cachedDetailFetch(`album:${id}`, () => albumsApi.get(id));
      if (full.tracks[0]) playTrack(full.tracks[0], full.tracks);
    },
    [playTrack]
  );

  const playArtist = useCallback(
    async (id: string) => {
      const full = await cachedDetailFetch(`artist:${id}`, () => artistsApi.get(id));
      // Single Releases when the artist has any, their top-played tracks
      // otherwise — same fallback ArtistDetail's own Songs section uses.
      const tracks = full.singleReleases.length > 0 ? full.singleReleases : full.topTracks;
      if (tracks[0]) playTrack(tracks[0], tracks);
    },
    [playTrack]
  );

  // Starts a randomized queue from the whole library — no confirmation, no
  // navigation, just play. Turns shuffle mode on (if it isn't already) so
  // every subsequent skip keeps picking randomly too. The full catalog is
  // fetched here, on demand, the moment this is actually tapped — not
  // during Home's own load (see the ids-only/count-only fetch above): a
  // real feature, used rarely, briefly fetching ~2900 tracks beats every
  // single Home visit paying that cost whether shuffle is ever tapped or
  // not.
  const shufflePlay = useCallback(async () => {
    const library = await tracksApi.list().catch(() => []);
    if (library.length === 0) return;
    if (!shuffle) toggleShuffle();
    const randomTrack = library[Math.floor(Math.random() * library.length)];
    playTrack(randomTrack, library);
  }, [shuffle, toggleShuffle, playTrack]);

  // The Home hero carousel is a hand-curated collection (Settings -> Home
  // Featured Banner) — it never falls back to "newest" or "recently
  // imported" albums. An album only ever appears here if an admin explicitly
  // featured it; if nothing's featured, the carousel simply doesn't render
  // (see HeroCarousel's `slides.length === 0` guard).
  const heroSlides: HeroSlide[] = useMemo(
    () =>
      featuredBanners.map((banner) => ({
        id: banner.id,
        tag: banner.badgeText,
        title: banner.title,
        subtitle: banner.subtitle,
        buttonText: banner.buttonText,
        photoUrl: banner.imageUrl,
        gradient: banner.gradient,
        onOpen: () => {
          if (banner.entityType === "album") navigate(`/album/${banner.entityId}`);
        },
        onPlay: () => {
          if (banner.entityType === "album") playAlbum(banner.entityId);
        },
      })),
    [featuredBanners, navigate, playAlbum]
  );

  const quickActions: QuickAction[] = [
    { id: "trending", label: t("trending"), count: `${trackCount} Songs`, icon: Flame, onClick: () => navigate("/songs") },
    {
      id: "new",
      label: t("newReleases"),
      count: `${newReleases.length} Albums`,
      icon: Sparkles,
      onClick: () => navigate("/library?filter=albums"),
    },
    {
      id: "favorites",
      label: t("favorites"),
      count: `${favorites.length} Songs`,
      icon: Heart,
      onClick: () => navigate("/library?filter=favorites"),
    },
    { id: "shuffle", label: t("shuffle"), count: "All Songs", icon: Shuffle, onClick: shufflePlay },
  ];

  if (loading) {
    return (
      <div className="px-5 py-6">
        <p className="text-fg-muted">{t("loading")}</p>
      </div>
    );
  }

  const hasContent = artists.length > 0 || tracks.length > 0 || albums.length > 0;

  if (!hasContent) {
    return (
      <div className="px-5 py-6">
        <div className="flex flex-col items-center justify-center text-center rounded-3xl bg-elevated py-24 px-6">
          <div className="w-16 h-16 rounded-full flex items-center justify-center bg-gradient-to-br from-brand/30 to-transparent ring-2 ring-brand/40 mb-5">
            <Music size={28} className="text-brand" />
          </div>
          <p className="text-lg font-semibold text-fg mb-2">No music has been imported yet.</p>
          <p className="text-sm text-fg-muted max-w-sm">
            Go to <span className="text-fg font-medium">Admin → Import Artist Catalog</span> to add your first artist.
          </p>
        </div>
      </div>
    );
  }

  const initial = (user?.name || user?.email || "?").trim().charAt(0).toUpperCase();

  return (
    <>
    <div className="px-5 py-5">
      {/* Compact header: greeting + devotional line, notification, profile.
          Home has its own fixed warm-gold identity here (like the Bible
          section's pinned teal) — independent of the accent color picker,
          which still drives the shared bottom nav and every other page. */}
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="min-w-0 relative pl-3">
          <span className="absolute left-0 top-0.5 bottom-0.5 w-[3px] rounded-full bg-gold" />
          <h1 className="font-playfair text-[1.7rem] font-bold leading-tight text-fg">{t(greetingKey())}</h1>
          {/* line-clamp-2 (not a free-wrapping <p>) so the longer lines in
              the devotional pool can't wrap to a cramped 3rd line right
              above the hero card — always exactly one tidy shape, with a
              graceful ellipsis on the rare line that still doesn't fit. */}
          {/* text-gold-dark, not text-gold — gold's regular shade is close
              enough in hue+lightness to light mode's warm background that
              it nearly disappeared there; gold-dark is a theme-aware token
              that's darker/more saturated in both modes, so it stays
              legible against light mode's cream without going dim on
              dark mode's navy. */}
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-gold-dark mt-1 leading-snug line-clamp-2">
            {devotionalLine}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowNotifications(true)}
            aria-label={t("notifications")}
            className="relative w-10 h-10 rounded-full flex items-center justify-center bg-elevated ring-1 ring-border text-fg-muted hover:text-fg active:scale-90 transition-all"
          >
            <Bell size={17} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gold ring-2 ring-base" />
          </button>
          <button
            onClick={() => (user ? navigate("/settings") : navigate("/auth"))}
            aria-label={user ? t("settings") : t("logIn")}
            className="w-10 h-10 rounded-full flex items-center justify-center bg-black text-gold font-bold text-sm ring-2 ring-gold/50 active:scale-90 transition-all"
          >
            {user ? initial : <User size={16} />}
          </button>
        </div>
      </div>

      <HeroCarousel slides={heroSlides} />

      <QuickActionGrid actions={quickActions} />

      {continueListening.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <span className="w-1 h-6 rounded-full bg-gold" />
              <h2 className="font-playfair text-xl font-bold tracking-tight text-fg">{t("continueListening")}</h2>
            </div>
            <button
              onClick={() => navigate("/library")}
              className="flex items-center gap-0.5 text-sm font-semibold text-gold hover:text-gold-glow transition-colors shrink-0"
            >
              See All
              <ChevronRight size={15} />
            </button>
          </div>
          <div
            className="flex overflow-x-auto overscroll-x-contain no-scrollbar pb-1 scroll-smooth gap-3"
            style={{ marginInline: "-20px", paddingInline: "20px" }}
          >
            {continueListening.map((track) => (
              <ContinueListeningCard
                key={track.id}
                track={track}
                playing={isPlaying && currentTrack?.id === track.id}
                onPlay={() => playTrack(track, continueListening)}
                // No album to browse into — clicking the card just plays it,
                // same as the play button, instead of opening the artist page.
                onCardClick={track.albumId ? undefined : () => playTrack(track, continueListening)}
                albumHref={
                  track.albumId
                    ? concertAlbumIds.has(track.albumId)
                      ? `/concert/${track.albumId}`
                      : `/album/${track.albumId}`
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {artists.length > 0 && (
        <SectionRow title={t("artists")} onShowAll={() => navigate("/library?filter=artists")} accent="gold" large edgeInset={20} scroll>
          {artists.map((artist) => (
            <Card
              key={artist.id}
              title={artist.name}
              subtitle=""
              showSubtitle={false}
              gradient={artist.gradient}
              to={`/artist/${artist.id}`}
              portrait
              fullWidth
              photoUrl={artist.photoUrl}
              playing={isPlaying && currentTrack?.artistId === artist.id}
              onPlay={() => playArtist(artist.id)}
            />
          ))}
        </SectionRow>
      )}

      {catalogAlbums.length > 0 && (
        <SectionRow title={t("albums")} onShowAll={() => navigate("/library?filter=albums")} accent="red" large edgeInset={20} scroll>
          {catalogAlbums.map((album) => (
            <ArtTile
              key={album.id}
              title={album.title}
              subtitle={album.artistName}
              gradient={album.gradient}
              to={`/album/${album.id}`}
              photoUrl={album.coverUrl}
              entityType="album"
              entityId={album.id}
              artworkFrame={album.artworkFrame}
              playing={isPlaying && currentTrack?.albumId === album.id}
            />
          ))}
        </SectionRow>
      )}

      {newReleases.length > 0 && (
        <SectionRow title={t("newReleases")} onShowAll={() => navigate("/library?filter=albums")} accent="gold" large edgeInset={20} scroll>
          {newReleases.map((album) => (
            <ArtTile
              key={album.id}
              title={album.title}
              subtitle={album.artistName}
              gradient={album.gradient}
              to={`/album/${album.id}`}
              photoUrl={album.coverUrl}
              entityType="album"
              entityId={album.id}
              artworkFrame={album.artworkFrame}
              playing={isPlaying && currentTrack?.albumId === album.id}
            />
          ))}
        </SectionRow>
      )}

      {singles.length > 0 && (
        <SectionRow title={t("singles")} onShowAll={() => navigate("/singles")} accent="cyan" large edgeInset={20} scroll>
          {singles.map((track) => (
            <ArtTile
              key={track.id}
              title={track.title}
              subtitle={track.artistName}
              gradient={track.gradient}
              // A Single has no album/detail page of its own — clicking the
              // tile plays it directly instead of opening the artist profile.
              onCardClick={() => playTrack(track, singles)}
              photoUrl={track.coverUrl}
              entityType="track"
              entityId={track.id}
              artworkFrame={track.artworkFrame}
              playing={isPlaying && currentTrack?.id === track.id}
              showPlayIcon
              onPlay={() => playTrack(track, singles)}
            />
          ))}
        </SectionRow>
      )}

      {sermons.length > 0 && (
        <SectionRow title={t("sermons")} onShowAll={() => navigate("/sermons")} accent="sky" dense edgeInset={20} scroll>
          {sermons.map((sermon) => (
            <ArtTile
              key={sermon.id}
              title={sermon.title}
              subtitle={sermon.speaker}
              gradient={sermon.gradient}
              to={`/sermon/${sermon.id}`}
            />
          ))}
        </SectionRow>
      )}

      {podcasts.length > 0 && (
        <SectionRow title={t("podcasts")} onShowAll={() => navigate("/podcasts")} accent="red" dense edgeInset={20} scroll>
          {podcasts.map((podcast) => (
            <ArtTile
              key={podcast.id}
              title={podcast.title}
              subtitle={podcast.host}
              gradient={podcast.gradient}
              to={`/podcast/${podcast.id}`}
            />
          ))}
        </SectionRow>
      )}

      {/* Always shown, even with zero concerts — pinned to the very bottom
          of Home per the Concert-experience spec, unlike every other
          section above which only renders once it has content. */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <span className="w-1 h-6 rounded-full bg-gradient-to-b from-accent-violet to-indigo-900" />
            <h2 className="font-playfair text-xl font-bold tracking-tight text-fg">{t("concerts")}</h2>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {user?.role === "admin" && (
              <button
                onClick={() => navigate("/admin/youtube-catalog-import?destination=concert")}
                className="flex items-center gap-1 text-sm font-semibold text-fg-muted hover:text-fg transition-colors"
                aria-label="Import a concert album"
              >
                <Plus size={15} />
                Import
              </button>
            )}
            <button
              onClick={() => navigate("/concerts")}
              className="flex items-center gap-0.5 text-sm font-semibold text-gold hover:text-gold-glow transition-colors"
            >
              See All
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
        {concerts.length > 0 ? (
          <div
            className="flex overflow-x-auto overscroll-x-contain no-scrollbar gap-3 pb-1 scroll-smooth items-start"
            style={{ marginInline: "-20px", paddingInline: "20px" }}
          >
            {concerts.map((item) =>
              item.kind === "album" ? (
                <div key={item.id} className="shrink-0 w-40">
                  <ArtTile
                    title={item.title}
                    subtitle={item.artistName}
                    gradient={item.gradient}
                    to={`/concert/${item.id}`}
                    photoUrl={item.coverUrl}
                    entityType="album"
                    entityId={item.id}
                    artworkFrame={item.artworkFrame}
                    playing={isPlaying && currentTrack?.albumId === item.id}
                  />
                </div>
              ) : (
                // A standalone Concert Song has no tracklist/detail page —
                // tapping it plays immediately, same as a Single's tile.
                <div key={item.id} className="shrink-0 w-28">
                  <ConcertSongTile
                    title={item.title}
                    subtitle={item.artistName}
                    gradient={item.gradient}
                    photoUrl={item.coverUrl}
                    entityId={item.id}
                    artworkFrame={item.artworkFrame}
                    playing={isPlaying && currentTrack?.id === item.id}
                    onPlay={() => playTrack(item, concerts.filter(isConcertSongItem))}
                  />
                </div>
              )
            )}
          </div>
        ) : (
          <div className="text-fg-muted text-sm bg-elevated/50 rounded-lg p-4">No concerts available yet.</div>
        )}
      </section>
    </div>
    {showNotifications && <NotificationsPanel onClose={() => setShowNotifications(false)} />}
    </>
  );
}
