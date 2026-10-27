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
}
