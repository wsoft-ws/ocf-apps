using shuttle.DebugViews;
using shuttle.Pods;

namespace shuttle
{
    public partial class Form1 : Form
    {
        readonly WiimoteHub? wiimotes;
        AimDebugForm? aimDebugForm;
        ButtonDebugForm? buttonDebugForm;

        // デザイナー用
        public Form1()
        {
            InitializeComponent();
            Log.Written += OnLogWritten;
        }

        public Form1(WiimoteHub wiimotes) : this()
        {
            this.wiimotes = wiimotes;
        }

        // Log.Writtenは任意のスレッドから呼ばれるのでUIスレッドに移す
        void OnLogWritten(string line)
        {
            if (!IsHandleCreated || IsDisposed) return;
            BeginInvoke(() => logTextBox.AppendText(line + Environment.NewLine));
        }

        void aimDebugMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref aimDebugForm, statuses => new AimDebugForm(statuses));

        void buttonDebugMenuItem_Click(object? sender, EventArgs e) =>
            ShowDebugForm(ref buttonDebugForm, statuses => new ButtonDebugForm(statuses));

        // 同じデバッグ画面は1つだけ開き、開いていれば前面に出す
        void ShowDebugForm<T>(ref T? form, Func<Func<IReadOnlyList<PodStatus>>, T> create) where T : Form
        {
            if (wiimotes is null) return;
            if (form is { IsDisposed: false })
            {
                form.Activate();
                return;
            }
            var hub = wiimotes;
            form = create(() => hub.Statuses);
            form.Show();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            Log.Written -= OnLogWritten;
            base.OnFormClosing(e);
        }
    }
}
