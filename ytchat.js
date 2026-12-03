// CohhVOD: YouTube live chat bridge.
// Runs inside the hidden youtube.com/live_chat frame that layout.js adds to the live view, reads new chat
// lines off the page and hands them to the VodChat page, which draws them next to Twitch chat.
(function () {
  if (location.hostname !== 'www.youtube.com' || !location.pathname.startsWith('/live_chat') ||
      window.top === window || window.__cvYT) return;
  const anc = location.ancestorOrigins;
  if (!anc || !anc.length || !/^https:\/\/([a-z0-9-]+\.)*cohhilition\.com$/.test(anc[0])) return;
  window.__cvYT = true;

  const TYPES = 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer, yt-live-chat-membership-item-renderer';
  const seen = new Set(), deleted = new Set();
  let ready = false, settleAt = 0, out = [], gone = [];

  // Pick "Live chat" (every message) over "Top chat", then start from what's new.
  function wantAllMessages() {
    const sub = document.querySelector('#live-chat-view-selector-sub-menu');
    if (!sub) return false;
    const label = (document.querySelector('#view-selector') || sub).textContent.trim();
    if (/^Live chat/.test(label)) return true;
    const item = [...sub.querySelectorAll('a.yt-simple-endpoint')].find((a) => /^Live chat/.test(a.textContent.trim()));
    if (item) item.click();
    return false;
  }

  function parts(node) {
    const res = [];
    if (!node) return res;
    node.childNodes.forEach((c) => {
      if (c.nodeType === 3) res.push({ t: c.textContent });
      else if (c.tagName === 'IMG') res.push({ e: c.src, alt: c.alt || c.getAttribute('shared-tooltip-text') || '' });
      else if (c.nodeType === 1) res.push(...parts(c));
    });
    return res;
  }

  function read(n) {
    const tag = n.tagName.toLowerCase();
    const name = (n.querySelector('#author-name') || {}).textContent || '';
    const it = { id: n.id, name: name.trim(), role: n.getAttribute('author-type') || '', parts: parts(n.querySelector('#message')) };
    if (tag === 'yt-live-chat-paid-message-renderer') {
      it.kind = 'paid';
      it.amount = ((n.querySelector('#purchase-amount') || {}).textContent || '').trim();
    } else if (tag === 'yt-live-chat-membership-item-renderer') {
      it.kind = 'member';
      it.amount = ((n.querySelector('#header-subtext') || {}).textContent || '').trim();
    }
    return it;
  }

  function tick() {
    const list = document.querySelector('#items.yt-live-chat-item-list-renderer') || document.querySelector('#items');
    if (!list) return;
    const nodes = list.querySelectorAll(':scope > ' + TYPES.split(', ').join(', :scope > '));
    if (!ready) {
      if (!wantAllMessages()) return;
      nodes.forEach((n) => seen.add(n.id));   // what was already there: skip it
      if (!settleAt) settleAt = Date.now() + 1500;   // the list may reload just after the switch
      if (Date.now() < settleAt) return;
      ready = true;
      out.push({ status: 'connected' });
      return;
    }
    nodes.forEach((n) => {
      if (!n.id) return;
      if (!seen.has(n.id)) {
        const it = read(n);
        if (!it.name && !it.parts.length && !it.amount) return;   // not filled in yet: next tick
        seen.add(n.id);
        out.push(it);
      } else if (n.hasAttribute('is-deleted') && !deleted.has(n.id)) {
        deleted.add(n.id);
        gone.push(n.id);
      }
    });
    if (seen.size > 5000) { seen.clear(); nodes.forEach((n) => seen.add(n.id)); }
    if (out.length || gone.length) {
      window.parent.postMessage({ cvYT: { items: out, removed: gone } }, anc[0]);
      out = [];
      gone = [];
    }
  }
  setInterval(tick, 300);
})();
