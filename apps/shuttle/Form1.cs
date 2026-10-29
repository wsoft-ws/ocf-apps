using shuttle.DebugViews;
using shuttle.Emulation;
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
        readonly DebugTools? tools;
        AimDebugForm? aimDebugForm;
        ButtonDebugForm? buttonDebugForm;
        EmulatorForm? emulatorForm;

        // デザイナー用
        public Form1()
        {
            InitializeComponent();
            Log.Written += OnLogWritten;
        }

        public Form1(UnityTcpServer tcp, DebugTools tools) : this()
        {
            this.tcp = tcp;
            this.tools = tools;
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
                    MessageBox.Show(this, "mantleから予約を取得できませんでした。ログを確認してください", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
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
            base.OnFormClosing(e);
        }
    }
}
