namespace shuttle;

/// <summary>
/// shuttleの設定。環境変数で上書きできる(ポート系はshuttle-mockupと同じ名前)。
/// </summary>
public sealed record ShuttleOptions
{
    /// <summary>mantleのベースURL。mantleはexternalに公開されないので、mccのnginx経由(/api)で叩く想定。</summary>
    public Uri MantleBaseUrl { get; init; } = new("http://localhost/");

    /// <summary>Unityからの接続を待ち受けるTCPポート</summary>
    public int TcpPort { get; init; } = 5001;

    /// <summary>検出順のWiiリモコンに割り当てるPodID</summary>
    public IReadOnlyList<long> PodIds { get; init; } = [1, 2, 3];

    public static ShuttleOptions FromEnvironment()
    {
        var o = new ShuttleOptions();
        return o with
        {
            MantleBaseUrl = Env("MANTLE_URL") is { } url
                ? ParseMantleUrl(url) ?? throw new FormatException($"MANTLE_URL is invalid: {url}")
                : ShuttleSettings.LoadMantleUrl() ?? o.MantleBaseUrl,
            TcpPort = Env("TCP_PORT") is { } tcp ? int.Parse(tcp) : o.TcpPort,
            PodIds = Env("POD_IDS") is { } pods ? pods.Split(',', StringSplitOptions.TrimEntries).Select(long.Parse).ToList() : o.PodIds,
        };
    }

    /// <summary>mantleのベースURLとして解釈する。http/httpsの絶対URLでなければnull。パスを足せるよう末尾を/にそろえる</summary>
    public static Uri? ParseMantleUrl(string url)
    {
        url = url.Trim();
        if (!url.EndsWith('/')) url += "/";
        return Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) ? uri : null;
    }

    static string? Env(string key) => Environment.GetEnvironmentVariable(key) is { Length: > 0 } v ? v : null;
}
