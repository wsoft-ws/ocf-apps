using System.Net;
using shuttle.Mantle;
using shuttle.Tests.Fakes;

namespace shuttle.Tests;

public class MantleClientTests
{
    readonly FakeMantle mantle = new();

    [Fact]
    public async Task GetReservation_ParsesAttendeesAndWarheads()
    {
        var reservation = await mantle.CreateClient().GetReservationAsync(12);

        Assert.Equal(12, reservation.Id);
        Assert.Equal(ReservationState.Ready, reservation.State);
        Assert.Collection(reservation.Attendees!,
            a =>
            {
                Assert.Equal(14, a.PodId);
                Assert.Equal(5, a.UserId);
                Assert.Equal(2, a.User!.Warhead);
            },
            a =>
            {
                Assert.Equal(15, a.PodId);
                Assert.Null(a.User);
            },
            a => Assert.Null(a.PodId));

        var req = Assert.Single(mantle.Requests);
        Assert.Equal(HttpMethod.Get, req.Method);
        Assert.Equal("/api/reservations/12", req.Path);
    }

    [Fact]
    public async Task UpdateReservationState_SendsPatch()
    {
        await mantle.CreateClient().UpdateReservationStateAsync(12, ReservationState.Playing);

        var req = Assert.Single(mantle.Requests);
        Assert.Equal(HttpMethod.Patch, req.Method);
        Assert.Equal("/api/reservations/12", req.Path);
        Assert.Equal("""{"state":"playing"}""", req.Body);
    }

    [Fact]
    public async Task ErrorResponse_ThrowsWithMantleErrorMessage()
    {
        mantle.Respond = _ => FakeMantle.Json(HttpStatusCode.NotFound, """{"error":"reservation not found"}""");

        var ex = await Assert.ThrowsAsync<MantleException>(() => mantle.CreateClient().GetReservationAsync(99));

        Assert.Contains("404", ex.Message);
        Assert.Contains("reservation not found", ex.Message);
    }
}
