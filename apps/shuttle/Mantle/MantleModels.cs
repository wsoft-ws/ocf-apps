namespace shuttle.Mantle;

// mantle(apps/mantle)のレスポンスのうちshuttleが使う項目だけを定義している。

public sealed record Reservation(long Id, string Status, IReadOnlyList<Attendee>? Members);

public sealed record Attendee(long Id, long ReservId, long? UserId, long? PodId, User? User);

public sealed record User(long Id, string Name, short Warhead);

public static class ReservationStatus
{
    public const string Accepted = "accepted";
    public const string Playing = "playing";
    public const string Done = "done";
    public const string Canceled = "canceled";
}
