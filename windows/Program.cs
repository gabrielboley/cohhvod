// CohhVOD for Windows — a tiny native window for vodchat.cohhilition.com
// The Windows twin of ../main.swift, built on WebView2 (the Edge engine that ships with Windows).
// Build with ./build.sh (any OS with the .NET SDK) or `dotnet publish -c Release -r win-x64` on Windows.

using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CohhVOD;

static class App
{
    public const string Name = "CohhVOD";
    public static readonly Uri HomeUrl = new("https://vodchat.cohhilition.com/");
    // Twitch OAuth bounces /login/ → id.twitch.tv → www.twitch.tv/login → back, so all of twitch.tv must stay in-app
    public static readonly string[] LoginDomains = { "twitch.tv" };
    public static readonly string[] AppDomains = { "cohhilition.com", "twitch.tv" };

    public static readonly string SupportDir =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Name);
    public static readonly string CssPath = Path.Combine(SupportDir, "custom.css");
    public static readonly string SettingsPath = Path.Combine(SupportDir, "settings.json");
    // Browser profile (cookies = stay logged into Twitch). Must be writable, so never next to the .exe.
    public static readonly string WebDataDir =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Name, "WebView2");

    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }

    // MARK: Helpers

    public static bool HostMatches(string? host, string[] domains)
    {
        if (string.IsNullOrEmpty(host)) return false;
        host = host.TrimStart('.').ToLowerInvariant();
        return domains.Any(d => host == d || host.EndsWith("." + d));
    }

    public static bool HostMatches(Uri? url, string[] domains) => HostMatches(url?.Host, domains);

    /// A Twitch sign-in page, as opposed to the rest of twitch.tv (channel pages opened from the live player).
    public static bool IsTwitchLogin(Uri? url)
    {
        if (url == null || !HostMatches(url, LoginDomains)) return false;
        if (HostMatches(url, new[] { "id.twitch.tv", "passport.twitch.tv" })) return true;
        var path = url.AbsolutePath.ToLowerInvariant();
        return new[] { "/login", "/signup", "/passport", "/oauth2" }.Any(path.StartsWith);
    }

    static readonly Regex IdRx = new("^[A-Za-z0-9_-]{11}$");

    /// Accepts a raw 11-char ID, any youtube.com / youtu.be link, or a vodchat link.
    public static string? VideoId(string input)
    {
        var s = input.Trim();
        if (IdRx.IsMatch(s)) return s;
        if (!Uri.TryCreate(s.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? s : "https://" + s,
                           UriKind.Absolute, out var u)) return null;

        var host = u.Host.ToLowerInvariant();
        var parts = u.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        string? candidate = null;
        if (host.EndsWith("youtu.be")) {
            candidate = parts.FirstOrDefault();
        } else if (System.Web.HttpUtility.ParseQueryString(u.Query)["v"] is { } v) {
            candidate = v;
        } else {
            var i = Array.FindIndex(parts, p => p is "video" or "live" or "embed" or "shorts");
            if (i >= 0 && i + 1 < parts.Length) candidate = parts[i + 1];
        }
        return candidate != null && IdRx.IsMatch(candidate) ? candidate : null;
    }

    public static string ReadResource(string name)
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (s == null) return "";
        using var r = new StreamReader(s);
        return r.ReadToEnd();
    }

    public static Icon? AppIcon()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("AppIcon.ico");
        return s == null ? null : new Icon(s);
    }

    /// Runs js once the DOM exists, in the top frame only (the Mac app injects at document end, main frame only).
    public static string OnReady(string js) =>
        "(function(){if(window.top!==window)return;var run=function(){\n" + js +
        "\n};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();})();";

    public static string CssInjectionJS(string css) => $$"""
        (function(){var id='cohhvod-custom-css';var s=document.getElementById(id);
        if(!s){s=document.createElement('style');s.id=id;(document.head||document.documentElement).appendChild(s);}
        s.textContent={{JsonSerializer.Serialize(css)}};})();
        """;

    public static string LoadCustomCss()
    {
        try { return File.ReadAllText(CssPath); } catch { return ""; }
    }

    public static void OpenExternal(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }
}

sealed class Settings
{
    public string? LastUrl { get; set; }
    public double Zoom { get; set; } = 1.0;
    public bool FloatOnTop { get; set; }
    public int[]? Bounds { get; set; }
    public bool Maximized { get; set; }
    public bool TwitchPasswordNever { get; set; }

