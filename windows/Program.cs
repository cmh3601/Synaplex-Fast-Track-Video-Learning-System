// 知萃 Windows App：啟動本機的知萃程式，並在自己的視窗裡顯示；結束 App 時一起關閉。
// 對應 macOS 版的 app/main.swift + app/window.swift，這裡用系統內建的 WebView2（Edge）顯示同一套網頁。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using static Synaplex.Windows.Language;

namespace Synaplex.Windows
{
    internal static class Program
    {
        private static Mutex _mutex;
        private static EventWaitHandle _showSignal;

        [STAThread]
        private static void Main()
        {
            bool created;
            _mutex = new Mutex(true, @"Local\Synaplex.App", out created);
            bool signalCreated;
            _showSignal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Synaplex.ShowWindow", out signalCreated);
            if (!created)
            {
                // 已經開著了：叫既有視窗出來，不要再開第二份。
                AllowSetForegroundWindow(-1); // 使用者剛點的是這一份，要由它把「移到最前面」的權利讓出去
                _showSignal.Set();
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm(_showSignal));
            GC.KeepAlive(_mutex);
        }

        /// 安裝程式靠這個名稱判斷知萃是否還開著，打開它之前要先放掉。
        public static void ReleaseInstance() { _mutex.Dispose(); }

        [DllImport("user32.dll")]
        private static extern bool AllowSetForegroundWindow(int processId);
    }

    internal sealed class MainForm : Form
    {
        private static readonly int Port = ParsePort();
        private static readonly string SiteUrl = "http://localhost:" + Port;
        /// 問程式狀態時直接連 IPv4：Windows 會先試 localhost 的 IPv6 位址，光等它失敗就超過 2 秒。
        private static readonly string ApiUrl = "http://127.0.0.1:" + Port;
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };

        private readonly WebView2 _web = new WebView2();
        private readonly Panel _waiting = new Panel();
        private readonly Label _waitingLabel = new Label();
        private readonly System.Windows.Forms.Timer _signalTimer = new System.Windows.Forms.Timer();
        private readonly EventWaitHandle _showSignal;
        private readonly string _root;
        private readonly string _dataDir;
        private readonly string _logFile;
        private readonly string _settingsFile;
        private readonly object _logLock = new object();
        private readonly Dictionary<Keys, Action> _shortcuts = new Dictionary<Keys, Action>();

        private Process _server;
        private bool _ownsServer;
        private bool _quitting;
        private bool _closing;
        private bool _closeApproved;
        private string _setup;
        private bool _browserFallback;
        private bool _fullScreen;
        private Rectangle _restoreBounds;
        private FormWindowState _restoreState;
        private double _zoom = 1.0;

        private static int ParsePort()
        {
            int port;
            return int.TryParse(Environment.GetEnvironmentVariable("SYNAPLEX_PORT"), out port) && port > 0 ? port : 4711;
        }

        public MainForm(EventWaitHandle showSignal)
        {
            _showSignal = showSignal;
            _root = FindRoot();
            bool bundled = File.Exists(Path.Combine(_root, "runtime", "node.exe"));
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string appDir = Path.Combine(localAppData, "Synaplex");
            // 安裝版的影片庫放 LocalAppData；從原始碼執行時放專案的 data/，和 macOS 相同。
            _dataDir = Environment.GetEnvironmentVariable("SYNAPLEX_DATA")
                ?? (bundled ? Path.Combine(appDir, "data") : Path.Combine(_root, "data"));
            _logFile = Path.Combine(appDir, "logs", "synaplex.log");
            _settingsFile = Path.Combine(appDir, "window.txt");

            // 視窗大小以實際像素計算：高解析度螢幕要放大，小螢幕不能超出畫面。
            float scale = DeviceDpi / 96f;
            Size area = Screen.PrimaryScreen.WorkingArea.Size;
            MinimumSize = new Size(Math.Min(area.Width, (int)(720 * scale)), Math.Min(area.Height, (int)(560 * scale)));
            Size = new Size(Math.Min(area.Width, (int)(1360 * scale)), Math.Min(area.Height, (int)(860 * scale)));
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(0x34, 0x10, 0x19);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { /* 用預設圖示 */ }
            LoadSettings();
            Text = L("知萃");
            BuildContent();
            BuildMenu(); // 要在內容之後：最後加入的先排版，網頁才不會被選單蓋住上緣

            _signalTimer.Interval = 400;
            _signalTimer.Tick += delegate
            {
                if (_showSignal.WaitOne(0)) ShowWindow();
            };
            _signalTimer.Start();

            Shown += async delegate { await StartAsync(); };
            FormClosing += OnFormClosing;
            FormClosed += delegate { StopServer(); }; // 電腦關機時不會經過詢問，在這裡收尾
        }

