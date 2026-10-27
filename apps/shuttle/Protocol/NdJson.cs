using System.Text.Json;

namespace shuttle.Protocol;

/// <summary>
/// Unityとの通信(TCP/UDP共通)はND-JSON。1メッセージ=1行のJSON。
/// </summary>
public static class NdJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    /// <summary>末尾に改行を付けたUTF-8のJSONを返す</summary>
    public static byte[] Serialize<T>(T message)
    {
        var json = JsonSerializer.SerializeToUtf8Bytes(message, Options);
        var line = new byte[json.Length + 1];
        json.CopyTo(line, 0);
        line[^1] = (byte)'\n';
        return line;
    }
}
