using System.Text;
using System.Text.Json;
using shuttle.Protocol;

namespace shuttle.Tests;

// Unityとの取り決め(ND-JSONの形)が崩れていないことを、実際のJSON文字列で確認する
public class ProtocolTests
{
    static string Line<T>(T message) => Encoding.UTF8.GetString(NdJson.Serialize(message));

    [Fact]
    public void SessionPrepare()
    {
        var line = Line(new SessionPrepare(12, [new PreparedPod("14", 2)]));
        Assert.Equal("""{"type":"session_prepare","sid":12,"pods":[{"id":"14","warheadId":2}]}""" + "\n", line);
    }

    [Fact]
    public void SessionEndAck()
    {
        var line = Line(new SessionEndAck(12, true));
        Assert.Equal("""{"type":"session_end_ack","sid":12,"success":true}""" + "\n", line);
    }

    [Fact]
    public void Aim()
    {
        var line = Line(new AimMessage(12, 14, 1021, true, 0.42, 0.71, ScreenName.Left));
        Assert.Equal("""{"type":"aim","sid":12,"podId":14,"seq":1021,"valid":true,"x":0.42,"y":0.71,"screen":"left"}""" + "\n", line);
    }

    [Fact]
    public void Shot()
    {
        var line = Line(new ShotMessage(12, 14, 1021, 42, true, 0.42, 0.71, ScreenName.Left));
        Assert.Equal("""{"type":"shot","sid":12,"podId":14,"seq":1021,"shotId":42,"valid":true,"x":0.42,"y":0.71,"screen":"left"}""" + "\n", line);
    }

    [Fact]
    public void SessionEndFromUnity()
    {
        const string json = """
            {
              "type": "session_end",
              "sid": 12,
              "reason": "completed",
              "pods": [
                { "podId": 14, "score": 12500, "shotsFired": 120, "shotsHit": 97, "hits": [{ "debris": 30 }, { "asteroid": 5 }] }
              ]
            }
            """;

        var message = JsonSerializer.Deserialize<UnityInbound>(json, NdJson.Options)!;

        Assert.Equal(MessageType.SessionEnd, message.Type);
        Assert.Equal(12, message.Sid);
        Assert.Equal("completed", message.Reason);
        var pod = Assert.Single(message.Pods!);
        Assert.Equal(new PodResult(14, 12500, 120, 97, pod.Hits), pod);
        Assert.Equal(30, pod.Hits![0]["debris"]);
        Assert.Equal(5, pod.Hits![1]["asteroid"]);
    }

    [Fact]
    public void SessionReadyFromUnity()
    {
        var message = JsonSerializer.Deserialize<UnityInbound>("""{"type":"session_ready","sid":12,"success":true}""", NdJson.Options)!;

        Assert.Equal(MessageType.SessionReady, message.Type);
        Assert.Equal(12, message.Sid);
        Assert.True(message.Success);
    }
}
