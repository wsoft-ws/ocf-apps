using System.Text.Json;
using System.Text.RegularExpressions;

namespace shuttle.Pods;

/// <param name="Device">WiiリモコンのMACアドレスか仮想デバイスのID(NormalizeDeviceでそろえたもの)</param>
/// <param name="CenterOnly">trueなら左右の画面へ移らず、常に中央の画面を狙っているものとして扱う</param>
/// <param name="RumbleSuppressThreshold">
/// shot時の振動で照準がわずかに動いてしまうのを抑える、無視する移動量(画面の0~1、片方の軸ごと)。0で無効
/// </param>
public sealed record PodAssignment(string Device, long PodId, bool CenterOnly = false, double RumbleSuppressThreshold = 0.01);

/// <summary>
/// デバイス(WiiリモコンのMACアドレスか仮想デバイス)とPodIDの対応。画面から設定し、%LOCALAPPDATA%\shuttle\pods.jsonに保存する。
/// 1つも設定がなければ、従来どおり検出順のWiiリモコンにPOD_IDSを割り当てる。
/// </summary>
public static partial class PodAssignments
{
    const string VirtualPrefix = "virtual-";

    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public static string FilePath { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "shuttle", "pods.json");

    // 保存形式。以前はMACアドレスしかなかったので"mac"として保存していた
    sealed record Entry(string? Device, string? Mac, long PodId, bool CenterOnly = false, double RumbleSuppressThreshold = 0.01);

    /// <summary>保存した対応を読む。ファイルがない・壊れているときは空(ログに出す)</summary>
    public static IReadOnlyList<PodAssignment> Load()
    {
        try
        {
            if (!File.Exists(FilePath)) return [];
            var loaded = JsonSerializer.Deserialize<List<Entry>>(File.ReadAllText(FilePath), Json) ?? [];
            return loaded
                .Select(e => NormalizeDevice(e.Device ?? e.Mac) is { } device
                    ? new PodAssignment(device, e.PodId, e.CenterOnly, e.RumbleSuppressThreshold) : null)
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

    /// <summary>MACアドレスなら"00:1F:32:AB:CD:EF"、仮想デバイスなら"virtual-1"の形にそろえる。どちらでもなければnull</summary>
    public static string? NormalizeDevice(string? text) =>
        text is not null && VirtualId().Match(text.Trim()) is { Success: true } m
            ? VirtualPrefix + int.Parse(m.Groups[1].Value)
            : NormalizeMac(text);

    public static bool IsVirtual(string device) => device.StartsWith(VirtualPrefix, StringComparison.Ordinal);

    /// <summary>まだ使われていない番号の仮想デバイスのID</summary>
    public static string NextVirtual(IEnumerable<string> devices)
    {
        var used = devices.Where(IsVirtual).Select(d => int.Parse(d[VirtualPrefix.Length..])).ToHashSet();
        var n = 1;
        while (used.Contains(n)) n++;
        return VirtualPrefix + n;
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

    [GeneratedRegex(@"^(?:virtual|仮想)[-: ]?(\d{1,4})$", RegexOptions.IgnoreCase)]
    private static partial Regex VirtualId();
}
