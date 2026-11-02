namespace shuttle.Pods;

// Only the hardware boundary is replaced. Session handling, JSON and UDP are production code.
public readonly record struct PodPointer(bool Valid, double X, double Y, string Screen);

public sealed class WiimoteHub
{
    public event Action<long, PodPointer> Aimed;
    public event Action<long, PodPointer> Fired;
    public event Action<long, PodPointer> TriggerHeld;
    public void Rumble(long podId, TimeSpan duration) { }
    public List<long> Signaled { get; } = [];
    public void Signal(long podId, TimeSpan blink, TimeSpan rumble) => Signaled.Add(podId);

    public void Emit(string type, long podId, PodPointer pointer)
    {
        switch (type)
        {
            case "aim": Aimed?.Invoke(podId, pointer); break;
            case "shot": Fired?.Invoke(podId, pointer); break;
            case "held": TriggerHeld?.Invoke(podId, pointer); break;
            default: throw new ArgumentOutOfRangeException(nameof(type));
        }
    }
}