        // ---------- 版面 ----------

        private void BuildContent()
        {
            _web.Dock = DockStyle.Fill;
            _web.Visible = false;
            // 焦點在網頁裡時，選單收不到快捷鍵，要從這裡轉過去。
            _web.KeyDown += delegate(object s, KeyEventArgs e) { if (RunShortcut(e.KeyData | ModifierKeys)) e.Handled = true; };
            Controls.Add(_web);

            _waiting.Dock = DockStyle.Fill;
            _waiting.BackColor = Color.FromArgb(0x34, 0x10, 0x19);
            _waitingLabel.Text = L("正在啟動知萃⋯");
            _waitingLabel.ForeColor = Color.White;
            _waitingLabel.Font = new Font("Microsoft JhengHei", 12f);
            _waitingLabel.AutoSize = true;
            var bar = new ProgressBar
            {
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 30,
                Width = 260,
                Height = 14,
            };
            var layout = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 1,
                RowCount = 3,
            };
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 45f));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            _waitingLabel.Anchor = AnchorStyles.None;
            bar.Anchor = AnchorStyles.None;
            layout.Controls.Add(new Panel(), 0, 0);
            layout.Controls.Add(_waitingLabel, 0, 1);
            layout.Controls.Add(bar, 0, 2);
            _waiting.Controls.Add(layout);
            Controls.Add(_waiting);
            _waiting.BringToFront();
        }

        /// 換語言時整個重做。
        private void BuildMenu()
        {
            if (MainMenuStrip != null)
            {
                Controls.Remove(MainMenuStrip);
                MainMenuStrip.Dispose();
            }
            _shortcuts.Clear();

            ToolStripMenuItem Item(string text, Action action, Keys shortcut = Keys.None, string label = null)
            {
                var item = new ToolStripMenuItem(text) { ShortcutKeyDisplayString = label };
                if (shortcut != Keys.None) _shortcuts[shortcut] = action;
                item.Click += delegate { action(); };
                return item;
            }
            ToolStripMenuItem Menu(string text, params ToolStripItem[] items)
            {
                var root = new ToolStripMenuItem(text);
                root.DropDownItems.AddRange(items);
                return root;
            }
            Action zoomIn = delegate { SetZoom(_zoom + 0.1); };
            Action reload = async delegate { await ReloadAsync(); };

            var menu = new MenuStrip { Visible = !_fullScreen };
            menu.Items.Add(Menu(L("檔案"),
                Item(L("在瀏覽器開啟這一頁"), OpenInBrowser, Keys.Control | Keys.Shift | Keys.O, "Ctrl+Shift+O"),
                Item(L("列印或存成 PDF⋯"), PrintPage, Keys.Control | Keys.P, "Ctrl+P"),
                new ToolStripSeparator(),
                Item(L("開啟影片庫資料夾"), delegate { OpenFolder(_dataDir); }),
                Item(L("開啟紀錄檔"), OpenLog),
                new ToolStripSeparator(),
                Item(L("結束知萃"), Close, Keys.Alt | Keys.F4, "Alt+F4")));
            menu.Items.Add(Menu(L("檢視"),
                Item(L("上一頁"), delegate { if (_web.CanGoBack) _web.GoBack(); }, Keys.Alt | Keys.Left, "Alt+←"),
                Item(L("下一頁"), delegate { if (_web.CanGoForward) _web.GoForward(); }, Keys.Alt | Keys.Right, "Alt+→"),
                Item(L("重新載入"), reload, Keys.Control | Keys.R, "Ctrl+R"),
                new ToolStripSeparator(),
                Item(L("放大"), zoomIn, Keys.Control | Keys.Oemplus, "Ctrl++"),
                Item(L("縮小"), delegate { SetZoom(_zoom - 0.1); }, Keys.Control | Keys.OemMinus, "Ctrl+-"),
                Item(L("實際大小"), delegate { SetZoom(1.0); }, Keys.Control | Keys.D0, "Ctrl+0"),
                new ToolStripSeparator(),
                Item(L("全螢幕"), delegate { SetFullScreen(!_fullScreen); }, Keys.F11, "F11")));
            _shortcuts[Keys.Control | Keys.Shift | Keys.Oemplus] = zoomIn; // 按不按 Shift 都能放大
            _shortcuts[Keys.F5] = reload;

            // 兩種文字並列，看不懂目前介面的人也找得到
            var languages = new List<ToolStripItem>();
            foreach (KeyValuePair<string, string> language in Language.All)
            {
                string to = language.Key;
                ToolStripMenuItem choice = Item(language.Value, delegate { AskWebForLanguage(to); });
                choice.Checked = to == Language.Current;
                languages.Add(choice);
            }
            menu.Items.Add(Menu("語言 Language", languages.ToArray()));
            menu.Items.Add(Menu(L("說明"), Item(L("關於知萃"), ShowAbout)));

            MainMenuStrip = menu;
            Controls.Add(menu);
        }

        private bool RunShortcut(Keys keys)
        {
            Action action;
            if (!_shortcuts.TryGetValue(keys, out action)) return false;
            BeginInvoke(action); // 等網頁元件的事件結束再執行，不然開啟對話框時畫面會卡住
            return true;
        }

        protected override bool ProcessCmdKey(ref Message message, Keys keys)
        {
            return RunShortcut(keys) || base.ProcessCmdKey(ref message, keys);
        }

        /// 由網頁來換，設定才會存進影片庫，還在傳檔時也會先詢問。
        private void AskWebForLanguage(string language)
        {
            if (_web.CoreWebView2 == null) return;
            _web.CoreWebView2.ExecuteScriptAsync(
                "window.dispatchEvent(new CustomEvent('set-language', { detail: '" + language + "' }))");
        }

        // ---------- 啟動 ----------

        private async Task StartAsync()
        {
            try
            {
                if (!await IsRunningAsync())
                {
                    if (!StartServer()) return;
                    // 第一次使用要建立資料夾與資料庫，給它一點時間。
                    bool up = false;
                    for (int i = 0; i < 480 && !_quitting; i++)
                    {
                        if (_server == null || _server.HasExited) return; // 錯誤訊息由 Exited 處理
                        if (await IsRunningAsync()) { up = true; break; }
                        await Task.Delay(250);
                    }
                    if (!up)
                    {
                        Fail(L("知萃沒有回應"), LogTail());
                        return;
                    }
                }
                await OpenWindowAsync();
            }
            catch (Exception ex)
            {
                Fail(L("知萃無法啟動"), ex.Message);
            }
        }

        private bool StartServer()
        {
            string bundledNode = Path.Combine(_root, "runtime", "node.exe");
            string node = File.Exists(bundledNode) ? bundledNode : FindOnPath("node.exe");
            if (node == null)
            {
                Fail(L("找不到 Node.js"), L("請重新安裝知萃。從原始碼執行時，請先安裝 Node.js 24 以上的版本。"));
                return false;
            }
            string script = Path.Combine(_root, "server", "index.mjs");
            if (!File.Exists(script))
            {
                Fail(L("找不到知萃的程式"), L("程式檔案不完整，請重新安裝知萃。"));
                return false;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(_logFile));
            Directory.CreateDirectory(_dataDir);
            lock (_logLock) File.WriteAllText(_logFile, string.Empty);

            var info = new ProcessStartInfo
            {
                FileName = node,
                Arguments = "\"" + script + "\"",
                WorkingDirectory = _root,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8,
            };
            info.EnvironmentVariables["SYNAPLEX_DATA"] = _dataDir;
            info.EnvironmentVariables["SYNAPLEX_PORT"] = Port.ToString();
            info.EnvironmentVariables["SYNAPLEX_CONTROL"] = "stdin";
            string runtime = Path.Combine(_root, "runtime");
            if (Directory.Exists(runtime))
            {
                info.EnvironmentVariables["SYNAPLEX_BIN_DIR"] = runtime;
                info.EnvironmentVariables["PATH"] = runtime + ";" + Environment.GetEnvironmentVariable("PATH");
            }

            _server = new Process { StartInfo = info, EnableRaisingEvents = true };
            _server.OutputDataReceived += delegate(object s, DataReceivedEventArgs e) { AppendLog(e.Data); };
            _server.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e) { AppendLog(e.Data); };
            _server.Exited += delegate
            {
                if (_quitting || !_ownsServer) return;
                BeginInvoke((Action)delegate { Fail(L("知萃停止執行了"), LogTail()); });
            };
            _ownsServer = true; // 要在啟動前設好：程式一啟動就結束時，才會顯示原因
            try
            {
                _server.Start();
            }
            catch (Exception ex)
            {
                _ownsServer = false;
                Fail(L("知萃無法啟動"), ex.Message);
                return false;
            }
            _server.BeginOutputReadLine();
            _server.BeginErrorReadLine();
            return true;
        }

        private async Task OpenWindowAsync()
        {
            try
            {
                string userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Synaplex", "WebView2");
                var options = new CoreWebView2EnvironmentOptions
                {
                    AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required",
                };
                var env = await CoreWebView2Environment.CreateAsync(null, userData, options);
                await _web.EnsureCoreWebView2Async(env);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                OfferBrowserFallback();
                return;
            }

            var core = _web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false; // 快捷鍵交給 App 的選單處理
            // 網頁元件不理會 window.print()，改成通知 App 來列印（和 macOS 版相同）。
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "window.print = () => window.chrome.webview.postMessage('print');");
            core.WebMessageReceived += delegate(object s, CoreWebView2WebMessageReceivedEventArgs e)
            {
                if (!IsSite(e.Source)) return;
                string message;
                try { message = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
                BeginInvoke((Action)delegate { OnMessage(message); });
            };
            core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e)
            {
                if (IsSite(e.Uri)) return;
                e.Cancel = true;
                if (IsWeb(e.Uri)) OpenExternal(e.Uri);
            };
            core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e)
            {
                e.Handled = true;
                if (IsSite(e.Uri)) _web.Source = new Uri(e.Uri);
                else if (IsWeb(e.Uri)) OpenExternal(e.Uri);
            };
            core.DownloadStarting += OnDownloadStarting;
            core.DocumentTitleChanged += delegate
            {
                if (!string.IsNullOrEmpty(core.DocumentTitle)) Text = core.DocumentTitle;
            };
            core.ContainsFullScreenElementChanged += delegate { SetFullScreen(core.ContainsFullScreenElement); };
            core.ProcessFailed += delegate(object s, CoreWebView2ProcessFailedEventArgs e)
            {
                // 其他輔助程序會自己恢復，不必打斷正在播放的影片
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) BeginInvoke((Action)_web.Reload);
                else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) BeginInvoke((Action)Lost);
            };
            _web.NavigationCompleted += delegate(object s, CoreWebView2NavigationCompletedEventArgs e)
            {
                if (!e.IsSuccess)
                {
                    BeginInvoke((Action)async delegate { await CheckLostAsync(); });
                    return;
                }
                _waiting.Visible = false;
                _web.Visible = true;
                _web.ZoomFactor = _zoom;
                _web.Focus();
            };
            _web.Source = new Uri(SiteUrl);
        }

        /// 網頁送來的通知。
        private void OnMessage(string message)
        {
            if (message == "print") PrintPage();
            else if (message == "install-update") InstallUpdate();
            else if (message != null && message.StartsWith("language:") && Language.Set(message.Substring(9)))
            {
                BuildMenu();
                SaveSettings();
            }
        }

        /// 改成下載或換頁時，載入也會算失敗；確定程式真的沒有回應才通知。
        private async Task CheckLostAsync()
        {
            for (int i = 0; i < 3; i++)
            {
                if (_quitting || await IsRunningAsync()) return;
                await Task.Delay(500);
            }
            Lost();
        }

        private void Lost() { Fail(L("知萃沒有回應"), L("程式可能已經停止，請重新打開知萃。")); }

        private void OfferBrowserFallback()
        {
            var answer = MessageBox.Show(this,
                L("這台電腦缺少 Microsoft Edge WebView2，知萃無法開啟自己的視窗。\n\n按「是」前往下載；按「否」先用瀏覽器開啟。"),
                L("知萃"), MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (answer == DialogResult.Yes)
            {
                OpenExternal("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
            }
            _browserFallback = true;
            _waitingLabel.Text = L("知萃已在瀏覽器開啟。關閉這個視窗會停止知萃。");
            OpenInBrowser();
        }

        // ---------- 與程式溝通 ----------

        private async Task<string> FetchAsync(string path)
        {
            try
            {
                return await Http.GetStringAsync(ApiUrl + "/" + path).ConfigureAwait(true);
            }
            catch
            {
                return null;
            }
        }

        private async Task<bool> IsRunningAsync()
        {
            string state = await FetchAsync("api/state");
            return state != null && state.Contains("\"mcp\"");
        }

        private async Task<bool> IsWorkingAsync()
        {
            string videos = await FetchAsync("api/videos");
            return videos != null
                && (videos.Contains("\"status\":\"queued\"") || videos.Contains("\"status\":\"running\""));
        }

        /// 還有檔案正在傳入時，網頁會攔下離開的動作；借用同一個判斷。網頁沒有回應時不能卡住結束。
        private async Task<bool> IsSendingAsync()
        {
            if (_browserFallback) return false;
            try
            {
                if (_web.CoreWebView2 == null) return false; // 瀏覽器程序已經停止時，連讀取都會出錯
                Task<string> check = _web.CoreWebView2.ExecuteScriptAsync(
                    "!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))");
                Task done = await Task.WhenAny(check, Task.Delay(1000));
                return done == check && check.Result == "true";
            }
            catch
            {
                return false;
            }
        }

        // ---------- 結束 ----------

        private async void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            SaveSettings();
            if (_closeApproved) return;
            if (e.CloseReason == CloseReason.WindowsShutDown) { _quitting = true; return; } // 電腦要關機，不能擋住它
            e.Cancel = true;
            if (_closing) return; // 已經在詢問或收尾
            _closing = true;
            if ((await IsSendingAsync() && !Ask(L("還有檔案正在傳入"), L("現在結束的話，還沒傳完的檔案要重新放入。仍要結束嗎？")))
                || (_ownsServer && await IsWorkingAsync() && !Ask(L("還有影片正在處理"), L("現在結束的話會先停下來，下次可以從中斷處繼續。仍要結束嗎？"))))
            {
                _closing = false;
                _setup = null;
                return;
            }
            _quitting = true;
            await Task.Run((Action)StopServer);
            if (_setup != null) OpenSetup();
            _closeApproved = true;
            Close();
        }

        /// 新版由程式下載並核對過（server/releases.mjs）。先正常結束知萃，再打開安裝程式。
        private void InstallUpdate()
        {
            string setup = Path.Combine(_dataDir, "update", "Synaplex-Setup.exe");
            if (!File.Exists(setup)) return;
            _setup = setup;
            Close();
        }

        private void OpenSetup()
        {
            Program.ReleaseInstance();
            try { Process.Start(new ProcessStartInfo(_setup, "/UPDATE") { UseShellExecute = true }); }
            catch (Exception ex) { MessageBox.Show(this, ex.Message, L("安裝程式無法開啟"), MessageBoxButtons.OK, MessageBoxIcon.Error); }
        }

        private void StopServer()
        {
            if (!_ownsServer || _server == null) return;
            try
            {
                if (!_server.HasExited)
                {
                    // Windows 沒有 SIGTERM：寫一行 shutdown，伺服器會走正常收尾流程。
                    _server.StandardInput.WriteLine("shutdown");
                    _server.StandardInput.Flush();
                    if (!_server.WaitForExit(6000)) _server.Kill();
                }
            }
            catch
            {
                try { if (!_server.HasExited) _server.Kill(); } catch { /* 已經結束 */ }
            }
        }

        // ---------- 視窗動作 ----------

        private void ShowWindow()
        {
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Show();
            Activate();
            BringToFront();
        }

        private async Task ReloadAsync()
        {
            if (_browserFallback || _web.CoreWebView2 == null) return;
            if (await IsSendingAsync()
                && !Ask(L("還有檔案正在傳入"), L("重新載入的話，還沒傳完的檔案要重新放入。仍要重新載入嗎？")))
            {
                return;
            }
            _web.Reload();
        }

        private void SetZoom(double zoom)
        {
            _zoom = Math.Min(2.0, Math.Max(0.5, Math.Round(zoom * 10) / 10));
            if (_web.CoreWebView2 != null) _web.ZoomFactor = _zoom;
            SaveSettings();
        }

        private void SetFullScreen(bool full)
        {
            if (full == _fullScreen) return;
            _fullScreen = full;
            if (full)
            {
                _restoreBounds = Bounds;
                _restoreState = WindowState;
                if (MainMenuStrip != null) MainMenuStrip.Visible = false;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal;
                Bounds = Screen.FromControl(this).Bounds;
            }
            else
            {
                if (MainMenuStrip != null) MainMenuStrip.Visible = true;
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = _restoreState;
                if (_restoreState == FormWindowState.Normal) Bounds = _restoreBounds;
            }
        }

        private void PrintPage()
        {
            if (_web.CoreWebView2 != null)
            {
                _web.CoreWebView2.ShowPrintUI(CoreWebView2PrintDialogKind.Browser);
            }
        }

        private void OpenInBrowser()
        {
            string url = _web.Source != null && IsSite(_web.Source.ToString()) ? _web.Source.ToString() : SiteUrl;
            OpenExternal(url);
        }

        private void OnDownloadStarting(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            e.Handled = true;
            // 等事件結束再開啟存檔視窗，不然網頁元件會卡住。
            CoreWebView2Deferral deferral = e.GetDeferral();
            BeginInvoke((Action)delegate { using (deferral) ChooseDestination(e); });
        }

        private void ChooseDestination(CoreWebView2DownloadStartingEventArgs e)
        {
            string suggested = Path.GetFileName(e.ResultFilePath);
            string ext = Path.GetExtension(suggested).TrimStart('.');
            using (var dialog = new SaveFileDialog
            {
                FileName = suggested,
                Title = L("儲存檔案"),
                DefaultExt = ext,
                Filter = (ext.Length > 0 ? ext.ToUpperInvariant() + " (*." + ext + ")|*." + ext + "|" : "") + L("所有檔案") + " (*.*)|*.*",
            })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) { e.Cancel = true; return; }
                e.ResultFilePath = dialog.FileName;
            }
            CoreWebView2DownloadOperation save = e.DownloadOperation;
            save.StateChanged += delegate
            {
                if (save.State != CoreWebView2DownloadState.Interrupted) return;
                BeginInvoke((Action)delegate
                {
                    MessageBox.Show(this, L("請換一個位置再試一次。"), L("無法存檔"), MessageBoxButtons.OK, MessageBoxIcon.Warning);
                });
            };
        }

        // ---------- 小工具 ----------

        private static bool IsSite(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri)
                && uri.Scheme == "http" && (uri.Host == "localhost" || uri.Host == "127.0.0.1")
                && uri.Port == Port;
        }

        private static bool IsWeb(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri)
                && (uri.Scheme == "http" || uri.Scheme == "https");
        }

        private static void OpenExternal(string url)
        {
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
            catch { /* 沒有預設瀏覽器時不另外報錯 */ }
        }

        private static void OpenFolder(string folder)
        {
            try
            {
                Directory.CreateDirectory(folder);
                Process.Start(new ProcessStartInfo("explorer.exe", "\"" + folder + "\"") { UseShellExecute = true });
            }
            catch { /* 資料夾打不開時不另外報錯 */ }
        }

        private void OpenLog()
        {
            try
            {
                if (File.Exists(_logFile)) Process.Start(new ProcessStartInfo(_logFile) { UseShellExecute = true });
                else OpenFolder(Path.GetDirectoryName(_logFile));
            }
            catch { /* 紀錄檔打不開時不另外報錯 */ }
        }

        /// 預設是「取消」，不小心按到 Enter 時不會中斷正在做的事。
        private bool Ask(string title, string text)
        {
            return MessageBox.Show(this, text, title, MessageBoxButtons.OKCancel,
                MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.OK;
        }

        private void Fail(string title, string text)
        {
            if (_quitting) return;
            _quitting = true;
            MessageBox.Show(this, text, title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            StopServer();
            _closeApproved = true;
            Close();
        }

        private void ShowAbout()
        {
            string version = Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
            MessageBox.Show(this,
                "知萃 Synaplex " + version + "\n\n" + L("把長影片變成可以閱讀、搜尋與提問的逐字稿。")
                + "\n" + string.Format(L("影片庫：{0}"), _dataDir),
                L("關於知萃"), MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        private void AppendLog(string line)
        {
            if (line == null) return;
            lock (_logLock)
            {
                try { File.AppendAllText(_logFile, line + Environment.NewLine, Encoding.UTF8); }
                catch { /* 紀錄寫不進去不影響程式 */ }
            }
        }

        private string LogTail()
        {
            try
            {
                string[] lines = File.ReadAllLines(_logFile, Encoding.UTF8);
                int from = Math.Max(0, lines.Length - 4);
                string tail = string.Join("\n", lines, from, lines.Length - from).Trim();
                if (tail.Length > 0) return tail;
            }
            catch { /* 讀不到紀錄就用預設訊息 */ }
            return string.Format(L("請再打開一次。若仍無法啟動，紀錄檔在「{0}」。"), _logFile);
        }

        private static string FindRoot()
        {
            // 安裝版：exe 和 server/ 在同一層。從原始碼建置執行時，往上找專案根目錄。
            string dir = AppDomain.CurrentDomain.BaseDirectory;
            for (int i = 0; i < 6 && dir != null; i++)
            {
                if (File.Exists(Path.Combine(dir, "server", "index.mjs"))) return dir.TrimEnd('\\');
                dir = Path.GetDirectoryName(dir.TrimEnd('\\'));
            }
            return AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        }

        private static string FindOnPath(string name)
        {
            string path = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
            foreach (string dir in path.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                string candidate = Path.Combine(dir.Trim(), name);
                if (File.Exists(candidate)) return candidate;
            }
            return null;
        }

        // ---------- 視窗狀態 ----------

        private void LoadSettings()
        {
            try
            {
                if (!File.Exists(_settingsFile)) return;
                var values = new Dictionary<string, string>();
                foreach (string line in File.ReadAllLines(_settingsFile))
                {
                    int eq = line.IndexOf('=');
                    if (eq > 0) values[line.Substring(0, eq)] = line.Substring(eq + 1);
                }
                Language.Set(Get(values, "lang"));
                int x, y, w, h;
                double zoom;
                if (int.TryParse(Get(values, "x"), out x) && int.TryParse(Get(values, "y"), out y)
                    && int.TryParse(Get(values, "w"), out w) && int.TryParse(Get(values, "h"), out h)
                    && w >= MinimumSize.Width && h >= MinimumSize.Height)
                {
                    var bounds = new Rectangle(x, y, w, h);
                    foreach (Screen screen in Screen.AllScreens)
                    {
                        if (screen.WorkingArea.IntersectsWith(bounds))
                        {
                            StartPosition = FormStartPosition.Manual;
                            Bounds = bounds;
                            break;
                        }
                    }
                }
                if (Get(values, "max") == "1") WindowState = FormWindowState.Maximized;
                if (double.TryParse(Get(values, "zoom"),
                        System.Globalization.NumberStyles.Float,
                        System.Globalization.CultureInfo.InvariantCulture, out zoom)
                    && zoom >= 0.5 && zoom <= 2.0)
                {
                    _zoom = zoom;
                }
            }
            catch { /* 設定壞掉就用預設值 */ }
        }

        private static string Get(Dictionary<string, string> values, string key)
        {
            string value;
            return values.TryGetValue(key, out value) ? value : null;
        }

        private void SaveSettings()
        {
            try
            {
                Rectangle bounds = _fullScreen ? _restoreBounds : WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                bool maximized = (_fullScreen ? _restoreState : WindowState) == FormWindowState.Maximized;
                Directory.CreateDirectory(Path.GetDirectoryName(_settingsFile));
                File.WriteAllText(_settingsFile, string.Join("\n", new[]
                {
                    "x=" + bounds.X,
                    "y=" + bounds.Y,
                    "w=" + bounds.Width,
                    "h=" + bounds.Height,
                    "max=" + (maximized ? "1" : "0"),
                    "lang=" + Language.Current,
                    "zoom=" + _zoom.ToString(System.Globalization.CultureInfo.InvariantCulture),
                }));
            }
            catch { /* 存不起來不影響使用 */ }
        }
    }
}
