using System.Text.Json;

namespace shuttle;

/// <summary>
/// 画面から変更した設定の保存先。%LOCALAPPDATA%\shuttle\settings.jsonに保存する(PodAssignmentsのpods.jsonと同じ場所)。
/// </summary>
public static class ShuttleSettings
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public static string FilePath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "shuttle", "settings.json");

    sealed record Entry(string? MantleUrl);

    /// <summary>保存したmantleのベースURLを読む。ファイルがない・壊れている・URLとして不正なときはnull(ログに出す)</summary>
    public static Uri? LoadMantleUrl()
    {
        try
        {
            if (!File.Exists(FilePath)) return null;
            var entry = JsonSerializer.Deserialize<Entry>(File.ReadAllText(FilePath), Json);
            return entry?.MantleUrl is { } url ? ShuttleOptions.ParseMantleUrl(url) : null;
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            Log.Error($"設定を読めませんでした: {FilePath}", ex);
            return null;
        }
    }

    public static void SaveMantleUrl(Uri url)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        File.WriteAllText(FilePath, JsonSerializer.Serialize(new Entry(url.ToString()), Json));
    }
}
