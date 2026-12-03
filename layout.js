// CohhVOD layout engine — injected into every vodchat.cohhilition.com page.
// Theater layout: full-height 16:9 video on the left, chat on the right,
// optional horizontal playlist strip under the chat. Adapts to any window width.
(() => {
  // The app injects this into every page, Twitch login included; only touch VodChat.
  if (window.__cv || !/(^|\.)cohhilition\.com$/.test(location.hostname)) return;

  const cfg = Object.assign({
    enabled: true,
    showPlaylist: true,
    chatFontSize: 18,
    minChatWidth: 420,
    stripHeight: 236,
    accent: '#E4E4E7',
    playerSelector: '',
    chatSelector: '',
    liveChannel: 'cohhcarnage',     // Twitch channel behind the Live tab
    liveName: 'CohhCarnage',
    ytChannel: 'UCp9TXGvv2-7JVVdyKEi0A6A'   // his YouTube channel: the live view plays from there when he's live on it (sharper video)
  }, window.__cvConfig || {});

  const root = document.documentElement;
  const state = { player: null, side: null, pane: null, panes: null, parts: [], sig: '', scrolled: false };

  // ---------- styles ----------
  const style = document.createElement('style');
  style.id = 'cv-layout-css';
  style.textContent = `
html.cv-on, html.cv-on body { overflow: hidden !important; background: #000 !important; }
#cv-cover { display: none; }
html.cv-on #cv-cover { display: block; position: fixed; inset: 0; background: #000; z-index: 2147483000; }

html.cv-on [data-cv="player"] {
  position: fixed !important; left: 0 !important; top: var(--cv-top) !important;
  width: var(--cv-video-w) !important; height: var(--cv-video-h) !important;
  max-width: none !important; max-height: none !important; min-width: 0 !important;
  margin: 0 !important; border: 0 !important; transform: none !important;
  background: #000 !important; z-index: 2147483001 !important;
}
html.cv-on [data-cv="side"] {
  position: fixed !important; right: 0 !important; top: 0 !important; left: auto !important; bottom: auto !important;
  width: var(--cv-side-w) !important; height: calc(100vh - var(--cv-strip-h)) !important;
  max-width: none !important; max-height: none !important; min-width: 0 !important;
  margin: 0 !important; float: none !important; flex: none !important; transform: none !important;
  display: flex !important; flex-direction: column !important; overflow: hidden !important;
  box-sizing: border-box !important; background: #0A0A0A !important; border-left: 1px solid #1C1C1C !important;
  z-index: 2147483001 !important;
}
html.cv-on [data-cv="panes"] {
  flex: 1 1 auto !important; min-height: 0 !important; height: auto !important; max-height: none !important;
  overflow-y: auto !important;
}
html.cv-on [data-cv-chat] { max-height: none !important; }
html.cv-on [data-cv="panes"] > [data-cv-chat] { height: 100% !important; }
html.cv-on [data-cv-chat], html.cv-on [data-cv-chat] * {
  font-size: var(--cv-chat-size) !important; line-height: 1.45 !important;
}

html.cv-on #video_section_buttons { display: flex !important; flex: none !important; border-bottom: 1px solid #1C1C1C !important; }
html.cv-on #video_section_buttons > div, #cv-games, #cv-live-tab {
  flex: 1 1 0 !important; width: auto !important; display: flex !important; align-items: center; justify-content: center; gap: 8px;
  padding: 14px 8px 12px !important; background: transparent !important; filter: none !important;
  border: 0 !important; border-bottom: 2px solid transparent !important;
  color: #A1A1AA !important; font: 600 15px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif !important;
}
html.cv-on #video_section_buttons > div:hover, #cv-games:hover, #cv-live-tab:hover { color: #FAFAFA !important; background: #141414 !important; }
html.cv-on #video_section_buttons > div.active { color: #FAFAFA !important; border-bottom-color: var(--cv-accent) !important; }
html.cv-on #video_section_buttons svg { color: inherit !important; fill: currentColor !important; width: 18px; height: 18px; }
#cv-games { text-decoration: none !important; box-sizing: border-box; }
html:not(.cv-on) #cv-games { display: none !important; }
#cv-live-tab { text-decoration: none !important; box-sizing: border-box; }
html:not(.cv-on) #cv-live-tab, #cv-live-tab[hidden] { display: none !important; }
html.cv-theme .simplebar-scrollbar::before { background-color: #52525B !important; }
html.cv-on #messages_loggedout { background: #141414 !important; border: 1px solid #262626; }

/* ---- Monotone theme for the rest of VodChat (catalog, playlists, Played) ---- */
html.cv-theme { color-scheme: dark; }
html.cv-theme body {
  background: #000 !important; background-image: none !important; max-width: none !important;
  color: #E4E4E7; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif;
}
html.cv-theme a { color: #E4E4E7; }
html.cv-theme a:hover { color: #FFFFFF !important; }
html.cv-theme #masthead, html.cv-theme body#home::before { display: none !important; }
html.cv-theme #header {
  position: sticky !important; top: 0; z-index: 100; height: auto !important; align-items: center; gap: 24px;
  padding: 0 32px !important; margin: 0 0 24px !important; min-height: 60px;
  background: rgba(10,10,10,.92) !important; border-bottom: 1px solid #1C1C1C !important;
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); line-height: normal !important;
}
html.cv-theme #header h2 { position: static !important; font-size: 20px !important; line-height: normal !important; }
html.cv-theme #header h2 a { color: #FAFAFA !important; font-size: 20px; font-weight: 700; letter-spacing: -.01em; }
html.cv-theme #header .login_link {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; margin-left: 8px; border-radius: 8px; line-height: normal;
  background: #9146ff !important; color: #fff !important; font-size: 14px; font-weight: 600; text-decoration: none;
  transition: none !important; box-shadow: none !important;
}
html.cv-theme #header .login_link svg { fill: currentColor !important; color: currentColor !important; }
html.cv-theme #header > div:last-child { margin-left: auto; }
html.cv-theme #sitenav, html.cv-theme #sitenav a { color: #A1A1AA !important; font-size: 14px; }
html.cv-theme #usernav { display: flex; align-items: center; gap: 4px; }
html.cv-theme #usernav a:not(.login_link) {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 8px;
  color: #A1A1AA !important; font-size: 14px; text-decoration: none;
}
html.cv-theme #usernav a:not(.login_link):hover { color: #FAFAFA !important; background: #141414; }
html.cv-theme #usernav svg, html.cv-theme .bi-joystick, html.cv-theme .bi-phone-vibrate { color: currentColor !important; fill: currentColor !important; }
html.cv-theme #main { padding: 0 32px; }
html.cv-theme #home #main h3 { position: static !important; }
html.cv-theme .cell_float { margin: 0 !important; }
html.cv-theme h3 { font-size: 28px; font-weight: 700; letter-spacing: -.01em; color: #FAFAFA; margin-bottom: 8px; }
html.cv-theme h4 { font-size: 20px; font-weight: 700; color: #FAFAFA; margin: 20px 0 6px; }
html.cv-theme #main p { color: #A1A1AA; line-height: 1.5; }
html.cv-theme input[type="text"], html.cv-theme input[type="search"] {
  background: #141414; color: #E4E4E7; border: 1px solid #262626 !important; border-radius: 8px; font: inherit; font-size: 14px; outline: none;
}
html.cv-theme input[type="text"]:focus { border-color: #52525B !important; }
html.cv-theme .btn, html.cv-theme form .btn, html.cv-theme input[type="submit"], html.cv-theme input[type="button"] {
  background: #E4E4E7 !important; color: #000 !important; border: 0 !important; border-radius: 8px !important;
  font: 600 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif !important; filter: none !important;
}
html.cv-theme .btn:hover, html.cv-theme form .btn:hover { background: #FFFFFF !important; }
html.cv-theme #main .cell a img { border-radius: 8px; display: block; }
html.cv-theme #main .cell a { position: relative; display: block; border-radius: 8px; }
html.cv-theme #main .cell a img { transition: box-shadow .15s; }
html.cv-theme #main .cell a:hover img { box-shadow: 0 0 0 2px #000, 0 0 0 4px #A1A1AA; }
html.cv-theme .cell:hover .playlist_title { color: #FAFAFA !important; }
html.cv-theme .playlist_title { border-top-left-radius: 8px; }
html.cv-theme .info_text { color: #E4E4E7 !important; border-bottom-right-radius: 8px; font-size: 13px; }
html.cv-theme #letters_bar { background: #141414 !important; border: 1px solid #262626; border-left: 0; }
html.cv-theme #letters_bar span { color: #52525B !important; }
html.cv-theme #played_top { background: #141414 !important; border: 1px solid #262626; }
html.cv-theme .played_content { border-bottom-color: #1C1C1C !important; }
html.cv-theme #played .card { background: #0F0F0F !important; border: 1px solid #1C1C1C !important; border-radius: 10px !important; }
html.cv-theme #played .card:hover { border-color: #3F3F46 !important; }
html.cv-theme #played .card-title { font-size: 20px; }
html.cv-theme #main a { text-decoration-color: #3F3F46; text-underline-offset: 3px; }
html.cv-theme #main a:hover { text-decoration-color: #A1A1AA; }
html.cv-theme footer { background: #000 !important; border-top: 1px solid #1C1C1C; margin-top: 32px !important; padding: 16px !important; color: #71717A; font-size: 13px; }
html.cv-theme footer a { color: #A1A1AA !important; }
html.cv-theme footer span { border-right-color: #262626 !important; padding: 0 8px; }

#cv-continue { margin: 0 0 28px; }
#cv-continue .cv-chead { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
html.cv-theme #cv-continue h4 { margin: 0 !important; padding: 0; }
#cv-continue .cv-clear { background: none; border: 0; border-radius: 6px; padding: 6px 10px; cursor: pointer;
  color: #A1A1AA; font: 500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif; }
#cv-continue .cv-clear:hover { color: #FAFAFA; background: #141414; }
#cv-continue .cv-hrow { display: flex; gap: 16px; overflow-x: auto; padding: 4px 4px 10px; margin: -4px; }
#cv-continue .cv-hcard { flex: 0 0 280px; position: relative; }
#cv-continue a.cv-hlink { display: flex; flex-direction: column; gap: 6px; color: #E4E4E7; text-decoration: none !important; }
#cv-continue .cv-hthumb { position: relative; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; background: #18181B; transition: box-shadow .15s; }
#cv-continue .cv-hthumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
#cv-continue a.cv-hlink:hover .cv-hthumb, #cv-continue a.cv-hlink:focus-visible .cv-hthumb { box-shadow: 0 0 0 2px #000, 0 0 0 4px #A1A1AA; }
#cv-continue a.cv-hlink:focus-visible { outline: none; }
#cv-continue .cv-hbar, #cv-gmenu .cv-hbar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255,255,255,.22); }
#cv-continue .cv-hbar > i, #cv-gmenu .cv-hbar > i { display: block; height: 100%; background: #FAFAFA; }
#cv-continue .cv-htitle { margin-top: 4px; font-size: 14px; font-weight: 600; line-height: 1.35;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
#cv-continue .cv-hmeta { font-size: 12px; color: #A1A1AA; }
#cv-continue .cv-gprog { display: flex; align-items: center; gap: 8px; margin-top: 2px; font-size: 12px; color: #71717A; }
#cv-continue .cv-gbar { flex: 1 1 auto; height: 3px; border-radius: 2px; background: #27272A; overflow: hidden; }
#cv-continue .cv-gbar > i { display: block; height: 100%; background: #71717A; }
#cv-continue .cv-hide { position: absolute; top: 8px; right: 8px; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;
  border: 0; border-radius: 6px; padding: 0; cursor: pointer; background: rgba(0,0,0,.7); color: #E4E4E7; opacity: 0; transition: opacity .15s; }
#cv-continue .cv-hcard:hover .cv-hide, #cv-continue .cv-hide:focus-visible { opacity: 1; }
#cv-continue .cv-hide:hover { background: #000; color: #FFF; }

#cv-gmenu { position: absolute; left: 10px; right: 10px; z-index: 5; max-height: 70vh; overflow-y: auto; box-sizing: border-box; padding: 6px;
  background: #141414; border: 1px solid #262626; border-radius: 10px; box-shadow: 0 16px 40px rgba(0,0,0,.6);
  font: 14px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif; color: #E4E4E7; }
#cv-gmenu[hidden] { display: none; }
#cv-gmenu .cv-gm-head { padding: 6px 10px 8px; font-size: 12px; font-weight: 600; color: #71717A; }
#cv-gmenu a { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 8px; color: #E4E4E7; text-decoration: none !important; }
#cv-gmenu a:hover, #cv-gmenu a:focus-visible { background: #1F1F1F; outline: none; }
#cv-gmenu a.cv-here { background: #1A1A1A; }
#cv-gmenu .cv-gm-thumb { position: relative; flex: none; width: 88px; aspect-ratio: 16 / 9; border-radius: 5px; overflow: hidden; background: #27272A; }
#cv-gmenu .cv-gm-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
#cv-gmenu .cv-hbar { height: 3px; }
#cv-gmenu .cv-gm-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
#cv-gmenu .cv-gm-name { font-weight: 600; color: #FAFAFA; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cv-gmenu .cv-gm-line { font-size: 12px; color: #A1A1AA; }
#cv-gmenu .cv-gm-now { font-size: 12px; font-weight: 400; color: #71717A; }
#cv-gmenu .cv-gm-empty { margin: 0; padding: 2px 10px 10px; font-size: 13px; line-height: 1.45; color: #A1A1AA; }
#cv-gmenu a.cv-gm-all { margin-top: 6px; border-top: 1px solid #262626; border-radius: 0 0 8px 8px; padding-top: 12px; color: #A1A1AA; font-weight: 600; }
#cv-gmenu a.cv-gm-all svg { width: 16px; height: 16px; fill: currentColor; }
#cv-games .cv-chev { width: 12px !important; height: 12px !important; margin-left: -2px; transition: transform .15s; }
#cv-games[aria-expanded="true"] .cv-chev { transform: rotate(180deg); }

.cv-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #EB0400; animation: cv-pulse 2s infinite; }
@keyframes cv-pulse { 0% { box-shadow: 0 0 0 0 rgba(235,4,0,.55); } 70%, 100% { box-shadow: 0 0 0 6px rgba(235,4,0,0); } }
@media (prefers-reduced-motion: reduce) { .cv-dot { animation: none; } }

/* Live view: the Twitch stream on the left, live chat drawn like VodChat's on the right */
html.cv-live-open, html.cv-live-open body { overflow: hidden !important; }
#cv-live { position: fixed; inset: 0; z-index: 2147483100; background: #000; color: #E4E4E7;
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif; }
#cv-live[hidden] { display: none; }
#cv-live .cv-lv-video { position: absolute; left: 0; top: var(--cv-top); width: var(--cv-video-w); height: var(--cv-video-h); background: #000; }
#cv-live iframe { display: block; width: 100%; height: 100%; border: 0; }
#cv-live .cv-lv-side { position: absolute; right: 0; top: 0; bottom: 0; width: var(--cv-side-w); box-sizing: border-box;
  display: flex; flex-direction: column; background: #0A0A0A; border-left: 1px solid #1C1C1C; }
#cv-live .cv-lv-head { flex: none; display: flex; align-items: center; gap: 8px; padding-right: 10px; border-bottom: 1px solid #1C1C1C; }
#cv-live .cv-lv-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
#cv-live .cv-lv-title { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 14px 16px 12px;
  border-bottom: 2px solid var(--cv-accent); margin-bottom: -1px; font: 600 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif; color: #FAFAFA;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cv-live .cv-lv-back { flex: none; display: flex; align-items: center; gap: 6px; background: none; border: 0; border-radius: 6px; padding: 7px 10px;
  cursor: pointer; color: #A1A1AA; font: 500 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif; }
#cv-live .cv-lv-back:hover, #cv-live .cv-lv-back:focus-visible { color: #FAFAFA; background: #141414; outline: none; }
#cv-live .cv-lv-back svg { width: 16px; height: 16px; }
#cv-live .cv-lv-msgs { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 6px 0 10px; user-select: text; }
#cv-live .cv-lv-msgs .message { padding: .25rem 1rem; overflow-wrap: anywhere; font-size: var(--cv-chat-size); line-height: 1.45; }
#cv-live .cv-lv-msgs .message * { font-size: inherit; }
#cv-live .cv-lv-msgs .message img { height: calc(var(--cv-chat-size) * 1.55); vertical-align: middle; }
#cv-live .cv-lv-msgs .cv-lv-note { color: #71717A; font-size: 14px; }
#cv-live .cv-lv-msgs .cv-me { font-style: italic; }
#cv-live .cv-lv-more { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); border: 1px solid #2E2E33; border-radius: 999px;
  padding: 8px 14px; background: #18181B; color: #FAFAFA; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.5);
  font: 600 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif; }
#cv-live .cv-lv-more:hover { background: #232327; }
#cv-live .cv-lv-more[hidden] { display: none; }
#cv-live .cv-lv-bar { flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; padding: 9px 16px; border-bottom: 1px solid #1C1C1C; font-size: 13px; color: #A1A1AA; }
#cv-live .cv-seg { display: inline-flex; padding: 2px; border-radius: 8px; background: #141414; border: 1px solid #232327; }
#cv-live .cv-seg button { border: 0; background: none; color: #A1A1AA; font: inherit; padding: 4px 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
#cv-live .cv-seg button:hover { color: #FAFAFA; }
#cv-live .cv-seg button[aria-pressed="true"] { background: #27272A; color: #FAFAFA; }
#cv-live .cv-seg button:focus-visible, #cv-live .cv-lv-ytc input:focus-visible { outline: 2px solid #A1A1AA; outline-offset: 1px; }
#cv-live .cv-lv-ytc { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; }
#cv-live .cv-lv-ytc[hidden] { display: none; }
#cv-live .cv-lv-ytc input { margin: 0; accent-color: #FF0033; width: 14px; height: 14px; }
#cv-live .cv-lv-status { flex: none; padding: 7px 16px; font-size: 12px; color: #71717A; border-bottom: 1px solid #1C1C1C; }
#cv-live .cv-lv-status:empty { display: none; }
#cv-live .cv-src { display: none; width: 1.05em; height: 1.05em; margin-right: .4em; vertical-align: -.15em; }
#cv-live .cv-src svg { width: 100%; height: 100%; display: block; }
#cv-live .cv-seg .cv-src { display: inline-block; margin: 0; }
#cv-live.cv-merged .cv-lv-msgs .cv-src { display: inline-block; }
#cv-live .cv-lv-msgs .message .cv-src svg { height: 100%; }
#cv-live .cv-yt-amt { display: inline-block; margin-right: .45em; padding: 0 .4em; border-radius: 4px; background: #FF0033; color: #fff; font-weight: 600; font-size: .85em; }
#cv-live .cv-yt-member .cv-yt-amt { background: #2BA640; }
/* YouTube's own chat page, read by ytchat.js: kept in view (so it isn't throttled) but invisible and click-through */
#cv-live .cv-lv-ytchat { position: absolute; left: 0; top: 0; width: 100%; height: 100%; opacity: 0; pointer-events: none; }

/* Home page: a banner while the channel is live */
#cv-livenow { margin: 0 0 28px; }
#cv-livenow a { display: flex; align-items: center; gap: 20px; max-width: 720px; padding: 12px; border-radius: 12px; box-sizing: border-box;
  background: #0F0F0F; border: 1px solid #1C1C1C; color: #E4E4E7; text-decoration: none !important; }
#cv-livenow a:hover, #cv-livenow a:focus-visible { border-color: #3F3F46; outline: none; }
#cv-livenow .cv-ln-thumb { position: relative; flex: none; width: 240px; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; background: #18181B; }
#cv-livenow .cv-ln-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
#cv-livenow .cv-ln-badge { position: absolute; top: 8px; left: 8px; padding: 2px 6px; border-radius: 4px; background: #EB0400; color: #FFF;
  font: 700 11px -apple-system, BlinkMacSystemFont, "Inter", sans-serif; letter-spacing: .06em; }
#cv-livenow .cv-ln-name { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 700; color: #FAFAFA; }
#cv-livenow .cv-ln-line { margin-top: 4px; font-size: 14px; color: #A1A1AA; }

#cv-strip { display: none; }
html.cv-on.cv-strip #cv-strip {
  display: flex; flex-direction: column; gap: 12px;
  position: fixed; right: 0; bottom: 0; width: var(--cv-side-w); height: var(--cv-strip-h);
  box-sizing: border-box; padding: 16px 20px 18px;
  background: #000; border-left: 1px solid #1C1C1C; border-top: 1px solid #1C1C1C;
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif;
  color: #E4E4E7; z-index: 2147483001;
}
#cv-strip .cv-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
#cv-strip .cv-titles { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
#cv-strip .cv-kicker { font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #A1A1AA;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cv-strip .cv-now { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cv-strip .cv-left { font-weight: 400; color: #A1A1AA; }
#cv-strip .cv-arrows { display: flex; gap: 8px; flex: none; }
#cv-strip button { width: 36px; height: 36px; border-radius: 50%; border: 1px solid #2E2E33; background: #18181B;
  color: #E4E4E7; cursor: pointer; padding: 0; display: flex; align-items: center; justify-content: center; }
#cv-strip button:hover { background: #232327; }
#cv-strip .cv-row { display: flex; gap: 14px; overflow-x: auto; scroll-behavior: smooth; scrollbar-width: none; flex: 1; min-height: 0; }
#cv-strip .cv-row::-webkit-scrollbar { display: none; }
#cv-strip a.cv-card { flex: 0 0 calc((100% - 42px) / 4); min-width: 150px; display: flex; flex-direction: column; gap: 6px;
  color: inherit; text-decoration: none; }
#cv-strip .cv-thumb { position: relative; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; background: #27272A;
  border: 2px solid transparent; box-sizing: border-box; }
#cv-strip .cv-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
#cv-strip a.cv-card:hover .cv-thumb { border-color: #52525B; }
#cv-strip a.cv-card.cv-current .cv-thumb { border-color: var(--cv-accent); }
#cv-strip .cv-label { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cv-strip .cv-note { font-size: 12px; color: #A1A1AA; min-height: 1em; }
#cv-strip a.cv-current .cv-note { color: #FAFAFA; }
`;
  (document.head || root).appendChild(style);
  root.classList.add('cv-theme');

  const cover = document.createElement('div');
  cover.id = 'cv-cover';
  document.body.appendChild(cover);

  const strip = document.createElement('section');
  strip.id = 'cv-strip';
  strip.setAttribute('aria-label', 'Playlist');
  strip.innerHTML = `
    <div class="cv-head">
      <div class="cv-titles"><span class="cv-kicker"></span><span class="cv-now"></span></div>
      <div class="cv-arrows">
        <button type="button" class="cv-back" aria-label="Scroll playlist back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <button type="button" class="cv-fwd" aria-label="Scroll playlist forward">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
        </button>
      </div>
    </div>
    <div class="cv-row"></div>`;
  document.body.appendChild(strip);
  const row = strip.querySelector('.cv-row');
  strip.querySelector('.cv-back').addEventListener('click', () => { row.scrollLeft -= row.clientWidth * 0.75; });
  strip.querySelector('.cv-fwd').addEventListener('click', () => { row.scrollLeft += row.clientWidth * 0.75; });

  // ---------- sizing ----------
  function measure() {
    const W = window.innerWidth, H = window.innerHeight;
    let videoW = Math.min(W - cfg.minChatWidth, Math.round(H * 16 / 9));
    videoW = Math.max(videoW, Math.round(W * 0.4));
    const videoH = Math.min(H, Math.round(videoW * 9 / 16));
    const s = root.style;
    s.setProperty('--cv-video-w', videoW + 'px');
    s.setProperty('--cv-video-h', videoH + 'px');
    s.setProperty('--cv-top', Math.round((H - videoH) / 2) + 'px');
    s.setProperty('--cv-side-w', (W - videoW) + 'px');
    s.setProperty('--cv-chat-size', cfg.chatFontSize + 'px');
    s.setProperty('--cv-accent', cfg.accent);
    const stripOn = cfg.showPlaylist && state.parts.length > 0;
    s.setProperty('--cv-strip-h', stripOn ? cfg.stripHeight + 'px' : '0px');
  }

  // ---------- detection ----------
  function q(sel) { try { return sel ? document.querySelector(sel) : null; } catch (e) { return null; } }

  function findPlayer() {
    return q(cfg.playerSelector) ||
      document.querySelector('iframe[src*="youtube.com/embed"], iframe[src*="youtube-nocookie.com/embed"], iframe[src*="youtube"]');
  }

  function findSide(player) {
    const custom = q(cfg.chatSelector);
    if (custom) return { side: custom, pane: custom, panes: null };

    // VodChat: tabs are <div target="…"> in #video_section_buttons, panes live in #video_section
    const sec = document.getElementById('video_section');
    if (sec && sec.parentElement && sec.parentElement !== document.body) {
      return { side: sec.parentElement, pane: document.getElementById('video_section_section_chat') || sec, panes: sec };
    }

    const tabs = [...document.querySelectorAll('a, button, [role="tab"]')]
      .filter((e) => e.textContent.trim().toLowerCase() === 'chat');
    for (const t of tabs) {
      const ref = (t.getAttribute('aria-controls') || t.getAttribute('data-bs-target') ||
                   t.getAttribute('data-target') || t.getAttribute('href') || '').trim();
      const id = ref.replace(/^#/, '');
      if (!id || /[\/:?]/.test(id)) continue;
      const pane = document.getElementById(id);
      if (!pane) continue;
      let side = pane.parentElement;
      while (side && !side.contains(t)) side = side.parentElement;
      // Common ancestor too big (holds the video too)? fall back to the tab panes' container.
      if (!side || side === document.body || side === root || (player && side.contains(player))) {
        side = pane.parentElement;
      }
      if (!side || side === document.body || side === root) continue;
      return { side, pane, panes: pane.parentElement !== side ? pane.parentElement : null };
    }
    return null;
  }

  function mark(key, oldEl, newEl, value) {
    if (oldEl && oldEl !== newEl) oldEl.removeAttribute('data-cv');
    if (newEl) newEl.setAttribute('data-cv', value);
    state[key] = newEl || null;
  }

  // ---------- playlist ----------
  function currentId() {
    const m = location.pathname.match(/\/video\/([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function collectParts() {
    const seen = new Map();
    for (const a of document.querySelectorAll('a[href*="/video/"]')) {
      if (strip.contains(a)) continue;
      const m = (a.getAttribute('href') || '').match(/\/video\/([A-Za-z0-9_-]{11})/);
      if (!m || seen.has(m[1])) continue;
      const img = a.querySelector('img');
      if (!img) continue; // skips plain nav links like "Here"
      const title = (img.getAttribute('title') || img.getAttribute('alt') || a.textContent || '').trim();
      seen.set(m[1], { id: m[1], href: a.href, title });
    }
    return [...seen.values()];
  }

  function shortLabel(title) {
    const m = title.match(/Part\s*(\d+)/i);
    return m ? 'Part ' + m[1] : title;
  }

  function renderStrip() {
    const parts = state.parts;
    const cur = currentId();
    const idx = parts.findIndex((p) => p.id === cur);
    const pageTitle = document.title.split(' | VodChat')[0];
    const bits = pageTitle.split('|').map((s) => s.trim()).filter(Boolean);
    const partBit = bits.find((b) => /^Part\s*\d+/i.test(b));
    strip.querySelector('.cv-kicker').textContent = 'Playlist · ' + bits.filter((b) => b !== partBit).join(' · ');
    strip.querySelector('.cv-now').textContent = partBit ? 'You’re on ' + partBit : pageTitle;
    if (partBit) showCount(partBit);

    row.textContent = '';
    parts.forEach((p, i) => {
      const a = document.createElement('a');
      a.className = 'cv-card' + (i === idx ? ' cv-current' : '');
      a.href = p.href;
      a.title = p.title;
      if (i === idx) a.setAttribute('aria-current', 'page');
      const thumb = document.createElement('div');
      thumb.className = 'cv-thumb';
      const img = document.createElement('img');
      img.src = 'https://i.ytimg.com/vi/' + p.id + '/mqdefault.jpg';
      img.alt = '';
      img.loading = 'lazy';
      thumb.appendChild(img);
      const label = document.createElement('span');
      label.className = 'cv-label';
      label.textContent = shortLabel(p.title);
      const note = document.createElement('span');
      note.className = 'cv-note';
      note.textContent = idx < 0 ? '' : i === idx ? 'Now playing' : i === idx + 1 ? 'Up next' : i === idx - 1 ? 'Previous' : '';
      a.append(thumb, label, note);
      row.appendChild(a);
    });
  }

  // "of 127 · 31 more": the strip only sees nearby parts, so the count comes from the playlist page's full list.
  function showCount(partBit) {
    const pl = playlistId(), cur = currentId();
    if (!pl || !cur) return;
    const put = (c) => {
      const i = c ? c.parts.findIndex((p) => p[0] === cur) : -1;
      if (i < 0 || currentId() !== cur) return;
      const total = c.parts.length, pos = i + 1, left = total - pos;
      const now = strip.querySelector('.cv-now');
      const n = (partBit.match(/\d+/) || [])[0];
      now.textContent = 'You’re on ' + partBit + (String(pos) === n ? ' of ' + total : ' · ' + pos + ' of ' + total);
      now.appendChild(el('span', 'cv-left', left ? ' · ' + left + ' more' : ' · newest part'));
    };
    const c = plCache(pl);
    if (c && c.parts.some((p) => p[0] === cur)) put(c);
    else loadParts(pl, cur).then(put);
  }

  // Runs after layout so the strip is visible and has a width; shows the previous part, then the current one.
  function scrollToCurrent() {
    if (state.scrolled || !row.clientWidth) return;
    const idx = state.parts.findIndex((p) => p.id === currentId());
    if (idx < 0) return;
    const prev = row.children[Math.max(0, idx - 1)];
    row.style.scrollBehavior = 'auto';
    row.scrollLeft = prev.offsetLeft - row.offsetLeft;
    row.style.scrollBehavior = '';
    state.scrolled = true;
  }

  // ---------- watch history, resume, captions ----------
  // Kept in VodChat's localStorage, which the app's persistent WebKit data store keeps across launches.
  const HKEY = 'cv-history', HMAX = 40, PLAYING = 1, ENDED = 0;
  const watch = { id: null, started: false, ccGuardUntil: 0 };

  function loadHistory() {
    try { const h = JSON.parse(localStorage.getItem(HKEY) || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; }
  }
  function saveHistory(h) { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, HMAX))); } catch (e) {} }
  function remember(id, patch) {
    const h = loadHistory();
    const i = h.findIndex((e) => e.id === id);
    h.unshift(Object.assign(i >= 0 ? h.splice(i, 1)[0] : { id }, patch, { at: Date.now() }));
    saveHistory(h);
  }
  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
  }
  function pageTitle() { return document.title.split(' | VodChat')[0].trim(); }

  // VodChat declares `let player` at the top level of its own script: a global binding, not window.player.
  function ytPlayer() {
    try { return typeof player !== 'undefined' && player && player.getPlayerState ? player : null; } catch (e) { return null; }
  }

  // YouTube remembers a CC preference inside the embed; switch captions off each time a video starts.
  // Turning them back on with the CC button still works for the rest of that video.
  function captionsOff(p) {
    try { p.setOption('captions', 'track', {}); } catch (e) {}
    try { p.unloadModule('captions'); } catch (e) {}
    try { p.unloadModule('cc'); } catch (e) {}
  }

  function watchTick() {
    const id = currentId(), p = ytPlayer();
    if (!id) return;
    if (watch.id !== id) {                         // new page or a pushState video switch
      watch.id = id; watch.started = false;
      closeMenu(false);
      remember(id, { title: pageTitle() });
    }
    if (!p) return;
    if (!p.__cvHooked) {                           // react to Play immediately rather than on the next tick
      p.__cvHooked = true;
      try { p.addEventListener('onStateChange', (e) => { if (e.data === PLAYING) watchTick(); }); } catch (e) {}
      // onApiChange fires when the captions module loads; undo it if that happens just after a video starts
      try { p.addEventListener('onApiChange', () => { if (Date.now() < watch.ccGuardUntil) captionsOff(p); }); } catch (e) {}
    }
    let st, t, d;
    try { st = p.getPlayerState(); t = p.getCurrentTime(); d = p.getDuration(); } catch (e) { return; }
    if (st === ENDED && d) {
      remember(id, { title: pageTitle(), t: Math.floor(d), d: Math.floor(d) });
      rememberGame(id, Math.floor(d), Math.floor(d));
      return;
    }
    if (st !== PLAYING) return;
    if (!watch.started) {
      watch.started = true;
      watch.ccGuardUntil = Date.now() + 8000;
      captionsOff(p);
      setTimeout(() => captionsOff(p), 1500);      // the captions module can load just after playback starts
      const prev = loadHistory().find((e) => e.id === id) || games().find((g) => g.id === id);
      if (prev && prev.t > 30 && (!d || prev.t < d - 60) && t < 10) { p.seekTo(prev.t, true); return; }
    }
    remember(id, { title: pageTitle(), t: Math.floor(t), d: Math.floor(d || 0) });
    rememberGame(id, Math.floor(t), Math.floor(d || 0));
  }

  // ---------- per-game progress ----------
  // One record per playlist (game): the part you're on and where you stopped. Kept apart from cv-history,
  // so watching one game never pushes another out. Each playlist's part order is cached under cv-pl-<id>.
  const GKEY = 'cv-games', GMAX = 30, PLKEY = 'cv-pl-', PL_TTL = 6 * 3600 * 1000, PL_RETRY = 60 * 1000;
  const plTried = {};

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function thumbImg(id) {
    const img = el('img');
    img.src = 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';
    img.alt = '';
    img.loading = 'lazy';
    return img;
  }
  function progressBar(cls, pct) {
    const bar = el('div', cls), fill = el('i');
    fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    bar.appendChild(fill);
    return bar;
  }
  function titleGame(title) { return (title || '').split('|').map((s) => s.trim()).filter(Boolean)[0] || ''; }
  function partOf(title) { const m = (title || '').match(/Part\s*(\d+)/i); return m ? 'Part ' + m[1] : ''; }
  function playlistId() {
    const a = document.querySelector('a[href*="/playlist/"]');
    const m = a && (a.getAttribute('href') || '').match(/\/playlist\/([A-Za-z0-9_-]+)/);
    return m ? m[1] : null;
  }

  function loadGames() {
    try { const g = JSON.parse(localStorage.getItem(GKEY) || 'null'); return Array.isArray(g) ? g : null; } catch (e) { return null; }
  }
  function saveGames(g) {
    for (const old of g.slice(GMAX)) if (old.pl) try { localStorage.removeItem(PLKEY + old.pl); } catch (e) {}
    try { localStorage.setItem(GKEY, JSON.stringify(g.slice(0, GMAX))); } catch (e) {}
  }
  function games() { return loadGames() || migrateGames(); }

  // First run after the update: one record per game from the old per-video history. Those records have
  // no playlist id yet; the next time you play that game, it is filled in.
  function migrateGames() {
    const seen = new Set(), g = [];
    for (const e of loadHistory()) {
      if (!e.title || !(e.t > 30)) continue;
      const tname = titleGame(e.title);
      if (!tname || seen.has(tname)) continue;
      seen.add(tname);
      g.push({ pl: null, name: tname, tname, id: e.id, part: partOf(e.title), t: e.t, d: e.d || 0, at: e.at || 0 });
    }
    saveGames(g);
    return g;
  }

  function findGame(g, pl, tname) {
    let i = pl ? g.findIndex((x) => x.pl === pl) : -1;
    if (i < 0) i = g.findIndex((x) => x.tname === tname && (!x.pl || !pl));
    return i;
  }

  // Called while a video plays: this part becomes the game's place.
  function rememberGame(id, t, d) {
    const title = pageTitle(), tname = titleGame(title), pl = playlistId();
    if (!tname) return;
    const g = games();
    const i = findGame(g, pl, tname);
    const rec = i >= 0 ? g.splice(i, 1)[0] : { name: tname };
    Object.assign(rec, { pl: pl || rec.pl || null, tname, id, part: partOf(title), t, d, at: Date.now(), hidden: false });
    g.unshift(rec);
    saveGames(g);
    if (rec.pl) loadParts(rec.pl, id);
  }

  function hideGame(rec) {
    const g = games();
    const i = findGame(g, rec.pl, rec.tname);
    if (i >= 0) { g[i].hidden = true; saveGames(g); }
  }

  function clearAll() {
    saveHistory([]);
    saveGames([]);
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PLKEY)) localStorage.removeItem(k);
      }
    } catch (e) {}
  }

  function plCache(pl) {
    try { const c = JSON.parse(localStorage.getItem(PLKEY + pl) || 'null'); return c && Array.isArray(c.parts) ? c : null; } catch (e) { return null; }
  }

  // Reads the playlist page for the full part order (a video page only links the parts around it).
  // Refetches when the cache is old or doesn't list the part being watched, at most once a minute.
  function loadParts(pl, id) {
    const c = plCache(pl);
    const fresh = c && Date.now() - c.at < PL_TTL && (!id || c.parts.some((p) => p[0] === id));
    if (fresh || Date.now() - (plTried[pl] || 0) < PL_RETRY) return Promise.resolve(c);
    plTried[pl] = Date.now();
    return fetch('/playlist/' + pl, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const seen = new Map();
        for (const a of doc.querySelectorAll('a[href*="/video/"]')) {
          const m = (a.getAttribute('href') || '').match(/\/video\/([A-Za-z0-9_-]{11})/);
          const img = a.querySelector('img');
          if (!m || !img || seen.has(m[1])) continue;
          seen.set(m[1], partOf(img.getAttribute('title') || img.getAttribute('alt') || ''));
        }
        if (!seen.size) return c;
        const name = doc.title.split(' | VodChat')[0].replace(/^CohhCarnage Plays\s+/i, '').trim();
        const next = { name, parts: [...seen], at: Date.now() };
        try { localStorage.setItem(PLKEY + pl, JSON.stringify(next)); } catch (e) {}
        return next;
      })
      .catch(() => c);
  }

  // What a game's card and menu row show: which video to open, and a line about it.
  function gameView(rec) {
    const c = rec.pl ? plCache(rec.pl) : null;
    const parts = c ? c.parts : [];
    const idx = parts.findIndex((p) => p[0] === rec.id);
    const finished = rec.d > 0 && (rec.t >= rec.d * 0.97 || rec.d - rec.t < 60);
    const v = { name: (c && c.name) || rec.name, id: rec.id, pct: 0, total: idx >= 0 ? parts.length : 0, pos: idx + 1, caughtUp: false };
    if (finished) {
      const nx = idx >= 0 ? parts[idx + 1] : null;
      if (nx) { v.id = nx[0]; v.line = 'Up next: ' + (nx[1] || 'next part'); }
      else if (idx >= 0) { v.caughtUp = true; v.line = 'Caught up' + (rec.part ? ' · watched ' + rec.part : ''); }
      else v.line = 'Watched' + (rec.part ? ' ' + rec.part : '');
      v.done = idx + 1;
    } else {
      v.pct = rec.d ? Math.round(rec.t / rec.d * 100) : 0;
      v.line = (rec.part ? rec.part + ' · ' : '') + (rec.d ? fmt(rec.d - rec.t) + ' left' : 'Resume at ' + fmt(rec.t));
      v.done = idx + (rec.d ? rec.t / rec.d : 0);
    }
    v.href = v.caughtUp && rec.pl ? '/playlist/' + rec.pl : '/video/' + v.id;
    return v;
  }

  // ---------- "Continue watching": one card per game, at the top of the catalog (VodChat's home page) ----------
  function renderContinue() {
    const main = document.getElementById('main');
    if (document.body.id !== 'home' || !main || document.getElementById('cv-continue')) return;
    const list = games().filter((g) => !g.hidden).slice(0, 12);
    if (!list.length) return;

    const sec = el('section');
    sec.id = 'cv-continue';
    sec.setAttribute('aria-label', 'Continue watching');
    const head = el('div', 'cv-chead');
    const clear = el('button', 'cv-clear', 'Clear history');
    clear.type = 'button';
    clear.addEventListener('click', () => { clearAll(); sec.remove(); });
    head.append(el('h4', null, 'Continue watching'), clear);

    const row = el('div', 'cv-hrow');
    for (const rec of list) row.appendChild(gameCard(rec, sec, row));
    sec.append(head, row);
    main.insertBefore(sec, main.querySelector('.row'));
    refreshParts(list, sec);
  }

  function gameCard(rec, sec, row) {
    const v = gameView(rec);
    const card = el('div', 'cv-hcard');
    const a = el('a', 'cv-hlink');
    a.href = v.href;
    a.title = v.name;
    const thumb = el('div', 'cv-hthumb');
    thumb.appendChild(thumbImg(v.id));
    if (v.pct > 0) thumb.appendChild(progressBar('cv-hbar', v.pct));
    a.append(thumb, el('span', 'cv-htitle', v.name), el('span', 'cv-hmeta', v.line));
    if (v.total) {
      const prog = el('div', 'cv-gprog');
      prog.append(progressBar('cv-gbar', v.done / v.total * 100), el('span', null, v.pos + ' of ' + v.total));
      a.appendChild(prog);
    }
    const x = el('button', 'cv-hide');
    x.type = 'button';
    x.setAttribute('aria-label', 'Remove ' + v.name + ' from Continue watching');
    x.title = 'Remove from Continue watching';
    x.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    x.addEventListener('click', () => {
      hideGame(rec);
      card.remove();
      if (!row.children.length) sec.remove();
    });
    card.append(a, x);
    return card;
  }

  // Fills in part order for games that lack it, and rechecks caught-up games for new episodes;
  // redraws the row once if anything changed.
  function refreshParts(list, sec) {
    const jobs = list.filter((g) => g.pl).map((g) => {
      const before = plCache(g.pl);
      return loadParts(g.pl, g.id).then((after) => !!after && (!before || after.parts.length !== before.parts.length));
    });
    Promise.all(jobs).then((changed) => {
      if (!changed.some(Boolean) || !document.contains(sec)) return;
      sec.remove();
      renderContinue();
    });
  }

  // ---------- Games tab: jump between your games from the player ----------
  const GRID_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zm8 0A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm-8 8A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm8 0A1.5 1.5 0 0 1 10.5 9h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 13.5v-3z"/></svg>';
  const menu = el('div');
  menu.id = 'cv-gmenu';
  menu.hidden = true;
  menu.setAttribute('aria-label', 'Your games');

  function menuOpen() { return !menu.hidden && document.contains(menu); }

  function openMenu() {
    const btn = document.getElementById('cv-games'), side = state.side, bar = document.getElementById('video_section_buttons');
    if (!btn || !side || !bar) { location.href = '/'; return; }
    const pl = playlistId(), tname = titleGame(pageTitle());
    menu.textContent = '';
    menu.appendChild(el('div', 'cv-gm-head', 'Your games'));
    const list = games().filter((g) => !g.hidden).slice(0, 8);
    const hereAt = findGame(list, pl, tname);
    list.forEach((rec, idx) => {
      const v = gameView(rec);
      const here = idx === hereAt;
      const a = el('a', here ? 'cv-here' : '');
      a.href = v.href;
      a.title = v.name;
      if (here) {
        a.setAttribute('aria-current', 'page');
        a.addEventListener('click', (e) => { e.preventDefault(); closeMenu(true); });
      }
      const thumb = el('div', 'cv-gm-thumb');
      thumb.appendChild(thumbImg(v.id));
      if (v.pct > 0) thumb.appendChild(progressBar('cv-hbar', v.pct));
      const text = el('div', 'cv-gm-text');
      const name = el('span', 'cv-gm-name', v.name);
      if (here) name.append(' ', el('span', 'cv-gm-now', '· watching'));
      text.append(name, el('span', 'cv-gm-line', v.line));
      a.append(thumb, text);
      menu.appendChild(a);
    });
    if (!list.length) menu.appendChild(el('p', 'cv-gm-empty', 'Games you watch show up here, so you can switch between them and pick up where you left off.'));
    const all = el('a', 'cv-gm-all');
    all.href = '/';
    all.innerHTML = GRID_SVG + ' Browse all games';
    menu.appendChild(all);

    side.appendChild(menu);
    menu.style.top = (bar.getBoundingClientRect().bottom - side.getBoundingClientRect().top + 6) + 'px';
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('a:not(.cv-here)') || all;
    first.focus({ preventScroll: true });
  }

  function closeMenu(refocus) {
    if (menu.hidden) return;
    menu.hidden = true;
    const btn = document.getElementById('cv-games');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus({ preventScroll: true });
    }
  }

  document.addEventListener('mousedown', (e) => {
    if (!menuOpen()) return;
    const btn = document.getElementById('cv-games');
    if (!menu.contains(e.target) && !(btn && btn.contains(e.target))) closeMenu(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen()) { e.preventDefault(); closeMenu(true); }
  }, true);

  // ---------- Live: watch the Twitch stream, with live chat drawn the way VodChat draws its replay ----------
  const LKEY = 'cv-live-status', DOT = '<span class="cv-dot" aria-hidden="true"></span>';
  const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  const NAME_COLORS = ['#FF0000', '#0000FF', '#008000', '#B22222', '#FF7F50', '#9ACD32', '#FF4500', '#2E8B57',
    '#DAA520', '#D2691E', '#5F9EA0', '#1E90FF', '#FF69B4', '#8A2BE2', '#00FF7F'];   // Twitch's colors for names with none set
  const TWITCH_ICON = '<span class="cv-src" role="img" aria-label="Twitch" title="Twitch"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#9146FF" d="M4.3 2 3 5.4v14.1h4.6V22h2.6l2.5-2.5h3.8L21.6 14V2H4.3zm15.5 11.1-2.9 2.9h-4.6l-2.5 2.5V16H6V3.8h13.8v9.3zM17 6.8h-1.8v5.3H17V6.8zm-5 0h-1.8v5.3H12V6.8z"/></svg></span>';
  const YT_ICON = '<span class="cv-src" role="img" aria-label="YouTube" title="YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#FF0033"/><path d="M9.8 8.6v6.8l5.9-3.4z" fill="#fff"/></svg></span>';
  const ROLE_COLORS = { owner: '#FFD600', moderator: '#5E84F1', member: '#2BA640' };   // YouTube's own colors for these names
  const TWITCH_LAG = 3;   // seconds: roughly how far Twitch's low-latency stream runs behind real time
  const live = { on: false, open: false, pushed: false, ws: null, retry: 0, timer: null, lostNote: false,
    tw: [], other: [], flushI: 0,                      // chat waiting to be shown: Twitch lines, and everything else
    src: null, vtok: 0, yt: null, ytId: null, ytAt: 0, ytPoll: 0, syncI: 0, lat: null,
    ytFrame: null, ytState: '', ytT: 0 };
  let lv = null;
  const PKEY = 'cv-live-prefs', prefs = { source: 'youtube', ytChat: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) {}
  const savePrefs = () => { try { localStorage.setItem(PKEY, JSON.stringify(prefs)); } catch (e) {} };
  try {   // last known status, so the tab doesn't blink in on every page load
    const s = JSON.parse(localStorage.getItem(LKEY) || 'null');
    if (s && s.ch === cfg.liveChannel && Date.now() - s.at < 3 * 60 * 1000) live.on = !!s.on;
  } catch (e) {}

  const liveName = () => cfg.liveChannel === 'cohhcarnage' ? cfg.liveName : cfg.liveChannel;
  const preview = (size) => 'https://static-cdn.jtvnw.net/previews-ttv/live_user_' + encodeURIComponent(cfg.liveChannel) + '-' + size + '.jpg';

  // Twitch's channel preview image exists only while the channel is live; offline it redirects to a placeholder.
  async function checkLive() {
    const ch = cfg.liveChannel;
    if (!ch) return;
    try {
      const res = await fetch(preview('80x45') + '?t=' + Date.now(), { redirect: 'manual', cache: 'no-store', credentials: 'omit' });
      const on = res.type !== 'opaqueredirect' && res.ok;
      try { localStorage.setItem(LKEY, JSON.stringify({ ch, on, at: Date.now() })); } catch (e) {}
      if (on !== live.on) {
        live.on = on;
        if (!on && live.open) note('The stream has ended.');
        addLiveTab();
        renderLiveNow();
      }
    } catch (e) {}   // network trouble: keep what we had
  }

  function liveClick(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // modifier-click: open the channel on twitch.tv instead
    e.preventDefault();
    openLive(false);
  }

  // Tab beside Games, shown only while the channel is live. No `target` attribute, so VodChat's tab handler ignores it.
  function addLiveTab() {
    const bar = document.getElementById('video_section_buttons');
    if (!bar) return;
    let a = bar.querySelector('#cv-live-tab');
    if (!a) {
      a = document.createElement('a');
      a.id = 'cv-live-tab';
      a.href = 'https://www.twitch.tv/' + encodeURIComponent(cfg.liveChannel);
      a.title = 'Watch ' + liveName() + ' live, with chat';
      a.innerHTML = DOT + ' Live';
      a.addEventListener('click', liveClick);
      bar.appendChild(a);
    }
    a.hidden = !live.on;
  }

  function renderLiveNow() {
    const main = document.getElementById('main'), cur = document.getElementById('cv-livenow');
    if (document.body.id !== 'home' || !main || !live.on) { if (cur) cur.remove(); return; }
    if (cur) return;
    const sec = el('section');
    sec.id = 'cv-livenow';
    sec.setAttribute('aria-label', 'Live now');
    const a = el('a');
    a.href = 'https://www.twitch.tv/' + encodeURIComponent(cfg.liveChannel);
    const th = el('div', 'cv-ln-thumb'), img = el('img');
    img.alt = '';
    img.src = preview('440x248') + '?t=' + Math.floor(Date.now() / 60000);
    th.append(img, el('span', 'cv-ln-badge', 'LIVE'));
    const name = el('div', 'cv-ln-name');
    name.innerHTML = DOT;
    name.append(liveName() + ' is live');
    const text = el('div');
    text.append(name, el('div', 'cv-ln-line', 'Watch the stream here, with live chat'));
    a.append(th, text);
    a.addEventListener('click', liveClick);
    sec.appendChild(a);
    main.insertBefore(sec, document.getElementById('cv-continue') || main.querySelector('.row'));
  }

  function buildLive() {
    lv = el('div');
    lv.id = 'cv-live';
    lv.hidden = true;
    lv.setAttribute('role', 'dialog');
    lv.setAttribute('aria-label', liveName() + ' live');
    lv.innerHTML = '<div class="cv-lv-video"></div><div class="cv-lv-side"><div class="cv-lv-head">' +
      '<div class="cv-lv-title">' + DOT + '<span class="cv-lv-name"></span></div><button type="button" class="cv-lv-back">' + BACK_SVG + '<span></span></button></div>' +
      '<div class="cv-lv-bar"><span id="cv-lv-srcl">Video</span><div class="cv-seg" role="group" aria-labelledby="cv-lv-srcl">' +
      '<button type="button" data-src="youtube">' + YT_ICON + 'YouTube</button><button type="button" data-src="twitch">' + TWITCH_ICON + 'Twitch</button></div>' +
      '<label class="cv-lv-ytc"><input type="checkbox"> Add YouTube chat</label></div>' +
      '<div class="cv-lv-status" aria-live="polite"></div>' +
      '<div class="cv-lv-msgs" role="log" aria-label="Live chat"></div>' +
      '<button type="button" class="cv-lv-more" hidden>More messages below</button></div>';
    lv.querySelector('.cv-lv-name').textContent = liveName() + ' · Live chat';
    const box = lv.querySelector('.cv-lv-msgs'), more = lv.querySelector('.cv-lv-more');
    lv.querySelector('.cv-lv-back').addEventListener('click', () => closeLive(false));
    lv.querySelectorAll('.cv-seg button').forEach((b) => b.addEventListener('click', () => {
      prefs.source = b.dataset.src;
      savePrefs();
      if (prefs.source === 'twitch' ? live.src !== 'twitch' : live.src === 'twitch') startVideo();
    }));
    lv.querySelector('.cv-lv-ytc input').addEventListener('change', (e) => {
      prefs.ytChat = e.target.checked;
      savePrefs();
      if (live.src === 'youtube') { if (prefs.ytChat) startYTChat(); else stopYTChat(); }
      renderBar();
    });
    box.addEventListener('scroll', () => { if (atBottom(box)) more.hidden = true; });
    more.addEventListener('click', () => { box.scrollTop = box.scrollHeight; more.hidden = true; });
    document.body.appendChild(lv);
  }

  function openLive(fromHistory) {
    if (live.open) return;
    if (!lv) buildLive();
    closeMenu(false);
    const p = ytPlayer();
    try { if (p) p.pauseVideo(); } catch (e) {}
    lv.querySelector('.cv-lv-msgs').replaceChildren();
    lv.querySelector('.cv-lv-more').hidden = true;
    lv.querySelector('.cv-lv-back span').textContent = currentId() ? 'Back to video' : 'Back to VodChat';
    lv.hidden = false;
    live.open = true;
    root.classList.add('cv-live-open');
    measure();
    if (!fromHistory && location.hash !== '#live') {   // so Back (or a swipe) leaves the live view
      history.pushState(history.state, '', location.pathname + location.search + '#live');
      live.pushed = true;
    }
    live.flushI = setInterval(flush, 150);
    startVideo();
    connectChat();
    lv.querySelector('.cv-lv-back').focus();
  }

  function closeLive(fromHistory) {
    if (!live.open) return;
    live.open = false;
    lv.hidden = true;
    root.classList.remove('cv-live-open');
    stopVideo();   // removing the player stops the stream
    disconnectChat();
    clearInterval(live.flushI);
    live.tw.length = 0;
    live.other.length = 0;
    if (!fromHistory && location.hash === '#live') {
      if (live.pushed) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
    }
    live.pushed = false;
    const tab = document.getElementById('cv-live-tab');
    if (tab && !tab.hidden && root.classList.contains('cv-on')) tab.focus();
  }

  window.addEventListener('popstate', () => { if (location.hash === '#live') openLive(true); else closeLive(true); });

  // ----- Video: YouTube when he's live there (higher bitrate), otherwise Twitch -----
  function startVideo() {
    stopVideo();
    if (prefs.source === 'youtube' && cfg.ytChannel) startYouTube();
    else startTwitch('');
  }

  function stopVideo() {
    live.vtok++;
    clearInterval(live.ytPoll);
    clearInterval(live.syncI);
    if (live.yt) try { live.yt.destroy(); } catch (e) {}
    live.yt = null;
    live.ytId = null;
    live.lat = null;
    live.src = null;
    stopYTChat();
    if (lv) lv.querySelector('.cv-lv-video').replaceChildren();
  }

  function startTwitch(status) {
    stopVideo();
    live.src = 'twitch';
    const f = document.createElement('iframe');
    f.src = 'https://player.twitch.tv/?channel=' + encodeURIComponent(cfg.liveChannel) +
      '&parent=' + encodeURIComponent(location.hostname) + '&autoplay=true&muted=false';
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.title = liveName() + ' live stream on Twitch';
    lv.querySelector('.cv-lv-video').replaceChildren(f);
    setStatus(status);
    renderBar();
  }

  function loadYTApi() {
    if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve();
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const sc = document.createElement('script');
      sc.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(sc);
    }
    return new Promise((ok, fail) => {
      const t0 = Date.now(), iv = setInterval(() => {
        if (window.YT && typeof window.YT.Player === 'function') { clearInterval(iv); ok(); }
        else if (Date.now() - t0 > 10000) { clearInterval(iv); fail(); }
      }, 100);
    });
  }

  // The embed's "live_stream" video follows whatever the channel has live; it errors when nothing is.
  async function startYouTube() {
    live.src = 'pending';
    const tok = live.vtok, holder = el('div');
    lv.querySelector('.cv-lv-video').replaceChildren(holder);
    setStatus('Looking for the stream on YouTube…');
    renderBar();
    try { await loadYTApi(); } catch (e) {
      if (tok === live.vtok) startTwitch('Couldn’t reach YouTube, so this is the Twitch stream.');
      return;
    }
    if (tok !== live.vtok || !live.open) return;
    let done = false;
    const fail = () => {
      if (done || tok !== live.vtok) return;
      done = true;
      startTwitch('Not live on YouTube right now, so this is the Twitch stream.');
    };
    const check = () => {
      if (done || tok !== live.vtok || !live.yt) return;
      let d = null, st = -1;
      try { d = live.yt.getVideoData(); st = live.yt.getPlayerState(); } catch (e) {}
      if (d && d.video_id && d.video_id !== 'live_stream' && (d.isLive || st === 1)) { done = true; clearInterval(live.ytPoll); ytLive(d.video_id); }
    };
    live.yt = new YT.Player(holder, {
      width: '100%', height: '100%', videoId: 'live_stream',
      playerVars: { channel: cfg.ytChannel, autoplay: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: (e) => { try { e.target.playVideo(); } catch (x) {} check(); },
        onStateChange: (e) => {
          check();
          if (e.data === 0 && tok === live.vtok && live.src === 'youtube') {   // the YouTube broadcast ended
            if (live.on) startTwitch('The YouTube stream ended, so this is the Twitch stream.');
            else note('The stream has ended.');
          }
        },
        onError: fail
      }
    });
    try { live.yt.getIframe().title = liveName() + ' live stream on YouTube'; } catch (e) {}
    const t0 = Date.now();
    live.ytPoll = setInterval(() => { check(); if (!done && Date.now() - t0 > 12000) { clearInterval(live.ytPoll); fail(); } }, 500);
  }

  function ytLive(id) {
    live.src = 'youtube';
    live.ytId = id;
    live.ytAt = Date.now();
    captionsOff(live.yt);
    setStatus('');
    if (prefs.ytChat) startYTChat();
    renderBar();
    // How far behind real time the YouTube picture is: the frame on screen carries its wall-clock time.
    live.syncI = setInterval(() => {
      let t = 0;
      try { t = live.yt.getMediaReferenceTime(); } catch (e) {}
      const lag = t > 0 ? Date.now() / 1000 - t : NaN;
      if (lag >= 0 && lag <= 120) live.lat = live.lat == null ? lag : live.lat + 0.3 * (lag - live.lat);
      renderBar();
    }, 1000);
  }

  // Seconds to hold each Twitch line so it shows with the YouTube frame it was typed against.
  function twitchDelay() {
    if (live.src === 'pending') return Infinity;   // don't know yet which stream will play
    if (live.src !== 'youtube') return 0;
    if (live.lat != null) return Math.max(0, live.lat - TWITCH_LAG);
    return Date.now() - live.ytAt < 5000 ? Infinity : 0;   // first measurement is on its way
  }

  function setStatus(text) { if (lv) lv.querySelector('.cv-lv-status').textContent = text || ''; }

  function renderBar() {
    if (!lv) return;
    const shown = live.src === 'pending' ? 'youtube' : live.src;
    lv.querySelectorAll('.cv-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.src === shown)));
    const ytc = lv.querySelector('.cv-lv-ytc');
    ytc.hidden = shown !== 'youtube';
    ytc.querySelector('input').checked = prefs.ytChat;
    lv.classList.toggle('cv-merged', live.src === 'youtube' && prefs.ytChat);
    if (live.src === 'youtube' && live.lat != null) {
      const d = Math.round(twitchDelay());
      setStatus(d >= 1 ? 'Twitch chat is held ' + d + 's to line up with the YouTube video.' : '');
    }
  }

  // ----- YouTube chat: its own chat page in a hidden frame; ytchat.js (added by the app) reads it and posts lines here -----
  function startYTChat() {
    stopYTChat();
    if (!live.ytId) return;
    const f = el('iframe', 'cv-lv-ytchat');
    f.src = 'https://www.youtube.com/live_chat?v=' + encodeURIComponent(live.ytId) + '&embed_domain=' + encodeURIComponent(location.hostname);
    f.tabIndex = -1;
    f.title = 'YouTube chat (read in the background)';
    f.setAttribute('aria-hidden', 'true');
    live.ytFrame = f;
    live.ytState = 'connecting';
    lv.querySelector('.cv-lv-side').appendChild(f);
    live.ytT = setTimeout(() => {
      if (live.ytFrame === f && live.ytState === 'connecting') note('YouTube chat didn’t connect. Twitch chat still works.');
    }, 20000);
  }

  function stopYTChat() {
    clearTimeout(live.ytT);
    if (live.ytFrame) live.ytFrame.remove();
    live.ytFrame = null;
    live.ytState = '';
  }

  window.addEventListener('message', (e) => {
    const f = live.ytFrame;
    if (!f || e.source !== f.contentWindow || e.origin !== 'https://www.youtube.com') return;
    const d = e.data && e.data.cvYT;
    if (!d || typeof d !== 'object') return;
    (Array.isArray(d.items) ? d.items : []).forEach((it) => {
      if (!it || typeof it !== 'object') return;
      if (it.status === 'connected') {
        if (live.ytState !== 'connected') note('Connected to ' + liveName() + '’s YouTube chat');
        live.ytState = 'connected';
      } else if (it.id) queue(ytLine(it));
    });
    (Array.isArray(d.removed) ? d.removed : []).forEach((id) => removeLines((n) => n.dataset.id === 'yt:' + id));
  });

  const okImg = (u) => typeof u === 'string' && /^https:\/\/([a-z0-9-]+\.)*(gstatic\.com|ggpht\.com|googleusercontent\.com|ytimg\.com)\//.test(u);

  function stamp(d) {
    return el('span', 'timestamp', [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':') + ' ');
  }

  // A YouTube line in the same markup as a Twitch one, with the YouTube mark in front.
  function ytLine(it) {
    const line = el('div', 'message cv-yt' + (it.kind === 'paid' || it.kind === 'member' ? ' cv-yt-' + it.kind : ''));
    line.dataset.id = 'yt:' + it.id;
    line.appendChild(stamp(new Date()));
    line.insertAdjacentHTML('beforeend', YT_ICON);
    const who = String(it.name || '').replace(/^@/, '');
    const name = el('span', null, who);
    name.style.color = ROLE_COLORS[it.role] || nameColor('yt:' + who);
    const body = el('span');
    if (it.amount) body.appendChild(el('span', 'cv-yt-amt', String(it.amount)));
    (Array.isArray(it.parts) ? it.parts : []).forEach((p) => {
      if (!p) return;
      if (typeof p.t === 'string') body.append(p.t);
      else if (okImg(p.e)) {
        const img = el('img');
        img.src = p.e;
        img.alt = img.title = String(p.alt || '');
        body.appendChild(img);
      } else if (p.alt) body.append(String(p.alt));
    });
    line.append(name, el('span', null, ': '), body);
    return line;
  }

  // Twitch chat, read-only and anonymous (no login): the same IRC data VodChat stores for its replay.
  function connectChat() {
    disconnectChat();
    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    live.ws = ws;
    ws.onopen = () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
      ws.send('JOIN #' + cfg.liveChannel.toLowerCase());
    };
    ws.onmessage = (e) => String(e.data).split('\r\n').forEach((line) => { if (line) ircLine(ws, line); });
    ws.onclose = () => {
      if (live.ws !== ws) return;
      live.ws = null;
      if (!live.open) return;
      if (!live.lostNote) { live.lostNote = true; note('Chat disconnected. Reconnecting…'); }
      live.timer = setTimeout(connectChat, Math.min(30000, 1000 * Math.pow(2, live.retry++)));
    };
  }

  function disconnectChat() {
    clearTimeout(live.timer);
    const ws = live.ws;
    live.ws = null;
    if (ws) try { ws.close(); } catch (e) {}
  }

  const unescapeTag = (v) => v.replace(/\\(.)/g, (_, c) => ({ s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' })[c] || c);

  function parseIrc(line) {
    const m = { tags: {}, prefix: '', command: '', params: [] };
    if (line[0] === '@') {
      const sp = line.indexOf(' ');
      line.slice(1, sp).split(';').forEach((kv) => {
        const eq = kv.indexOf('=');
        if (eq > 0) m.tags[kv.slice(0, eq)] = unescapeTag(kv.slice(eq + 1));
      });
      line = line.slice(sp + 1);
    }
    if (line[0] === ':') {
      const sp = line.indexOf(' ');
      m.prefix = line.slice(1, sp);
      line = line.slice(sp + 1);
    }
    const t = line.indexOf(' :');
    const trailing = t >= 0 ? line.slice(t + 2) : null;
    m.params = (t >= 0 ? line.slice(0, t) : line).split(' ').filter(Boolean);
    m.command = m.params.shift() || '';
    if (trailing !== null) m.params.push(trailing);
    return m;
  }

  function ircLine(ws, raw) {
    const m = parseIrc(raw);
    switch (m.command) {
      case 'PING': ws.send('PONG :' + (m.params[0] || 'tmi.twitch.tv')); break;
      case 'RECONNECT': try { ws.close(); } catch (e) {} break;
      case 'ROOMSTATE':
        if (live.retry || live.lostNote || !lv.querySelector('.cv-lv-note')) note('Connected to ' + liveName() + '’s chat');
        live.retry = 0; live.lostNote = false;
        break;
      case 'PRIVMSG': queue(chatLine(m, m.params[1] || ''), true); break;
      case 'USERNOTICE': if (m.params[1]) queue(chatLine(m, m.params[1]), true); break;   // the message someone added to a sub/resub
      case 'CLEARMSG': removeLines((n) => n.dataset.id === m.tags['target-msg-id']); break;
      case 'CLEARCHAT':
        if (m.tags['target-user-id']) removeLines((n) => n.dataset.uid === m.tags['target-user-id']);
        else { removeLines(() => true); note('Chat was cleared by a moderator.'); }
        break;
    }
  }

  function nameColor(login) {
    let h = 0;
    for (const c of login) h = (h * 31 + c.charCodeAt(0)) | 0;
    return NAME_COLORS[Math.abs(h) % NAME_COLORS.length];
  }

  // Same markup as VodChat's replay: div.message > timestamp, colored name, ": ", text with Twitch emote images.
  function chatLine(m, text) {
    const tg = m.tags, line = el('div', 'message');
    if (tg.id) line.dataset.id = tg.id;
    if (tg['user-id']) line.dataset.uid = tg['user-id'];
    line.appendChild(stamp(new Date(+tg['tmi-sent-ts'] || Date.now())));
    line.insertAdjacentHTML('beforeend', TWITCH_ICON);   // shown only while YouTube chat is mixed in
    const login = tg.login || m.prefix.split('!')[0] || '';   // USERNOTICE comes from tmi.twitch.tv, with the sender in `login`
    const name = el('span', null, tg['display-name'] || login);
    name.style.color = tg.color || nameColor(login);
    const act = text.match(/^\u0001ACTION (.*)\u0001$/);   // "/me" messages
    if (act) text = act[1];
    const body = el('span', act ? 'cv-me' : null);
    if (act) body.style.color = name.style.color;
    // Emote positions count Unicode characters, not UTF-16 units, so split with Array.from.
    const chars = Array.from(text), marks = [];
    (tg.emotes || '').split('/').forEach((part) => {
      const [id, ranges] = part.split(':');
      if (id && ranges) ranges.split(',').forEach((r) => { const [a, b] = r.split('-').map(Number); if (b >= a) marks.push([a, b, id]); });
    });
    marks.sort((x, y) => x[0] - y[0]);
    let pos = 0;
    for (const [a, b, id] of marks) {
      if (a < pos) continue;
      if (a > pos) body.append(chars.slice(pos, a).join(''));
      const word = chars.slice(a, b + 1).join(''), img = el('img');
      img.src = 'https://static-cdn.jtvnw.net/emoticons/v2/' + encodeURIComponent(id) + '/default/dark/2.0';
      img.alt = word;
      img.title = word;
      body.appendChild(img);
      pos = b + 1;
    }
    if (pos < chars.length) body.append(chars.slice(pos).join(''));
    line.append(name, el('span', null, act ? ' ' : ': '), body);
    return line;
  }

  function note(text) { if (lv) queue(el('div', 'message cv-lv-note', text)); }

  const atBottom = (box) => box.scrollHeight - box.scrollTop - box.clientHeight < 60;

  // Busy chat arrives many lines a second: add them in batches. Twitch lines can be held back (twitchDelay)
  // so they match a YouTube picture that runs further behind; YouTube lines and notes already match it.
  function queue(line, twitch) {
    const q = twitch ? live.tw : live.other;
    q.push({ line, at: Date.now() });
    const cap = twitch ? 3000 : 400;
    if (q.length > cap) q.splice(0, q.length - cap);
  }

  function flush() {
    if (!lv || !live.open) return;
    const now = Date.now(), hold = twitchDelay() * 1000, out = [];
    let i = 0, j = 0;
    const tw = live.tw, ot = live.other;
    while (true) {   // merge the two queues in the order the lines are due
      const a = i < tw.length && tw[i].at + hold <= now ? tw[i].at + hold : Infinity;
      const b = j < ot.length ? ot[j].at : Infinity;
      if (a === Infinity && b === Infinity) break;
      if (a <= b) out.push(tw[i++].line); else out.push(ot[j++].line);
    }
    tw.splice(0, i);
    ot.splice(0, j);
    if (!out.length) return;
    const box = lv.querySelector('.cv-lv-msgs'), stick = atBottom(box);
    box.append(...out);
    const max = stick ? 300 : 1000;   // keep more while you're scrolled up reading
    while (box.childElementCount > max) box.firstElementChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
    else lv.querySelector('.cv-lv-more').hidden = false;
  }

  function removeLines(test) {
    if (!lv) return;
    live.tw = live.tw.filter((x) => !test(x.line));
    live.other = live.other.filter((x) => !test(x.line));
    lv.querySelectorAll('.cv-lv-msgs .message:not(.cv-lv-note)').forEach((n) => { if (test(n)) n.remove(); });
  }

  // ---------- main loop ----------
  function apply() {
    const ok = cfg.enabled && !!state.player && !!state.side;
    root.classList.toggle('cv-on', ok);
    root.classList.toggle('cv-strip', ok && cfg.showPlaylist && state.parts.length > 0);
    measure();
    scrollToCurrent();
  }

  // Extra tab beside Chat / Info / Game: opens the "Your games" menu (the catalog is its last item).
  // A plain link with no `target` attribute, so VodChat's own tab-switching click handler ignores it.
  function addGamesButton() {
    const bar = document.getElementById('video_section_buttons');
    if (!bar || bar.querySelector('#cv-games')) return;
    const a = document.createElement('a');
    a.id = 'cv-games';
    a.href = '/';
    a.title = 'Switch games';
    a.setAttribute('aria-haspopup', 'true');
    a.setAttribute('aria-expanded', 'false');
    a.setAttribute('aria-controls', 'cv-gmenu');
    a.innerHTML = GRID_SVG + ' Games <svg class="cv-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (menuOpen()) closeMenu(false); else openMenu();
    });
    bar.appendChild(a);
  }

  function scan() {
    if (!state.player || !document.contains(state.player)) mark('player', state.player, findPlayer(), 'player');
    if (!state.side || !document.contains(state.side) || !document.contains(state.pane)) {
      const found = findSide(state.player);
      mark('side', state.side, found && found.side, 'side');
      mark('panes', state.panes, found && found.panes, 'panes');
      const pane = found ? found.pane : null;
      if (state.pane && state.pane !== pane) state.pane.removeAttribute('data-cv-chat');
      if (pane) pane.setAttribute('data-cv-chat', '');
      state.pane = pane;
    }
    addGamesButton();
    addLiveTab();
    renderLiveNow();
    renderContinue();
    const parts = collectParts();
    const sig = parts.map((p) => p.id).join(',') + '|' + currentId();
    if (sig !== state.sig) {
      state.scrolled = false; // VodChat swaps videos in place (pushState); re-center on the new one
      state.parts = parts;
      state.sig = sig;
      renderStrip();
    }
    apply();
  }

  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; scan(); }, 300);
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', measure);
  scan();
  if (currentId()) { watchTick(); setInterval(watchTick, 1000); }
  checkLive();
  setInterval(() => { if (!document.hidden) checkLive(); }, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLive(); });
  if (location.hash === '#live') openLive(true);

  // ---------- API for the native app ----------
  window.__cv = {
    configure(c) {
      const ch = cfg.liveChannel;
      Object.assign(cfg, c || {});
      if (cfg.liveChannel !== ch) { live.on = false; checkLive(); }
      scan();
    },
    go(delta) {
      const idx = state.parts.findIndex((p) => p.id === currentId());
      const target = idx >= 0 ? state.parts[idx + delta] : null;
      if (target) { location.href = target.href; return true; }
      return false;
    },
    status() {
      const desc = (el) => el ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
        (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') : null;
      return {
        layoutActive: root.classList.contains('cv-on'),
        player: desc(state.player),
        chatColumn: desc(state.side),
        chatPane: desc(state.pane),
        playlistParts: state.parts.length,
        window: window.innerWidth + '×' + window.innerHeight
      };
    }
  };
})();
