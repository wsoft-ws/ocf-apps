using System.Text.Json.Serialization;

namespace shuttle.Protocol;

public static class MessageType
{
    // Unity→Shuttle (TCP)
    public const string SessionReady = "session_ready";
    public const string SessionEnd = "session_end";
    public const string Elementario = "elementario";    // ゲーム中の特殊弾頭の変更。返信はしない

    // Shuttle→Unity (TCP)
    public const string SessionPrepare = "session_prepare";
    public const string SessionEndAck = "session_end_ack";

    // Shuttle→Unity (UDP)
    public const string Aim = "aim";
    public const string Shot = "shot";
}

// System.Windows.Forms.Screenと衝突しないようにScreenNameにしている
public static class ScreenName
{
    public const string Left = "left";
    public const string Center = "center";
    public const string Right = "right";
}

/// <summary>
/// Unity→Shuttleの全メッセージ共通の受信用型。typeによって使う項目が変わる。
/// </summary>
public sealed record UnityInbound(
    string Type,
    long Sid,
    bool Success,                       // session_ready
    string? Reason,                     // session_end: completed|error
    IReadOnlyList<PodResult>? Pods,     // session_end
    long? PodId = null,                 // elementario
    int? WarheadId = null,              // elementario: 変更後の特殊弾頭のID
    int? UdpPort = null);               // session_ready: Unityがaim/shotの受信に使うUDPポート(自動割当)

public sealed record PodResult(
    long PodId,
    long Score,
    int ShotsFired,
    int ShotsHit,
    IReadOnlyList<HitCount>? Hits);

public sealed record HitCount(string Kind, int Count);

/// <summary>shuttleの画面でセッションを始めたときに送る。Unityはsession_readyを返す</summary>
/// <param name="Success">常にtrue。mantleへの問い合わせに失敗したときは送らないが、Unity側の互換のため項目は残している</param>
public sealed record SessionPrepare(long Sid, IReadOnlyList<PreparedPod> Pods, bool Success = true)
{
    [JsonPropertyOrder(-1)] public string Type => MessageType.SessionPrepare;
}

/// <param name="Id">PodID</param>
/// <param name="WarheadId">装填する特殊弾頭のID</param>
public sealed record PreparedPod(long Id, int WarheadId);

public sealed record SessionEndAck(long Sid, bool Success)
{
    [JsonPropertyOrder(-1)] public string Type => MessageType.SessionEndAck;
}

/// <param name="Seq">Podごとのシーケンス番号(数字が大きいほうを信頼)</param>
/// <param name="Valid">Wiiリモコンが異常なときはfalse。falseなら座標は無視してよい</param>
public sealed record AimMessage(long Sid, long PodId, long Seq, bool Valid, double X, double Y, string Screen)
{
    [JsonPropertyOrder(-1)] public string Type => MessageType.Aim;
}

/// <param name="ShotId">発射識別ID</param>
/// <param name="WarheadId">撃ったときに装填していた特殊弾頭のID(session_prepareで渡したもの、elementarioで変わる)</param>
public sealed record ShotMessage(long Sid, long PodId, long Seq, long ShotId, int WarheadId, bool Valid, double X, double Y, string Screen)
{
    [JsonPropertyOrder(-1)] public string Type => MessageType.Shot;
}
