namespace shuttle
{
    public partial class Form1 : Form
    {
        public Form1()
        {
            InitializeComponent();
            Log.Written += OnLogWritten;
        }

        // Log.Writtenは任意のスレッドから呼ばれるのでUIスレッドに移す
        void OnLogWritten(string line)
        {
            if (!IsHandleCreated || IsDisposed) return;
            BeginInvoke(() => logTextBox.AppendText(line + Environment.NewLine));
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            Log.Written -= OnLogWritten;
            base.OnFormClosing(e);
        }
    }
}
