using shuttle.Pods;

namespace shuttle.Tests.Fakes;

/// <summary>
/// Wiiリモコンの代わりにテストから照準・発射を起こし、振動要求を記録する。
/// </summary>
sealed class FakePodInput : IPodInput
{
    public event Action<long, PodPointer>? Aimed;
    public event Action<long, PodPointer>? Fired;

    public List<(long PodId, TimeSpan Duration)> Rumbles { get; } = [];

    public void Aim(long podId, PodPointer pointer) => Aimed?.Invoke(podId, pointer);

    public void Fire(long podId, PodPointer pointer) => Fired?.Invoke(podId, pointer);

    public void Rumble(long podId, TimeSpan duration) => Rumbles.Add((podId, duration));
}
