using System.Net.Http.Json;
using System.Text.Json;

namespace shuttle.Mantle;

/// <summary>
/// mantleのHTTP APIクライアント。
/// HttpClient.BaseAddressは最初のリクエスト後に変えられないので、画面から変更できるようベースURLはここで持つ。
/// </summary>
public sealed class MantleClient(HttpClient http, Uri baseUrl)
{
    /// <summary>mantleのベースURL(末尾は/)。次のリクエストから使われる</summary>
    public Uri BaseUrl { get; set; } = baseUrl;

    Uri Url(string path) => new(BaseUrl, path);

    static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    /// <summary>予約(=セッション)を参加者・ユーザー込みで取得する</summary>
    public async Task<Reservation> GetReservationAsync(long id, CancellationToken ct = default)
    {
        using var res = await http.GetAsync(Url($"api/reservations/{id}"), ct);
        await EnsureSuccessAsync(res, ct);
        return await res.Content.ReadFromJsonAsync<Reservation>(JsonOptions, ct)
            ?? throw new MantleException($"reservation {id}: empty response");
    }

    /// <summary>予約の状態を更新する(accepted|playing|done|canceled|error)</summary>
    public async Task UpdateReservationStateAsync(long id, string status, CancellationToken ct = default)
    {
        using var res = await http.PatchAsJsonAsync(Url($"api/reservations/{id}"), new { status }, JsonOptions, ct);
        await EnsureSuccessAsync(res, ct);
    }

    /// <summary>予約者のゲーム結果(スコア等)を登録する</summary>
    public async Task UpdateAttendeeResultAsync(long attendeeId, long score, IReadOnlyDictionary<string, long>? result, CancellationToken ct = default)
    {
        using var res = await http.PatchAsJsonAsync(Url($"api/attendees/{attendeeId}"),
            new { Score = score, Result = result }, JsonOptions, ct);
        await EnsureSuccessAsync(res, ct);
    }

    // mantleはエラー時に{"error": "..."}を返すので、それを例外メッセージに含める
    static async Task EnsureSuccessAsync(HttpResponseMessage res, CancellationToken ct)
    {
        if (res.IsSuccessStatusCode) return;
        var body = await res.Content.ReadAsStringAsync(ct);
        throw new MantleException($"{res.RequestMessage?.Method} {res.RequestMessage?.RequestUri} failed: {(int)res.StatusCode} {body}");
    }
}

public sealed class MantleException(string message) : Exception(message);
