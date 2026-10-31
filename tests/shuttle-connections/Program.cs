using shuttle.Pods;
using WiimoteApi;

static void Check(bool value, string message)
{
    if (!value) throw new Exception(message);
    Console.WriteLine($"PASS: {message}");
}
static void Wait(Func<bool> predicate, string message, int milliseconds = 5000)
    => Check(SpinWait.SpinUntil(predicate, milliseconds), message);

// Both products must be scanned even when a new older remote was found.
HIDapi.Old.Present = HIDapi.Plus.Present = true;
Check(WiimoteManager.FindWiimotes() && WiimoteManager.Wiimotes.Count == 2,
    "Discover old and TR remotes together; tolerate null product strings");
var plus = WiimoteManager.Wiimotes.Single(r => r.Type == WiimoteType.WIIMOTEPLUS);
for (var i = 0; i < 100; i++) WiimoteManager.SendRaw(plus.hidapi_handle, [0x15, 0]);
WiimoteManager.Cleanup(plus);
var writes = HIDapi.Plus.Writes;
Thread.Sleep(100);
Check(HIDapi.Plus.Writes == writes && HIDapi.Plus.WritesAfterClose == 0,
    "Closing cancels pending writes and never writes to closed handles");
foreach (var remote in WiimoteManager.Wiimotes.ToArray()) WiimoteManager.Cleanup(remote);
HIDapi.Plus.CanOpen = false;
WiimoteManager.FindWiimotes();
Check(WiimoteManager.Wiimotes.Count == 1, "Do not register handles that failed to open");
foreach (var remote in WiimoteManager.Wiimotes.ToArray()) WiimoteManager.Cleanup(remote);
HIDapi.Old.Present = HIDapi.Plus.Present = false;
HIDapi.Plus.CanOpen = true;

using (var hub = new WiimoteHub([1, 2], []))
{
    var held = 0;
    hub.TriggerHeld += (pod, _) => { if (pod == 1) Interlocked.Increment(ref held); };
    hub.Start();
    HIDapi.Plus.Present = true;
    Wait(() => hub.Devices.Count == 1, "Automatically discover a remote without Rescan");
    Wait(() => Volatile.Read(ref held) > 0, "Receive trigger reports");
    HIDapi.Old.Present = true;
    Wait(() => hub.Devices.Count == 2, "Add another remote while polling continues");

    var closes = HIDapi.Plus.Closes;
    HIDapi.Plus.Present = false;
    HIDapi.Plus.FailRead = true;
    Wait(() => hub.Devices.Count == 1 && HIDapi.Plus.Closes > closes,
        "Read failure closes only the disconnected remote");
    Check(hub.Devices.Single().PodId == 2, "Other remote retains its PodID");
    HIDapi.Plus.FailRead = false;
    HIDapi.Plus.Present = true;
    Wait(() => hub.Devices.Count == 2 && hub.Devices.Any(d => d.PodId == 1),
        "Automatically reopen with a reused handle and restore PodID");

    closes = HIDapi.Plus.Closes;
    HIDapi.Plus.Present = false;
    HIDapi.Plus.FailWrite = true;
    Wait(() => HIDapi.Plus.Closes > closes && hub.Devices.Count == 1,
        "Write failure also triggers cleanup", 6000);
    HIDapi.Plus.FailWrite = false;
    HIDapi.Plus.Present = true;
    Wait(() => hub.Devices.Count == 2, "Recover after write failure");

    HIDapi.Plus.Silent = true;
    Wait(() => hub.Statuses.Any(s => s.PodId == 1 && !s.Connected),
        "Silence invalidates input after five seconds", 7000);
    var stoppedAt = Volatile.Read(ref held);
    Thread.Sleep(150);
    Check(Volatile.Read(ref held) == stoppedAt, "Silent remote cannot keep firing held trigger");
    HIDapi.Plus.Present = false;
    Wait(() => hub.Devices.Count == 1, "Silence closes stale connection after twelve seconds", 9000);
    HIDapi.Plus.Silent = false;
    HIDapi.Plus.Present = true;
    Wait(() => hub.Devices.Count == 2, "Recover after silent connection timeout");
}
Check(WiimoteManager.Wiimotes.Count == 0, "Shutdown closes all remotes");
Check(HIDapi.Old.WritesAfterClose == 0 && HIDapi.Plus.WritesAfterClose == 0,
    "No writes to closed handles throughout reconnects");
