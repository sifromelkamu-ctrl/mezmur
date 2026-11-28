import { App as CapacitorApp } from "@capacitor/app";
import { lazy, Suspense, useEffect, useState } from "react";
import { HashRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AccountRequiredGate from "./components/AccountRequiredGate";
import BibleAudioBar from "./components/BibleAudioBar";
import BibleModeNav from "./components/BibleModeNav";
import MobileNav from "./components/MobileNav";
import PlayerBar from "./components/PlayerBar";
import PreviewPaywallModal from "./components/PreviewPaywallModal";
import SplashScreen from "./components/SplashScreen";
import Topbar from "./components/Topbar";
import { AuthProvider } from "./context/AuthContext";
import { BibleAudioProvider } from "./context/BibleAudioContext";
import { CustomArtistsProvider } from "./context/CustomArtistsContext";
import { FavoritesProvider } from "./context/FavoritesContext";
import { LanguageProvider } from "./context/LanguageContext";
import { PlayerProvider } from "./context/PlayerContext";
import { SleepTimerProvider } from "./context/SleepTimerContext";
import { SubscriptionProvider } from "./context/SubscriptionContext";
import { ThemeProvider } from "./context/ThemeContext";
import { useAuth } from "./context/useAuth";
import { useKeyboardOpen } from "./hooks/useKeyboardOpen";
import { isAnonymousAccessExpired } from "./lib/anonymousTrial";
import { routeLoaders } from "./lib/routeLoaders";
// Home is the initial route on every fresh load, so it stays a static
// import — lazy-loading it would only add an extra async hop with no
// benefit. Every other route is code-split into its own chunk so the first
// paint only ships the JS the landing page actually needs.
import Home from "./pages/Home";

// Each loader is shared with prefetchRoute.ts (see routeLoaders.ts) so a
// touch/hover against a nav target requests the exact same dynamic import.
const AlbumDetail = lazy(routeLoaders.albumDetail);
const AdminAnalytics = lazy(routeLoaders.adminAnalytics);
const AdminArtworkStudio = lazy(routeLoaders.adminArtworkStudio);
const AdminAuditLog = lazy(routeLoaders.adminAuditLog);
const AdminDashboard = lazy(routeLoaders.adminDashboard);
const AdminFeaturedBanners = lazy(routeLoaders.adminFeaturedBanners);
const AdminLibraryManagement = lazy(routeLoaders.adminLibraryManagement);
const AdminMediaMigration = lazy(routeLoaders.adminMediaMigration);
const AdminMusicCatalog = lazy(routeLoaders.adminMusicCatalog);
const AdminSystemHealth = lazy(routeLoaders.adminSystemHealth);
const AdminUpload = lazy(routeLoaders.adminUpload);
const AdminUserAccess = lazy(routeLoaders.adminUserAccess);
const AdminContactMessages = lazy(routeLoaders.adminContactMessages);
const AdminSubmissions = lazy(routeLoaders.adminSubmissions);
const AllConcerts = lazy(routeLoaders.allConcerts);
const AllPodcasts = lazy(routeLoaders.allPodcasts);
const AllSermons = lazy(routeLoaders.allSermons);
const AllSingles = lazy(routeLoaders.allSingles);
const AllSongs = lazy(routeLoaders.allSongs);
const ArtistDetail = lazy(routeLoaders.artistDetail);
const ConcertDetail = lazy(routeLoaders.concertDetail);
const ContactUs = lazy(routeLoaders.contactUs);
const Artists = lazy(routeLoaders.artists);
const Auth = lazy(routeLoaders.auth);
const Bible = lazy(routeLoaders.bible);
const CustomArtistDetail = lazy(routeLoaders.customArtistDetail);
const Library = lazy(routeLoaders.library);
const PlaylistDetail = lazy(routeLoaders.playlistDetail);
const PodcastDetail = lazy(routeLoaders.podcastDetail);
const Privacy = lazy(routeLoaders.privacy);
const Recommended = lazy(routeLoaders.recommended);
const Terms = lazy(routeLoaders.terms);
const Search = lazy(routeLoaders.search);
const SermonDetail = lazy(routeLoaders.sermonDetail);
const Settings = lazy(routeLoaders.settings);
const TelegramImport = lazy(routeLoaders.telegramImport);
const UploadSongs = lazy(routeLoaders.uploadSongs);
const YoutubeCatalogImport = lazy(routeLoaders.youtubeCatalogImport);
const YoutubeImport = lazy(routeLoaders.youtubeImport);

// /auth is a full-screen, immersive flow (like Spotify/Apple Music's own
// sign-in) — it deliberately renders without the persistent Topbar/
// PlayerBar/MobileNav chrome that every other route gets. /admin/* gets the
// same bypass for a different reason: it's a desktop-first admin website
// with its own full-viewport shell (AdminLayout — sidebar, topbar, .admin-
// scope design tokens), not another screen of the listener app. Without
// this, the consumer Topbar/PlayerBar/MobileNav below render as fixed
// siblings on top of it regardless — the admin dashboard was visually
// correct underneath the whole time, just with the phone app's own chrome
// painted over it.
function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const isAuthRoute = location.pathname === "/auth";
  const isAdminRoute = location.pathname.startsWith("/admin");
  const isBibleRoute = location.pathname === "/bible";
  const isKeyboardOpen = useKeyboardOpen();
  // 3 days of full access with no account at all (see lib/anonymousTrial.ts
  // — there's no profile row to track this on without one), then an account
  // is required. Exempts /auth itself (there'd be no way to actually sign
  // up otherwise) and a short allowlist of public pages a blocked visitor
  // should still be able to read; /admin/* already handles its own
  // logged-out messaging in AdminLayout, so this never overrides that.
  const isPublicExemptRoute = ["/privacy", "/terms", "/contact"].includes(location.pathname);
  const mustCreateAccount =
    !authLoading && !user && !isAuthRoute && !isAdminRoute && !isPublicExemptRoute && isAnonymousAccessExpired();

  // A share link's landing page (server/src/routes/share.ts) opens
  // mezmur://artist/<id> to jump straight into an already-installed app
  // instead of just showing the web preview — this is the other end of
  // that link, routing it to the matching in-app page. Plain string strip
  // rather than the URL constructor: a non-standard scheme's host/path
  // split isn't worth relying on when the route we want is right there
  // after the "mezmur://" prefix either way.
  useEffect(() => {
    const listener = CapacitorApp.addListener("appUrlOpen", ({ url }) => {
      if (!url.startsWith("mezmur://")) return;
      const path = url.replace("mezmur://", "/");
      navigate(path);
    });
    return () => {
      listener.then((handle) => handle.remove());
    };
  }, [navigate]);

  if (mustCreateAccount) {
    return <AccountRequiredGate />;
  }

  const routes = (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/artists" element={<Artists />} />
        <Route path="/search" element={<Search />} />
        <Route path="/library" element={<Library />} />
        <Route path="/sermons" element={<AllSermons />} />
        <Route path="/podcasts" element={<AllPodcasts />} />
        <Route path="/concerts" element={<AllConcerts />} />
        <Route path="/singles" element={<AllSingles />} />
        <Route path="/songs" element={<AllSongs />} />
        <Route path="/recommended" element={<Recommended />} />
        <Route path="/bible" element={<Bible />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/catalog" element={<AdminMusicCatalog />} />
        <Route path="/admin/audit-log" element={<AdminAuditLog />} />
        <Route path="/admin/artwork-studio" element={<AdminArtworkStudio />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/system-health" element={<AdminSystemHealth />} />
        <Route path="/admin/upload" element={<AdminUpload />} />
        <Route path="/admin/user-access" element={<AdminUserAccess />} />
        <Route path="/admin/contact-messages" element={<AdminContactMessages />} />
        <Route path="/admin/submissions" element={<AdminSubmissions />} />
        <Route path="/admin/library" element={<AdminLibraryManagement />} />
        <Route path="/admin/media-migration" element={<AdminMediaMigration />} />
        <Route path="/admin/featured-banners" element={<AdminFeaturedBanners />} />
        <Route path="/admin/youtube-import" element={<YoutubeImport />} />
        <Route path="/admin/youtube-catalog-import" element={<YoutubeCatalogImport />} />
        <Route path="/admin/telegram-import" element={<TelegramImport />} />
        <Route path="/upload-songs" element={<UploadSongs />} />
        <Route path="/contact" element={<ContactUs />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/playlist/:id" element={<PlaylistDetail />} />
        <Route path="/album/:id" element={<AlbumDetail />} />
        {/* Its own dedicated page (not AlbumDetail) — a Concert is still an
            Album row under the hood (albumType "live"), but the detail page
            now has concert-only UI (the horizontal concert switcher,
            Like/Download/Share) that a regular Album page must never grow. */}
        <Route path="/concert/:id" element={<ConcertDetail />} />
        <Route path="/artist/:id" element={<ArtistDetail />} />
        <Route path="/my-artist/:id" element={<CustomArtistDetail />} />
        <Route path="/sermon/:id" element={<SermonDetail />} />
        <Route path="/podcast/:id" element={<PodcastDetail />} />
      </Routes>
    </Suspense>
  );

  if (isAuthRoute || isAdminRoute) {
    return <div className="h-dvh w-screen bg-base overflow-hidden">{routes}</div>;
  }

  return (
    <div className="h-dvh w-screen flex flex-col bg-base overflow-hidden">
      <main
        className="relative flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-y-contain bg-gradient-to-b from-panel to-base rounded-lg m-0 pb-48"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="aurora-bg" />
        <div className="relative z-10">
          <Topbar />
          {routes}
        </div>
      </main>
      <div
        className={`fixed inset-x-0 bottom-0 z-30 transition-transform duration-150 ${
          isKeyboardOpen ? "translate-y-full pointer-events-none" : ""
        }`}
      >
        {/* `fixed` anchors to the layout viewport, not the visual one — on
            Android Chrome (and older iOS Safari), opening the on-screen
            keyboard shrinks the visual viewport without moving this bar's
            layout-viewport anchor, so it used to end up floating mid-screen
            just above the keyboard instead of off-screen. useKeyboardOpen
            (VisualViewport-based, no reliable CSS-only signal exists for
            this) slides it fully below the fold while the keyboard is up,
            same as most native-feeling apps do — it slides back the instant
            the keyboard closes. */}
        {/* One continuous frosted zone spanning the whole bottom band, edge
            to edge — covers the corner slivers beside the nav pill (its own
            side margins/rounding otherwise leave scrolling content peeking
            through there) and the safe-area gap below it, not just a patch
            directly under the pill. Faded in via a top-to-bottom mask
            instead of a hard blur edge, so it reads as a soft graduated
            vignette — the same look as Apple Music's mini-player backdrop —
            rather than a rectangle dropped on top of the page. */}
        <div
          className="absolute inset-0 backdrop-blur-xl pointer-events-none"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, transparent, black 45%)",
            maskImage: "linear-gradient(to bottom, transparent, black 45%)",
            background:
              "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--color-base) 60%, transparent) 45%)",
          }}
        />
        <div
          className="relative flex flex-col gap-2 px-3"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) - 10px)" }}
        >
          <PlayerBar />
          <BibleAudioBar />
          {isBibleRoute ? <BibleModeNav /> : <MobileNav />}
        </div>
      </div>
      <PreviewPaywallModal />
    </div>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <SubscriptionProvider>
            <CustomArtistsProvider>
              <FavoritesProvider>
                <PlayerProvider>
                  <BibleAudioProvider>
                    <SleepTimerProvider>
                      <HashRouter>
                        <AppShell />
                      </HashRouter>
                    </SleepTimerProvider>
                  </BibleAudioProvider>
                </PlayerProvider>
              </FavoritesProvider>
            </CustomArtistsProvider>
          </SubscriptionProvider>
        </AuthProvider>
      </LanguageProvider>
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
    </ThemeProvider>
  );
}
