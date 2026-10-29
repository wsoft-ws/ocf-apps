using System.Text.Json;

namespace shuttle.Pods;

/// <param name="Mac">WiiリモコンのMACアドレス(NormalizeMacでそろえたもの)</param>
public sealed record PodAssignment(string Mac, long PodId);

/// <summary>
/// WiiリモコンのMACアドレスとPodIDの対応。画面から設定し、%LOCALAPPDATA%\shuttle\pods.jsonに保存する。
/// 1つも設定がなければ、従来どおり検出順のWiiリモコンにPOD_IDSを割り当てる。
/// </summary>
public static class PodAssignments
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public static string FilePath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "shuttle", "pods.json");

    /// <summary>保存した対応を読む。ファイルがない・壊れているときは空(ログに出す)</summary>
    public static IReadOnlyList<PodAssignment> Load()
    {
        try
        {
            if (!File.Exists(FilePath)) return [];
            var loaded = JsonSerializer.Deserialize<List<PodAssignment>>(File.ReadAllText(FilePath), Json) ?? [];
            return loaded
                .Select(a => NormalizeMac(a.Mac) is { } mac ? a with { Mac = mac } : null)
                .OfType<PodAssignment>()
                .ToList();
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            Log.Error($"Podの割り当てを読めませんでした: {FilePath}", ex);
            return [];
        }
    }

    public static void Save(IReadOnlyList<PodAssignment> assignments)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        File.WriteAllText(FilePath, JsonSerializer.Serialize(assignments, Json));
    }

    /// <summary>
    /// MACアドレスを"00:1F:32:AB:CD:EF"の形にそろえる。区切りは:、-、なしのどれでもよい。12桁の16進数でなければnull。
    /// hidapiのシリアル番号(Windowsでは区切りなしのMACアドレス)もこれで変換する
    /// </summary>
    public static string? NormalizeMac(string? text)
    {
        if (text is null) return null;
        var hex = new string(text.Where(c => c is not (':' or '-' or ' ')).ToArray()).ToUpperInvariant();
        if (hex.Length != 12 || !hex.All(Uri.IsHexDigit)) return null;
        return string.Join(':', Enumerable.Range(0, 6).Select(i => hex.Substring(i * 2, 2)));
    }
}
