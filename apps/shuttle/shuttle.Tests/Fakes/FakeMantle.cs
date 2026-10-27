using System.Net;
using System.Text;
using shuttle.Mantle;

namespace shuttle.Tests.Fakes;

/// <summary>
/// mantleの代わりにリクエストを記録し、Respondで決めたレスポンスを返すHttpMessageHandler。
/// </summary>
sealed class FakeMantle : HttpMessageHandler
{
    public const string Reservation12 = """
        {
          "id": 12, "visit_at": "2026-10-28T10:00:00Z", "issued_at": "2026-10-28T09:00:00Z", "issuer": "mcc", "state": "ready",
          "attendees": [
            { "id": 121, "reservation_id": 12, "nickname": "a", "user_id": 5, "pod_id": 14, "score": 0, "shots_fired": 0, "shots_hit": 0, "hits": {},
              "user": { "id": 5, "nickname": "alice", "high_score": "1200", "ranked": true, "warhead": 2, "icon": 1, "friend_code": "ABCD" } },
            { "id": 122, "reservation_id": 12, "pod_id": 15, "score": 0, "shots_fired": 0, "shots_hit": 0, "hits": {} },
            { "id": 123, "reservation_id": 12, "score": 0, "shots_fired": 0, "shots_hit": 0, "hits": {} }
          ]
        }
        """;

    readonly List<RecordedRequest> requests = [];

    public IReadOnlyList<RecordedRequest> Requests
    {
        get { lock (requests) return [.. requests]; }
    }

    /// <summary>デフォルトはGETで予約12を、それ以外で空のオブジェクトを返す</summary>
    public Func<RecordedRequest, HttpResponseMessage> Respond { get; set; } = req =>
        req.Method == HttpMethod.Get ? Json(HttpStatusCode.OK, Reservation12) : Json(HttpStatusCode.OK, "{}");

    public MantleClient CreateClient() => new(new HttpClient(this) { BaseAddress = new Uri("http://mantle.test/") });

    public static HttpResponseMessage Json(HttpStatusCode status, string json) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
        var recorded = new RecordedRequest(request.Method, request.RequestUri!.AbsolutePath, body);
        lock (requests) requests.Add(recorded);
        return Respond(recorded);
    }
}

sealed record RecordedRequest(HttpMethod Method, string Path, string Body);
