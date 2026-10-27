using shuttle.DebugViews;
using shuttle.Emulation;
using shuttle.Pods;
using shuttle.Session;

namespace shuttle
{
    /// <summary>デバッグ画面を開くのに必要なもの</summary>
    public sealed record DebugTools(WiimoteHub Wiimotes, SessionManager Session, MantleEmulator Mantle, UnityEmulator Unity);

    public partial class Form1 : Form
    {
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

        public Form1(DebugTools tools) : this()
        {
            this.tools = tools;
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
