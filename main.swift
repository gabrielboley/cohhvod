// CohhVOD — a tiny native macOS window for vodchat.cohhilition.com
// Build with ./build.sh (needs only the Xcode Command Line Tools).

import Cocoa
import Security
import WebKit

let appName = "CohhVOD"
let homeURL = URL(string: "https://vodchat.cohhilition.com/")!
let safariUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"
// Twitch OAuth bounces /login/ → id.twitch.tv → www.twitch.tv/login → back, so all of twitch.tv must stay in-app
let loginDomains = ["twitch.tv"]

let supportDir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent(appName, isDirectory: true)
let cssURL = supportDir.appendingPathComponent("custom.css")

// MARK: - Helpers

func hostMatches(_ url: URL?, _ domains: [String]) -> Bool {
    guard let host = url?.host?.lowercased() else { return false }
    return domains.contains { host == $0 || host.hasSuffix("." + $0) }
}

/// A Twitch sign-in page, as opposed to the rest of twitch.tv (channel pages opened from the live player).
func isTwitchLogin(_ url: URL?) -> Bool {
    guard let url = url, hostMatches(url, loginDomains) else { return false }
    if hostMatches(url, ["id.twitch.tv", "passport.twitch.tv"]) { return true }
    let path = url.path.lowercased()
    return ["/login", "/signup", "/passport", "/oauth2"].contains { path.hasPrefix($0) }
}

/// Accepts a raw 11-char ID, any youtube.com / youtu.be link, or a vodchat link.
func videoID(from input: String) -> String? {
    let idPattern = "^[A-Za-z0-9_-]{11}$"
    let s = input.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.range(of: idPattern, options: .regularExpression) != nil { return s }

    guard let comps = URLComponents(string: s.lowercased().hasPrefix("http") ? s : "https://" + s),
          let host = comps.host?.lowercased() else { return nil }

    var candidate: String?
    if host.hasSuffix("youtu.be") {
        candidate = comps.path.split(separator: "/").first.map(String.init)
    } else if let v = comps.queryItems?.first(where: { $0.name == "v" })?.value {
        candidate = v
    } else {
        let parts = comps.path.split(separator: "/").map(String.init)
        if let i = parts.firstIndex(where: { ["video", "live", "embed", "shorts"].contains($0) }), i + 1 < parts.count {
            candidate = parts[i + 1]
        }
    }
    guard let id = candidate, id.range(of: idPattern, options: .regularExpression) != nil else { return nil }
    return id
}

/// Theater layout engine (layout.js, copied into Resources by build.sh).
let layoutJS: String = Bundle.main.url(forResource: "layout", withExtension: "js")
    .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""

/// YouTube live chat bridge (ytchat.js): runs in the hidden youtube.com/live_chat frame of the live view.
let ytChatJS: String = Bundle.main.url(forResource: "ytchat", withExtension: "js")
    .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""

func loadCustomCSS() -> String {
    (try? String(contentsOf: cssURL, encoding: .utf8)) ?? ""
}

func cssInjectionJS(_ css: String) -> String {
    var literal = "\"\""
    if let data = try? JSONSerialization.data(withJSONObject: [css]),
       let arr = String(data: data, encoding: .utf8) {
        literal = String(arr.dropFirst().dropLast())   // strip [ ]
    }
    return """
    (function(){var id='cohhvod-custom-css';var s=document.getElementById(id);
    if(!s){s=document.createElement('style');s.id=id;(document.head||document.documentElement).appendChild(s);}
    s.textContent=\(literal);})();
    """
}

// MARK: - Twitch password
// Twitch's login cookies last 7 days and are only renewed by visiting twitch.tv, which the app never does
// between logins, so about once a week VodChat sends you to the Twitch login form. Like a browser, the app
// offers to remember the username and password (in your login Keychain) and fills the form in next time.

let loginWorld = WKContentWorld.world(name: "cohhvod-login")   // page scripts can't see this world's message handler

enum TwitchKeychain {
    static let service = "local.cohhvod.twitch-login"

