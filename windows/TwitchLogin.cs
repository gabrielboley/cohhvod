// Twitch password (the Windows side of TwitchLoginHandler in ../main.swift)
// Twitch's login cookies last 7 days and are only renewed by visiting twitch.tv, which the app never does
// between logins, so about once a week VodChat sends you to the Twitch login form. Like a browser, the app
// offers to remember the username and password (in Windows Credential Manager) and fills the form in next time.

using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace CohhVOD;

static class TwitchCredential
{
    const string Target = "CohhVOD/twitch-login";
    const uint CRED_TYPE_GENERIC = 1, CRED_PERSIST_LOCAL_MACHINE = 2;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct CREDENTIAL
    {
        public uint Flags, Type;
        public string TargetName;
        public string? Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint CredentialBlobSize;
        public IntPtr CredentialBlob;
        public uint Persist, AttributeCount;
        public IntPtr Attributes;
        public string? TargetAlias;
        public string UserName;
    }

    [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CredRead(string target, uint type, uint flags, out IntPtr credential);
    [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CredWrite(ref CREDENTIAL credential, uint flags);
    [DllImport("advapi32.dll", EntryPoint = "CredDeleteW", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CredDelete(string target, uint type, uint flags);
    [DllImport("advapi32.dll")]
    static extern void CredFree(IntPtr buffer);

    public static (string User, string Pass)? Load()
    {
        if (!CredRead(Target, CRED_TYPE_GENERIC, 0, out var ptr)) return null;
        try {
            var c = Marshal.PtrToStructure<CREDENTIAL>(ptr);
            var bytes = new byte[c.CredentialBlobSize];
            if (bytes.Length > 0) Marshal.Copy(c.CredentialBlob, bytes, 0, bytes.Length);
            return (c.UserName ?? "", Encoding.Unicode.GetString(bytes));
        } finally {
            CredFree(ptr);
        }
    }

    public static bool Save(string user, string pass)
    {
        var bytes = Encoding.Unicode.GetBytes(pass);
        var blob = Marshal.AllocHGlobal(Math.Max(bytes.Length, 1));
        try {
            Marshal.Copy(bytes, 0, blob, bytes.Length);
            var c = new CREDENTIAL {
                Type = CRED_TYPE_GENERIC, TargetName = Target, Comment = "CohhVOD: Twitch login",
                CredentialBlobSize = (uint)bytes.Length, CredentialBlob = blob,
                Persist = CRED_PERSIST_LOCAL_MACHINE, UserName = user,
            };
            return CredWrite(ref c, 0);
        } finally {
            Marshal.FreeHGlobal(blob);
        }
    }

    public static void Delete() => CredDelete(Target, CRED_TYPE_GENERIC, 0);
}

sealed class TwitchLogin
{
    // Fills the Twitch login form and reports what you submit. Twitch asks for the username and the password
    // on separate steps, so each field is handled on its own. Unlike WKWebView, WebView2 has no isolated script
    // world, so this runs alongside Twitch's own scripts: values go through the native setter so React sees them.
    const string Script = """
        if (!/(^|\.)twitch\.tv$/.test(location.hostname) || window.__cvLogin || !window.chrome || !window.chrome.webview) return;
        window.__cvLogin = true;
        const pending = new Map();
        let seq = 0;
        window.chrome.webview.addEventListener('message', (e) => {
          const d = e.data;
          if (!d || typeof d.cvLoginReply !== 'number') return;
          const done = pending.get(d.cvLoginReply);
          if (done) { pending.delete(d.cvLoginReply); done(d.value); }
        });
        const post = (m) => new Promise((resolve) => {
          const id = ++seq;
          pending.set(id, resolve);
          window.chrome.webview.postMessage(Object.assign({ cvLogin: id }, m));
        });
        const userField = () => document.querySelector('#login-username, input[autocomplete~="username"], input[name="username"]');
        const passField = () => document.querySelector('input[type="password"]');
        const nativeSet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        function setValue(input, v) {
          nativeSet.call(input, v);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        function focusSubmit(input) {
          const scope = input.form || input.closest('form') || document;
          const btn = scope.querySelector('button[type="submit"]');
          if (btn) btn.focus();   // Enter continues / logs in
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
            });
          }
          if (p && p !== seenPass) {
            seenPass = p;
            if (!p.value) setTimeout(() => {   // let the username fill land first when both are on the page
              post({ type: 'get', user: u ? u.value : '' }).then((c) => {
                if (!c || !c.pass || p.value) return;
                setValue(p, c.pass);
                focusSubmit(p);
              });
            }, 50);
          }
        }
        function report() {
          const u = userField(), p = passField();
          const user = u && u.value ? u.value : '', pass = p && p.value ? p.value : '';
          if (user || pass) post({ type: 'submitted', user: user, pass: pass });
        }
        document.addEventListener('submit', report, true);
        document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button[type="submit"]')) report(); }, true);
        document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) report(); }, true);
        new MutationObserver(fill).observe(document.documentElement, { childList: true, subtree: true });
        fill();
        """;

    readonly Form owner;
    readonly Settings settings;
    string? typedUser;                                       // from the username step
    (string User, string Pass, DateTime At)? submitted;      // from the password step
    bool asking;

    public TwitchLogin(Form owner, Settings settings)
    {
        this.owner = owner;
        this.settings = settings;
    }

    /// Wires a web view (the main one or a sign-in popup) for filling, reporting and the ?code= return.
    public async Task AttachAsync(CoreWebView2 core)
    {
        await core.AddScriptToExecuteOnDocumentCreatedAsync(App.OnReady("(function(){\n" + Script + "\n})();"));
        core.WebMessageReceived += OnMessage;   // top-level documents only; iframes have their own event
        core.NavigationStarting += (_, e) => {
            // Twitch sent you back to VodChat with ?code=: the login worked, so the submitted password was right.
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var url) && App.HostMatches(url, new[] { "cohhilition.com" })
                && url.AbsolutePath.StartsWith("/login")
                && System.Web.HttpUtility.ParseQueryString(url.Query)["code"] != null) {
                owner.BeginInvoke(LoginSucceeded);
            }
        };
    }

    void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (sender is not CoreWebView2 core) return;
        // Only Twitch's own pages, over https, get or report the password.
        if (!Uri.TryCreate(e.Source, UriKind.Absolute, out var url) || url.Scheme != "https"
            || !App.HostMatches(url, App.LoginDomains)) return;

        JsonElement msg;
        try { msg = JsonDocument.Parse(e.WebMessageAsJson).RootElement; } catch { return; }
        if (msg.ValueKind != JsonValueKind.Object || !msg.TryGetProperty("cvLogin", out var idEl)
            || !idEl.TryGetInt32(out var id)) return;

        string Str(string key) => msg.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        void Reply(object? value) {
            try { core.PostWebMessageAsJson(JsonSerializer.Serialize(new { cvLoginReply = id, value })); } catch { }
        }

        var user = Str("user").Trim();
        switch (Str("type")) {
            case "get" when App.IsTwitchLogin(url):
                if (TwitchCredential.Load() is not { } c) { Reply(null); return; }
                // Fill the password only for the saved account: the one on the page, or the one typed a step earlier.
                var shown = user.Length == 0 ? typedUser ?? "" : user;
                var sameUser = shown.Length == 0 || string.Equals(shown, c.User, StringComparison.OrdinalIgnoreCase);
                Reply(new { user = c.User, pass = sameUser ? c.Pass : "" });
                return;
            case "submitted":
                if (user.Length > 0) typedUser = user;
                var pass = Str("pass");
                var who = user.Length > 0 ? user : typedUser;
                if (pass.Length > 0 && who != null) submitted = (who, pass, DateTime.Now);
                Reply(null);
                return;
            default:
                Reply(null);
                return;
        }
    }

    void LoginSucceeded()
    {
        var s = submitted;
        submitted = null;
        typedUser = null;
        if (s is not { } sub || DateTime.Now - sub.At > TimeSpan.FromMinutes(15)) return;
        var saved = TwitchCredential.Load();
        if (saved is { } sv && sv.User == sub.User && sv.Pass == sub.Pass) return;
        if (settings.TwitchPasswordNever || asking) return;

        var save = new TaskDialogButton(saved == null ? "Save Password" : "Update Password");
        var notNow = new TaskDialogButton("Not Now");
        var never = new TaskDialogButton("Never");
        var page = new TaskDialogPage {
            Caption = App.Name,
            Heading = saved == null ? "Save your Twitch password?" : "Update your saved Twitch password?",
            Text = $"CohhVOD keeps it in Windows Credential Manager and fills in the Twitch login form for {sub.User} " +
                   "when VodChat asks you to log in again.",
            Buttons = { save, notNow, never },
            DefaultButton = save,
        };
        asking = true;
        try {
            var r = TaskDialog.ShowDialog(owner, page);
            if (r == save) TwitchCredential.Save(sub.User, sub.Pass);
            else if (r == never) { settings.TwitchPasswordNever = true; settings.Save(); }
        } finally {
            asking = false;
        }
    }

    public void Forget()
    {
        TwitchCredential.Delete();
        settings.TwitchPasswordNever = false;   // ask again next login
        settings.Save();
    }
}