    public static Settings Load()
    {
        try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(App.SettingsPath)) ?? new(); }
        catch { return new(); }
    }

    public void Save()
    {
        try { File.WriteAllText(App.SettingsPath, JsonSerializer.Serialize(this)); } catch { }
    }
}

sealed class MainForm : Form
{
    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
    readonly Settings settings = Settings.Load();
    readonly string layoutJS = App.ReadResource("layout.js");
    /// YouTube live chat bridge (ytchat.js): runs in the hidden youtube.com/live_chat frame of the live view.
    readonly string ytChatJS = App.ReadResource("ytchat.js");
    readonly TwitchLogin twitchLogin;
    readonly List<Form> popups = new();
    CoreWebView2Environment? env;
    CoreWebView2? core;
    string? cssScriptId;

    bool fullScreen;
    FormWindowState preFullScreenState;

    public MainForm()
    {
        Text = App.Name;
        Icon = App.AppIcon();
        BackColor = Color.Black;
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1600, 860);
        RestoreWindow();
        twitchLogin = new TwitchLogin(this, settings);
        TopMost = settings.FloatOnTop;
        Controls.Add(web);

        Load += async (_, _) => await InitAsync();
        Activated += (_, _) => ReloadCss();     // edit custom.css, switch back, it re-applies
        FormClosing += (_, _) => SaveWindow();
    }

    async Task InitAsync()
    {
        Directory.CreateDirectory(App.SupportDir);
        if (!File.Exists(App.CssPath)) {
            File.WriteAllText(App.CssPath,
                "/* CohhVOD custom CSS. Injected into every VodChat page.\n" +
                "   Save this file, then switch back to CohhVOD and it re-applies automatically. */\n");
        }

        try {
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            env = await CoreWebView2Environment.CreateAsync(null, App.WebDataDir, options);
            await web.EnsureCoreWebView2Async(env);
        } catch (WebView2RuntimeNotFoundException) {
            var r = MessageBox.Show(this,
                "CohhVOD needs the Microsoft Edge WebView2 Runtime, which isn't installed.\n\nOpen the download page?",
                App.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (r == DialogResult.Yes) App.OpenExternal("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
            Close();
            return;
        }

        core = web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;

        if (!string.IsNullOrEmpty(layoutJS)) await core.AddScriptToExecuteOnDocumentCreatedAsync(App.OnReady(layoutJS));
        // Child frames too (it checks for itself that it's in VodChat's youtube.com/live_chat frame)
        if (!string.IsNullOrEmpty(ytChatJS)) await core.AddScriptToExecuteOnDocumentCreatedAsync(ytChatJS);
        await InstallCssAsync();
        await twitchLogin.AttachAsync(core);

        core.DocumentTitleChanged += (_, _) => {
            var t = core.DocumentTitle ?? "";
            var i = t.IndexOf(" | VodChat", StringComparison.Ordinal);
            if (i >= 0) t = t[..i];
            Text = t.Length == 0 ? App.Name : t;
        };
        // VodChat switches videos with history.pushState (playlist clicks, auto-advance); SourceChanged catches those too
        core.SourceChanged += (_, _) => RememberVideo(core.Source);
        core.NavigationCompleted += (_, _) => PersistSessionCookies();
        core.NavigationStarting += OnNavigationStarting;
        core.NewWindowRequested += OnNewWindowRequested;
        core.ContainsFullScreenElementChanged += (_, _) => SetFullScreen(core.ContainsFullScreenElement);
        core.ContextMenuRequested += OnContextMenuRequested;
        core.ProcessFailed += (_, e) => {
            if (e.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited
                                    or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive) core.Reload();
        };

        web.ZoomFactor = Math.Clamp(settings.Zoom, 0.5, 3.0);
        web.ZoomFactorChanged += (_, _) => { settings.Zoom = web.ZoomFactor; settings.Save(); };

        var start = Uri.TryCreate(settings.LastUrl, UriKind.Absolute, out var last) ? last : App.HomeUrl;
        core.Navigate(start.ToString());
    }

    // MARK: Keyboard (WebView2 forwards keys it doesn't use up to the form)

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        switch (keyData) {
            case Keys.Control | Keys.L: OpenVideo(); return true;
            case Keys.Control | Keys.Shift | Keys.H: GoHome(); return true;
            case Keys.Control | Keys.Alt | Keys.E: EditCss(); return true;
            case Keys.Control | Keys.Shift | Keys.R: ReloadCss(); return true;
            case Keys.Control | Keys.Alt | Keys.T: ToggleFloat(); return true;
            case Keys.F11: SetFullScreen(!fullScreen); return true;
            case Keys.Escape when fullScreen && core?.ContainsFullScreenElement != true: SetFullScreen(false); return true;
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }

    void OnContextMenuRequested(object? sender, CoreWebView2ContextMenuRequestedEventArgs e)
    {
        if (env == null) return;
        var items = e.MenuItems;
        void Add(string label, Action action, bool? check = null)
        {
            var kind = check.HasValue ? CoreWebView2ContextMenuItemKind.CheckBox : CoreWebView2ContextMenuItemKind.Command;
            var item = env.CreateContextMenuItem(label, null, kind);
            if (check.HasValue) item.IsChecked = check.Value;
            item.CustomItemSelected += (_, _) => BeginInvoke(action);   // leave the menu before opening dialogs
            items.Add(item);
        }
        if (items.Count > 0) items.Add(env.CreateContextMenuItem("", null, CoreWebView2ContextMenuItemKind.Separator));
        Add("Open Video…  (Ctrl+L)", OpenVideo);
        Add("VodChat Home  (Ctrl+Shift+H)", GoHome);
        Add("Full Screen  (F11)", () => SetFullScreen(!fullScreen), fullScreen);
        Add("Float on Top  (Ctrl+Alt+T)", ToggleFloat, TopMost);
        Add("Edit Custom CSS…  (Ctrl+Alt+E)", EditCss);
        Add("Reload Custom CSS  (Ctrl+Shift+R)", ReloadCss);
        Add("Forget Saved Twitch Password", ForgetTwitchPassword);
    }

    // MARK: Actions

    void OpenVideo()
    {
        if (core == null) return;
        using var dlg = new OpenVideoDialog();
        if (dlg.ShowDialog(this) != DialogResult.OK) return;
        if (App.VideoId(dlg.Input) is { } id) core.Navigate($"https://vodchat.cohhilition.com/video/{id}");
        else System.Media.SystemSounds.Beep.Play();
    }

    void GoHome() => core?.Navigate(App.HomeUrl.ToString());

    void ForgetTwitchPassword()
    {
        twitchLogin.Forget();
        MessageBox.Show(this, "CohhVOD will offer to save it again the next time you log in.",
                        "Saved Twitch password removed", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    void ToggleFloat()
    {
        TopMost = !TopMost;
        settings.FloatOnTop = TopMost;
        settings.Save();
    }

    void EditCss()
    {
        try { Process.Start("notepad.exe", $"\"{App.CssPath}\""); } catch { }
    }

    async Task InstallCssAsync()
    {
        if (core == null) return;
        if (cssScriptId != null) core.RemoveScriptToExecuteOnDocumentCreated(cssScriptId);
        cssScriptId = await core.AddScriptToExecuteOnDocumentCreatedAsync(App.OnReady(App.CssInjectionJS(App.LoadCustomCss())));
    }

    async void ReloadCss()
    {
        if (core == null) return;
        try {
            await InstallCssAsync();
            await core.ExecuteScriptAsync(App.CssInjectionJS(App.LoadCustomCss()));
        } catch { }
    }

    void SetFullScreen(bool on)
    {
        if (on == fullScreen) return;
        fullScreen = on;
        if (on) {
            preFullScreenState = WindowState;
            WindowState = FormWindowState.Normal;   // re-maximizing after dropping the border covers the taskbar
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = preFullScreenState;
        }
    }

    // MARK: Navigation

    void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        // Links that leave VodChat / Twitch login (merch, Discord, YouTube pages…) open in your browser.
        if (!e.IsUserInitiated || !Uri.TryCreate(e.Uri, UriKind.Absolute, out var url)) return;
        if (url.Scheme is not ("http" or "https") || App.HostMatches(url, App.AppDomains)) return;
        e.Cancel = true;
        App.OpenExternal(e.Uri);
    }

    // target=_blank links and window.open()
    async void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        var s = e.Uri ?? "";
        Uri.TryCreate(s, UriKind.Absolute, out var url);

        if (s.Length == 0 || s == "about:blank" || App.IsTwitchLogin(url)) {
            // Login-style popup: keep it in-app so cookies are shared with the main window
            var deferral = e.GetDeferral();
            var popupWeb = new WebView2 { Dock = DockStyle.Fill };
            var w = new Form {
                Text = "Sign in", Icon = Icon, Size = new Size(520, 740),
                StartPosition = FormStartPosition.CenterParent, Owner = this, TopMost = TopMost,
            };
            w.Controls.Add(popupWeb);
            w.FormClosed += (_, _) => popups.Remove(w);
            popups.Add(w);
            w.Show(this);
            try {
                await popupWeb.EnsureCoreWebView2Async(env);
                popupWeb.CoreWebView2.WindowCloseRequested += (_, _) => w.Close();
                await twitchLogin.AttachAsync(popupWeb.CoreWebView2);   // fill here too, and see the ?code= return
                e.NewWindow = popupWeb.CoreWebView2;
                e.Handled = true;
            } catch {
                w.Close();
            } finally {
                deferral.Complete();
            }
            return;
        }

        e.Handled = true;
        if (url == null) return;
        if (App.HostMatches(url, new[] { "cohhilition.com" })) core?.Navigate(s);
        else App.OpenExternal(s);
    }

    void RememberVideo(string? source)
    {
        if (!Uri.TryCreate(source, UriKind.Absolute, out var url)) return;
        if (!App.HostMatches(url, new[] { "cohhilition.com" }) || !url.AbsolutePath.StartsWith("/video/")) return;
        settings.LastUrl = url.ToString();
        settings.Save();
    }

    // VodChat's login cookie (connect.sid) has no expiry, so it's dropped on quit and you'd have to
    // log in again every launch. Re-save session-only cookies for VodChat/Twitch with a 30-day expiry.
    async void PersistSessionCookies()
    {
        if (core == null) return;
        try {
            var cookies = await core.CookieManager.GetCookiesAsync("");
            foreach (var c in cookies) {
                if (!c.IsSession || !App.HostMatches(c.Domain, App.AppDomains)) continue;
                c.Expires = DateTime.Now.AddDays(30);
                core.CookieManager.AddOrUpdateCookie(c);
            }
        } catch { }
    }

    // MARK: Window position

    void RestoreWindow()
    {
        if (settings.Bounds is [var x, var y, var w, var h] && w > 200 && h > 200) {
            var r = new Rectangle(x, y, w, h);
            if (Screen.AllScreens.Any(sc => sc.WorkingArea.IntersectsWith(r))) {
                StartPosition = FormStartPosition.Manual;
                Bounds = r;
            }
        }
        if (settings.Maximized) WindowState = FormWindowState.Maximized;
    }

    void SaveWindow()
    {
        var state = fullScreen ? preFullScreenState : WindowState;
        var b = state == FormWindowState.Normal && !fullScreen ? Bounds : RestoreBounds;
        settings.Bounds = new[] { b.X, b.Y, b.Width, b.Height };
        settings.Maximized = state == FormWindowState.Maximized;
        settings.Save();
    }
}

sealed class OpenVideoDialog : Form
{
    readonly TextBox box = new() { Dock = DockStyle.Top, PlaceholderText = "https://www.youtube.com/watch?v=…" };
    public string Input => box.Text;

    public OpenVideoDialog()
    {
        Text = "Open Video";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        StartPosition = FormStartPosition.CenterParent;
        MinimizeBox = MaximizeBox = ShowInTaskbar = false;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Padding = new Padding(12);

        var label = new Label { Text = "Paste a YouTube link, a VodChat link, or a video ID.", AutoSize = true, Dock = DockStyle.Top };
        var open = new Button { Text = "Open", DialogResult = DialogResult.OK, AutoSize = true };
        var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, AutoSize = true };
        var buttons = new FlowLayoutPanel {
            FlowDirection = FlowDirection.RightToLeft, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 8, 0, 0),
        };
        buttons.Controls.AddRange(new Control[] { cancel, open });

        var layout = new TableLayoutPanel { AutoSize = true, ColumnCount = 1, Dock = DockStyle.Fill };
        box.Width = 420;
        box.Margin = new Padding(0, 6, 0, 0);
        layout.Controls.Add(label);
        layout.Controls.Add(box);
        layout.Controls.Add(buttons);
        Controls.Add(layout);

        AcceptButton = open;
        CancelButton = cancel;

        try {
            if (Clipboard.ContainsText() && App.VideoId(Clipboard.GetText()) != null) box.Text = Clipboard.GetText();
        } catch { }
        Shown += (_, _) => { box.Focus(); box.SelectAll(); };
    }
}
