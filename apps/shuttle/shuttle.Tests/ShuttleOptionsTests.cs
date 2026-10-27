namespace shuttle.Tests;

public class ShuttleOptionsTests
{
    [Fact]
    public void Defaults()
    {
        var options = ShuttleOptions.From(_ => null);

        Assert.Equal(new Uri("http://localhost/"), options.MantleBaseUrl);
        Assert.Equal(5001, options.TcpPort);
        Assert.Equal(5001, options.UdpPort);
        Assert.Equal(5001, options.UnityUdpPort);
        Assert.Equal([1L, 2L, 3L], options.PodIds);
    }

    [Fact]
    public void EmptyValuesAreIgnored()
    {
        var options = ShuttleOptions.From(_ => "");

        Assert.Equal(new ShuttleOptions().TcpPort, options.TcpPort);
        Assert.Equal(new ShuttleOptions().PodIds, options.PodIds);
    }

    [Fact]
    public void OverridesFromEnvironment()
    {
        var env = new Dictionary<string, string>
        {
            ["MANTLE_URL"] = "http://mcc.local/sub",
            ["TCP_PORT"] = "6001",
            ["UDP_PORT"] = "6002",
            ["UNITY_UDP_PORT"] = "6003",
            ["POD_IDS"] = "14, 15,16",
        };

        var options = ShuttleOptions.From(env.GetValueOrDefault);

        // 相対パスでAPIを叩くので末尾に/を補う
        Assert.Equal(new Uri("http://mcc.local/sub/"), options.MantleBaseUrl);
        Assert.Equal(6001, options.TcpPort);
        Assert.Equal(6002, options.UdpPort);
        Assert.Equal(6003, options.UnityUdpPort);
        Assert.Equal([14L, 15L, 16L], options.PodIds);
    }
}
