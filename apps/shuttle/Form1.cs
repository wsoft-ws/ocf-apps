using shuttle.DebugViews;
using shuttle.Emulation;
using shuttle.Mantle;
using shuttle.Pods;
using shuttle.Session;
using shuttle.Unity;

namespace shuttle
{
    /// <summary>デバッグ画面を開くのに必要なもの</summary>
    public sealed record DebugTools(WiimoteHub Wiimotes, SessionManager Session, MantleEmulator Mantle, UnityEmulator Unity);

    public partial class Form1 : Form
    {
        readonly UnityTcpServer? tcp;
        readonly MantleClient? mantle;
        readonly DebugTools? tools;
        AimDebugForm? aimDebugForm;
        ButtonDebugForm? buttonDebugForm;
        EmulatorForm? emulatorForm;
        PodAssignmentForm? podAssignmentForm;
        VirtualPodForm? virtualPodForm;

        // デザイナー用
        public Form1()
        {
            InitializeComponent();
            Log.Written += OnLogWritten;
        }

        public Form1(UnityTcpServer tcp, MantleClient mantle, DebugTools tools) : this()
        {
            this.tcp = tcp;
            this.mantle = mantle;
            this.tools = tools;
            mantleUrlInput.Text = mantle.BaseUrl.ToString();
            tools.Wiimotes.VirtualPodsChanged += OnVirtualPodsChanged;
        }

        // 仮想デバイスをPodに割り当てたら、操作画面を開く(ポーリングスレッドから呼ばれるのでUIスレッドに移す)
        void OnVirtualPodsChanged()
        {
            if (!IsHandleCreated || IsDisposed || tools is null) return;
            BeginInvoke(() =>
            {
                if (tools.Wiimotes.VirtualPods.Count > 0 && virtualPodForm is not { IsDisposed: false })
                    virtualPodMenuItem_Click(this, EventArgs.Empty);
            });
        }

        // 入力したURLを次のmantleへのリクエストから使い、設定ファイルに保存する(MANTLE_URL環境変数があれば次回起動時はそちらが優先される)
        void applyMantleUrlButton_Click(object? sender, EventArgs e)
        {
            if (mantle is null) return;
            if (ShuttleOptions.ParseMantleUrl(mantleUrlInput.Text) is not { } url)
            {
                MessageBox.Show(this, "http:// または https:// で始まるURLを入力してください", Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            mantle.BaseUrl = url;
            mantleUrlInput.Text = url.ToString();
            ShuttleSettings.SaveMantleUrl(url);
            Log.Info($"mantle: {url}");
        }

        void mantleUrlInput_KeyDown(object? sender, KeyEventArgs e)
        {
            if (e.KeyCode != Keys.Enter) return;
            e.SuppressKeyPress = true;
            applyMantleUrlButton_Click(sender, e);
        }

        // 指定したセッションIDで、接続中のUnityにsession_prepareを送って始める
        async void startButton_Click(object? sender, EventArgs e)
        {
            if (tcp is null || tools is null) return;
            if (tcp.Current is not { } unity)
            {
                MessageBox.Show(this, "Unityが接続されていません", Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            startButton.Enabled = false;
            try
            {
                if (!await tools.Session.StartAsync((long)sessionIdInput.Value, unity))
                    MessageBox.Show(this, "セッションを準備できませんでした。予約の取得結果と参加者のPod割り当てをログで確認してください", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            catch (Exception ex)
            {
                Log.Error("セッションの開始に失敗しました", ex);
                MessageBox.Show(this, $"セッションの開始に失敗しました: {ex.Message}", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                startButton.Enabled = true;
            }
        }

        // Log.Writtenは任意のスレッドから呼ばれるのでUIスレッドに移す
        void OnLogWritten(string line)
        {
            if (!IsHandleCreated || IsDisposed) return;
            BeginInvoke(() => logTextBox.AppendText(line + Environment.NewLine));
        }

        void podAssignmentMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref podAssignmentForm, t => new PodAssignmentForm(t.Wiimotes));

        void virtualPodMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref virtualPodForm, t => new VirtualPodForm(t.Wiimotes));

        void aimDebugMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref aimDebugForm, t => new AimDebugForm(() => t.Wiimotes.Statuses));

        void buttonDebugMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref buttonDebugForm, t => new ButtonDebugForm(() => t.Wiimotes.Statuses));

        void emulatorMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref emulatorForm, t => new EmulatorForm(t.Session, t.Mantle, t.Unity));

        // 同じデバッグ画面は1つだけ開き、開いていれば前面に出す
        void ShowDebugForm<T>(ref T? form, Func<DebugTools, T> create) where T : Form
        {
            if (tools is null) return;
            if (form is { IsDisposed: false })
            {
                form.Activate();
                return;
            }
            form = create(tools);
            form.Show();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            Log.Written -= OnLogWritten;
            if (tools is not null) tools.Wiimotes.VirtualPodsChanged -= OnVirtualPodsChanged;
            base.OnFormClosing(e);
        }
    }
}
