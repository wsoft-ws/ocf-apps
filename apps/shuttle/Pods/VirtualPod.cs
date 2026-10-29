namespace shuttle.Pods;

/// <summary>
/// Wiiリモコンの代わりに画面(マウス)で操作する仮想デバイス。Podに割り当てたものだけWiimoteHubが作る。
/// 画面のスレッドから照準とトリガーを書き、ポーリングスレッドが読んで実機と同じイベントにする。
/// </summary>
public sealed class VirtualPod(string device, long podId)
{
    readonly Lock gate = new();
    PodPointer pointer = new(false, 0, 0, Protocol.ScreenName.Center);
    bool held;
    int presses;    // 前回のポーリングから押された回数。ポーリングの間に押して離しても取りこぼさないようにする

    /// <summary>仮想デバイスのID(virtual-N)</summary>
    public string Device { get; } = device;

    public long PodId { get; internal set; } = podId;

    /// <summary>振動させる時刻まで。画面はこの間、振動の代わりに枠を光らせる</summary>
    public DateTime RumbleUntil { get; internal set; }

    /// <summary>今の照準(画面に表示する用)</summary>
    public PodPointer Pointer
    {
        get { lock (gate) return pointer; }
    }

    /// <summary>トリガーを引いているか(画面に表示する用)</summary>
    public bool Held
    {
        get { lock (gate) return held; }
    }

    public void SetPointer(PodPointer value)
    {
        lock (gate) pointer = value;
    }

    public void Press()
    {
        lock (gate)
        {
            held = true;
            presses++;
        }
    }

    public void Release()
    {
        lock (gate) held = false;
    }

    /// <summary>今の照準とトリガーの状態、前回から押された回数を読む(ポーリングスレッドから呼ぶ)</summary>
    internal (PodPointer Pointer, bool Held, int Presses) Take()
    {
        lock (gate)
        {
            var result = (pointer, held, presses);
            presses = 0;
            return result;
        }
    }

    // ポーリングスレッドだけが使う
    internal PodPointer? LastPointer { get; set; }
}
