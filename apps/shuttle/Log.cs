using System.Diagnostics;

namespace shuttle;

/// <summary>
/// 画面にログを流すための最小限のロガー。Writtenは任意のスレッドから呼ばれる。
/// </summary>
public static class Log
{
    public static event Action<string>? Written;

    public static void Info(string message) => Write("INFO", message);

    public static void Error(string message, Exception? ex = null) =>
        Write("ERROR", ex is null ? message : $"{message}: {ex.Message}");

    static void Write(string level, string message)
    {
        var line = $"{DateTime.Now:HH:mm:ss.fff} [{level}] {message}";
        Debug.WriteLine(line);
        Written?.Invoke(line);
    }

    /// <summary>
    /// Consoleへの出力をこのログに流すTextWriterを返す。
    /// WiimoteApiはエラーや警告をConsoleに書くが、WinFormsアプリにはコンソールがなく捨てられてしまうため。
    /// </summary>
    public static TextWriter CreateConsoleWriter(string source) => TextWriter.Synchronized(new LineWriter(source));

    sealed class LineWriter(string source) : TextWriter
    {
        readonly System.Text.StringBuilder line = new();

        public override System.Text.Encoding Encoding => System.Text.Encoding.UTF8;

        public override void Write(char value)
        {
            if (value == '\n')
            {
                Info($"[{source}] {line.ToString().TrimEnd('\r')}");
                line.Clear();
            }
            else
            {
                line.Append(value);
            }
        }
    }
}
