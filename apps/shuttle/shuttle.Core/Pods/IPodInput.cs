namespace shuttle.Pods;

/// <summary>
/// Podの入力(照準・発射)とフィードバック(振動)。実機はWiimoteHub、テストではフェイクを使う。
/// </summary>
public interface IPodInput
{
    /// <summary>照準が動いた。引数はPodIDと照準</summary>
    event Action<long, PodPointer>? Aimed;

    /// <summary>トリガーが押された。引数はPodIDと押したときの照準</summary>
    event Action<long, PodPointer>? Fired;

    /// <summary>指定したPodを一定時間振動させる</summary>
    void Rumble(long podId, TimeSpan duration);
}
