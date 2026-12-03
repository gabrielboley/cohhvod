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
    chatSelector: ''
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
html.cv-on #video_section_buttons > div, #cv-games {
  flex: 1 1 0 !important; width: auto !important; display: flex !important; align-items: center; justify-content: center; gap: 8px;
  padding: 14px 8px 12px !important; background: transparent !important; filter: none !important;
  border: 0 !important; border-bottom: 2px solid transparent !important;
  color: #A1A1AA !important; font: 600 15px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif !important;
}
html.cv-on #video_section_buttons > div:hover, #cv-games:hover { color: #FAFAFA !important; background: #141414 !important; }
html.cv-on #video_section_buttons > div.active { color: #FAFAFA !important; border-bottom-color: var(--cv-accent) !important; }
html.cv-on #video_section_buttons svg { color: inherit !important; fill: currentColor !important; width: 18px; height: 18px; }
#cv-games { text-decoration: none !important; box-sizing: border-box; }
html:not(.cv-on) #cv-games { display: none !important; }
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

  // ---------- API for the native app ----------
  window.__cv = {
    configure(c) { Object.assign(cfg, c || {}); scan(); },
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
