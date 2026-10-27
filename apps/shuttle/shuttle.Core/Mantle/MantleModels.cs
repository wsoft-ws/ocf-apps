namespace shuttle.Mantle;

// mantle(apps/mantle)のレスポンスのうちshuttleが使う項目だけを定義している。

public sealed record Reservation(long Id, string State, IReadOnlyList<Attendee>? Attendees);

public sealed record Attendee(long Id, long ReservationId, string? Nickname, long? UserId, long? PodId, User? User);

public sealed record User(long Id, string Nickname, short Warhead);

public static class ReservationState
{
    public const string Ready = "ready";
    public const string Playing = "playing";
    public const string Completed = "completed";
    public const string Cancelled = "cancelled";
}