    static func load() -> (user: String, pass: String)? {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: service,
                                    kSecReturnAttributes as String: true,
                                    kSecReturnData as String: true,
                                    kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess,
              let item = out as? [String: Any],
              let user = item[kSecAttrAccount as String] as? String,
              let data = item[kSecValueData as String] as? Data,
              let pass = String(data: data, encoding: .utf8) else { return nil }
        return (user, pass)
    }

    @discardableResult
    static func save(user: String, pass: String) -> Bool {
        delete()
        let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                   kSecAttrService as String: service,
                                   kSecAttrAccount as String: user,
                                   kSecAttrLabel as String: "CohhVOD: Twitch login",
                                   kSecValueData as String: Data(pass.utf8)]
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    static func delete() {
        SecItemDelete([kSecClass as String: kSecClassGenericPassword,
                       kSecAttrService as String: service] as CFDictionary)
    }
}

// Runs in its own content world on twitch.tv pages: fills the login form and reports what you submit.
// Twitch asks for the username and the password on separate steps, so each field is handled on its own.
let twitchLoginJS = """
(function () {
  if (!/(^|\\.)twitch\\.tv$/.test(location.hostname) || window.__cvLogin) return;
  window.__cvLogin = true;
  const post = (m) => window.webkit.messageHandlers.cvLogin.postMessage(m);
  const userField = () => document.querySelector('#login-username, input[autocomplete~="username"], input[name="username"]');
  const passField = () => document.querySelector('input[type="password"]');
  // Setting .value from this world skips React's value tracker, so the input event counts as a change.
  function setValue(input, v) {
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function focusSubmit(input) {
    const scope = input.form || input.closest('form') || document;
    const btn = scope.querySelector('button[type="submit"]');
    if (btn) btn.focus();   // Return continues / logs in
  }
  let seenUser = null, seenPass = null;
  function fill() {
    const u = userField(), p = passField();
    if (u && u !== seenUser) {
      seenUser = u;
      if (!u.value) post({ type: 'get' }).then((c) => {
        if (!c || u.value) return;
        setValue(u, c.user);
        if (!passField()) focusSubmit(u);
      }).catch(() => {});
    }
    if (p && p !== seenPass) {
      seenPass = p;
      if (!p.value) setTimeout(() => {   // let the username fill land first when both are on the page
        post({ type: 'get', user: u ? u.value : '' }).then((c) => {
          if (!c || !c.pass || p.value) return;
          setValue(p, c.pass);
          focusSubmit(p);
        }).catch(() => {});
      }, 50);
    }
  }
  function report() {
    const u = userField(), p = passField();
    const user = u && u.value ? u.value : '', pass = p && p.value ? p.value : '';
    if (user || pass) post({ type: 'submitted', user: user, pass: pass }).catch(() => {});
  }
  document.addEventListener('submit', report, true);
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button[type="submit"]')) report(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) report(); }, true);
  new MutationObserver(fill).observe(document.documentElement, { childList: true, subtree: true });
  fill();
})();
"""

