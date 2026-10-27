using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace shuttle.Emulation;

/// <param name="PodId">PodID</param>
/// <param name="Warhead">ユーザーの特殊弾頭ID。nullならユーザー未登録のPod</param>
public sealed record EmulatedPod(long PodId, short? Warhead);

/// <summary>
/// mantleのエミュレーター。MantleClientのHttpClientに挟み、Enabledの間は本物のmantleへ送らずにここで応答する。
/// 予約(=セッション)はどのIDを問い合わせられても、Podsの構成で返す。
/// </summary>
public sealed partial class MantleEmulator() : DelegatingHandler(new HttpClientHandler())
{
    static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    readonly Lock gate = new();
    IReadOnlyList<EmulatedPod> pods = [];

    /// <summary>trueの間は本物のmantleへ送らず、エミュレーターが応答する</summary>
    public bool Enabled { get; set; }

    /// <summary>trueならすべてのリクエストに500を返す(mantleの障害を試す)</summary>
    public bool Fail { get; set; }

    /// <summary>予約の参加者として返すPodの構成</summary>
    public IReadOnlyList<EmulatedPod> Pods
    {
        get { lock (gate) return pods; }
        set { lock (gate) pods = value; }
    }

    /// <summary>エミュレーターが受けたリクエストと返した応答(1行)。任意のスレッドから呼ばれる</summary>
    public event Action<string>? Handled;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        if (!Enabled) return await base.SendAsync(request, ct);

        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
        var (status, json) = Respond(request.Method, request.RequestUri!.AbsolutePath, body);
        Handled?.Invoke($"{request.Method} {request.RequestUri.AbsolutePath} {body} -> {(int)status} {json}".Replace("  ", " "));
        return new HttpResponseMessage(status)
        {
            RequestMessage = request,
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
    }

    (HttpStatusCode Status, string Json) Respond(HttpMethod method, string path, string body)
    {
        if (Fail) return (HttpStatusCode.InternalServerError, """{"error":"emulated failure"}""");

        var match = ReservationPath().Match(path);
        if (!match.Success) return (HttpStatusCode.NotFound, """{"error":"not found (emulator)"}""");
        var id = long.Parse(match.Groups[1].Value);

        if (method == HttpMethod.Get) return (HttpStatusCode.OK, JsonSerializer.Serialize(Reservation(id, "ready"), Json));
        if (method == HttpMethod.Patch)
        {
            var state = JsonDocument.Parse(body).RootElement.TryGetProperty("state", out var s) ? s.GetString() : null;
            return (HttpStatusCode.OK, JsonSerializer.Serialize(new { id, state }, Json));
        }
        return (HttpStatusCode.MethodNotAllowed, """{"error":"method not allowed (emulator)"}""");
    }

    // mantleのGET /api/reservations/{id}と同じ形(shuttleが使う項目のみ)
    object Reservation(long id, string state) => new
    {
        id,
        state,
        attendees = Pods.Select((pod, i) => new
        {
            id = id * 10 + i + 1,
            reservation_id = id,
            pod_id = pod.PodId,
            user = pod.Warhead is { } warhead ? new { id = 1000 + i, nickname = $"emulated{i + 1}", warhead } : null,
        }),
    };

    // MANTLE_URLにパスが付いていても(mccのnginx経由など)一致するよう、末尾で判定する
    [GeneratedRegex(@"/api/reservations/(\d+)$")]
    private static partial Regex ReservationPath();
}