final class TwitchLoginHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var window: NSWindow?
    private var typedUser: String?                                   // from the username step
    private var submitted: (user: String, pass: String, at: Date)?   // from the password step
    private var asking = false
    private let neverKey = "twitchPasswordNever"

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        // Only Twitch's own pages, over https, in a top-level frame, get or report the password.
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == "https",
              hostMatches(URL(string: "https://\(origin.host)/"), loginDomains),
              let body = message.body as? [String: Any], let type = body["type"] as? String else {
            replyHandler(nil, nil); return
        }
        let user = (body["user"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        switch type {
        case "get":
            guard let c = TwitchKeychain.load() else { replyHandler(nil, nil); return }
            // Fill the password only for the saved account: the one on the page, or the one typed a step earlier.
            let shown = user.isEmpty ? (typedUser ?? "") : user
            let sameUser = shown.isEmpty || shown.caseInsensitiveCompare(c.user) == .orderedSame
            replyHandler(["user": c.user, "pass": sameUser ? c.pass : ""], nil)
        case "submitted":
            if !user.isEmpty { typedUser = user }
            if let pass = body["pass"] as? String, !pass.isEmpty, let u = user.isEmpty ? typedUser : user {
                submitted = (u, pass, Date())
            }
            replyHandler(nil, nil)
        default:
            replyHandler(nil, nil)
        }
    }

    // Twitch sent you back to VodChat with ?code=: the login worked, so the submitted password was right.
    func loginSucceeded() {
        defer { submitted = nil; typedUser = nil }
        guard let s = submitted, Date().timeIntervalSince(s.at) < 15 * 60 else { return }
        let saved = TwitchKeychain.load()
        if saved?.user == s.user && saved?.pass == s.pass { return }
        if UserDefaults.standard.bool(forKey: neverKey) || asking { return }

        let alert = NSAlert()
        alert.messageText = saved == nil ? "Save your Twitch password?" : "Update your saved Twitch password?"
        alert.informativeText = "CohhVOD keeps it in your Mac's Keychain and fills in the Twitch login form for \(s.user) when VodChat asks you to log in again."
        alert.addButton(withTitle: saved == nil ? "Save Password" : "Update Password")
        alert.addButton(withTitle: "Not Now")
        alert.addButton(withTitle: "Never")
        let done: (NSApplication.ModalResponse) -> Void = { [weak self] r in
            guard let self = self else { return }
            self.asking = false
            if r == .alertFirstButtonReturn { TwitchKeychain.save(user: s.user, pass: s.pass) }
            else if r == .alertThirdButtonReturn { UserDefaults.standard.set(true, forKey: self.neverKey) }
        }
        asking = true
        if let w = window, w.isVisible { alert.beginSheetModal(for: w, completionHandler: done) }
        else { done(alert.runModal()) }
    }

    func forget() {
        TwitchKeychain.delete()
        UserDefaults.standard.removeObject(forKey: neverKey)   // ask again next login
    }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKHTTPCookieStoreObserver {
    var window: NSWindow!
    var webView: WKWebView!
    var popups: [NSWindow] = []
    let twitchLogin = TwitchLoginHandler()
    var floatItem: NSMenuItem!
    var titleObservation: NSKeyValueObservation?
    var urlObservation: NSKeyValueObservation?
    let defaults = UserDefaults.standard

    func applicationDidFinishLaunching(_ notification: Notification) {
        try? FileManager.default.createDirectory(at: supportDir, withIntermediateDirectories: true)
        if !FileManager.default.fileExists(atPath: cssURL.path) {
            try? "/* CohhVOD custom CSS. Injected into every VodChat page.\n   Save this file, then switch back to CohhVOD and it re-applies automatically. */\n"
                .write(to: cssURL, atomically: true, encoding: .utf8)
        }

        buildMenu()

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()                 // persistent cookies = stay logged into Twitch
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        if #available(macOS 12.3, *) { config.preferences.isElementFullscreenEnabled = true }
        installCSS(on: config.userContentController)
        config.userContentController.addScriptMessageHandler(twitchLogin, contentWorld: loginWorld, name: "cvLogin")
        config.websiteDataStore.httpCookieStore.add(self)

        webView = WKWebView(frame: .zero, configuration: config)
        webView.customUserAgent = safariUA
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        let savedZoom = defaults.double(forKey: "pageZoom")
        if savedZoom > 0 { webView.pageZoom = savedZoom }

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1600, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = appName
        window.contentView = webView
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.center()
        window.setFrameAutosaveName("MainWindow")             // remembers size/position
        twitchLogin.window = window
        if defaults.bool(forKey: "floatOnTop") {
            window.level = .floating
            floatItem.state = .on
        }
        window.makeKeyAndOrderFront(nil)

        titleObservation = webView.observe(\.title, options: [.new]) { [weak self] wv, _ in
            var t = wv.title ?? ""
            if let r = t.range(of: " | VodChat") { t = String(t[..<r.lowerBound]) }
            self?.window.title = t.isEmpty ? appName : t
        }
        // VodChat switches videos with history.pushState (playlist clicks, auto-advance), which never fires didFinish
        urlObservation = webView.observe(\.url, options: [.new]) { [weak self] wv, _ in self?.rememberVideo(wv.url) }

        let start = defaults.string(forKey: "lastURL").flatMap(URL.init(string:)) ?? homeURL
        webView.load(URLRequest(url: start))

        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationDidBecomeActive(_ notification: Notification) { if webView != nil { reloadCSS() } }

    // MARK: Menu

    func item(_ title: String, _ action: Selector, _ key: String,
              _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
        i.keyEquivalentModifierMask = mods
        i.target = self
        return i
    }

    func buildMenu() {
        let main = NSMenu()
        func submenu(_ title: String) -> NSMenu {
            let holder = NSMenuItem()
            let m = NSMenu(title: title)
            holder.submenu = m
            main.addItem(holder)
            return m
        }

        let appMenu = submenu(appName)
        appMenu.addItem(withTitle: "About \(appName)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(item("Forget Saved Twitch Password", #selector(forgetTwitchPassword), ""))
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide \(appName)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // Needed so ⌘C / ⌘V work in the Twitch login form
        let edit = submenu("Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let video = submenu("Video")
        video.addItem(item("Open Video…", #selector(openVideo), "l"))
        video.addItem(item("VodChat Home", #selector(goHome), "h", [.command, .shift]))
        video.addItem(.separator())
        video.addItem(item("Edit Custom CSS…", #selector(editCSS), "e", [.command, .option]))
        video.addItem(item("Reload Custom CSS", #selector(reloadCSS), "r", [.command, .shift]))

        let view = submenu("View")
        view.addItem(item("Reload", #selector(reloadPage), "r"))
        view.addItem(item("Back", #selector(goBack), "["))
        view.addItem(item("Forward", #selector(goForward), "]"))
        view.addItem(.separator())
        view.addItem(item("Zoom In", #selector(zoomIn), "="))
        view.addItem(item("Zoom Out", #selector(zoomOut), "-"))
        view.addItem(item("Actual Size", #selector(zoomReset), "0"))
        view.addItem(.separator())
        let fs = view.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fs.keyEquivalentModifierMask = [.command, .control]

        let win = submenu("Window")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        floatItem = item("Float on Top", #selector(toggleFloat(_:)), "t", [.command, .option])
        win.addItem(floatItem)
        NSApp.windowsMenu = win

        NSApp.mainMenu = main
    }

    // MARK: Actions

    @objc func openVideo() {
        let alert = NSAlert()
        alert.messageText = "Open Video"
        alert.informativeText = "Paste a YouTube link, a VodChat link, or a video ID."
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 380, height: 24))
        field.placeholderString = "https://www.youtube.com/watch?v=…"
        if let clip = NSPasteboard.general.string(forType: .string), videoID(from: clip) != nil {
            field.stringValue = clip
        }
        alert.accessoryView = field
        alert.addButton(withTitle: "Open")
        alert.addButton(withTitle: "Cancel")
        alert.window.initialFirstResponder = field
        alert.beginSheetModal(for: window) { [weak self] response in
            guard response == .alertFirstButtonReturn, let self = self else { return }
            guard let id = videoID(from: field.stringValue) else { NSSound.beep(); return }
            self.webView.load(URLRequest(url: URL(string: "https://vodchat.cohhilition.com/video/\(id)")!))
        }
    }

    @objc func goHome() { webView.load(URLRequest(url: homeURL)) }
    @objc func reloadPage() { webView.reload() }
    @objc func goBack() { webView.goBack() }
    @objc func goForward() { webView.goForward() }

    func setZoom(_ z: CGFloat) {
        let clamped = min(max(z, 0.5), 3.0)
        webView.pageZoom = clamped
        defaults.set(Double(clamped), forKey: "pageZoom")
    }
    @objc func zoomIn() { setZoom(webView.pageZoom + 0.1) }
    @objc func zoomOut() { setZoom(webView.pageZoom - 0.1) }
    @objc func zoomReset() { setZoom(1.0) }

    @objc func forgetTwitchPassword() {
        twitchLogin.forget()
        let alert = NSAlert()
        alert.messageText = "Saved Twitch password removed"
        alert.informativeText = "CohhVOD will offer to save it again the next time you log in."
        alert.beginSheetModal(for: window, completionHandler: nil)
    }

    @objc func toggleFloat(_ sender: NSMenuItem) {
        let on = window.level != .floating
        window.level = on ? .floating : .normal
        sender.state = on ? .on : .off
        defaults.set(on, forKey: "floatOnTop")
    }

    func installCSS(on ucc: WKUserContentController) {
        ucc.removeAllUserScripts()
        if !layoutJS.isEmpty {
            ucc.addUserScript(WKUserScript(source: layoutJS, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        if !ytChatJS.isEmpty {
            ucc.addUserScript(WKUserScript(source: ytChatJS, injectionTime: .atDocumentEnd, forMainFrameOnly: false))
        }
        ucc.addUserScript(WKUserScript(source: cssInjectionJS(loadCustomCSS()),
                                       injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        ucc.addUserScript(WKUserScript(source: twitchLoginJS, injectionTime: .atDocumentEnd,
                                       forMainFrameOnly: true, in: loginWorld))
    }

    @objc func reloadCSS() {
        installCSS(on: webView.configuration.userContentController)
        webView.evaluateJavaScript(cssInjectionJS(loadCustomCSS()), completionHandler: nil)
    }

    @objc func editCSS() {
        NSWorkspace.shared.open([cssURL],
                                withApplicationAt: URL(fileURLWithPath: "/System/Applications/TextEdit.app"),
                                configuration: NSWorkspace.OpenConfiguration())
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, hostMatches(url, ["cohhilition.com"]), url.path.hasPrefix("/login"),
           URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.contains(where: { $0.name == "code" }) == true {
            DispatchQueue.main.async { self.twitchLogin.loginSucceeded() }
        }
        // Links that leave VodChat / Twitch login (merch, Discord, YouTube pages…) open in your browser.
        if webView === self.webView,
           action.navigationType == .linkActivated,
           action.targetFrame?.isMainFrame == true,
           let url = action.request.url,
           ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
           !hostMatches(url, ["cohhilition.com"] + loginDomains) {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func rememberVideo(_ url: URL?) {
        guard let url = url, hostMatches(url, ["cohhilition.com"]), url.path.hasPrefix("/video/") else { return }
        defaults.set(url.absoluteString, forKey: "lastURL")
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === self.webView { rememberVideo(webView.url) }
    }

    // VodChat's login cookie (connect.sid) has no expiry, so WebKit drops it on quit and you'd have to
    // log in again every launch. Re-save session-only cookies for VodChat/Twitch with a 30-day expiry.
    func cookiesDidChange(in cookieStore: WKHTTPCookieStore) {
        cookieStore.getAllCookies { cookies in
            for c in cookies where c.isSessionOnly {
                let domain = c.domain.hasPrefix(".") ? String(c.domain.dropFirst()) : c.domain
                guard hostMatches(URL(string: "https://\(domain)/"), ["cohhilition.com"] + loginDomains),
                      var props = c.properties else { continue }
                props[.expires] = Date().addingTimeInterval(30 * 24 * 60 * 60)
                props.removeValue(forKey: .discard)
                props.removeValue(forKey: .maximumAge)
                if let persistent = HTTPCookie(properties: props) { cookieStore.setCookie(persistent) }
            }
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    // target=_blank links and window.open()
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let s = url?.absoluteString ?? ""

        if s.isEmpty || s == "about:blank" || isTwitchLogin(url) {
            // Login-style popup: keep it in-app so cookies are shared with the main window
            let popup = WKWebView(frame: .zero, configuration: configuration)
            popup.customUserAgent = safariUA
            popup.uiDelegate = self
            popup.navigationDelegate = self   // sees the ?code= return if the login finishes here
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 520, height: 740),
                             styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
            w.isReleasedWhenClosed = false
            w.title = "Sign in"
            w.contentView = popup
            w.delegate = self
            w.center()
            w.makeKeyAndOrderFront(nil)
            popups.append(w)
            return popup
        }
        if let url = url {
            if hostMatches(url, ["cohhilition.com"]) {
                self.webView.load(URLRequest(url: url))
            } else {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    func webViewDidClose(_ webView: WKWebView) {
        popups.first { $0.contentView === webView }?.close()
    }

    func windowWillClose(_ notification: Notification) {
        if let w = notification.object as? NSWindow { popups.removeAll { $0 === w } }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: "Cancel")
        completionHandler(a.runModal() == .alertFirstButtonReturn)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
