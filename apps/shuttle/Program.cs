using shuttle.Emulation;
using shuttle.Mantle;
using shuttle.Pods;
using shuttle.Session;
using shuttle.Unity;

namespace shuttle
{
    internal static class Program
    {
        /// <summary>
        ///  The main entry point for the application.
        /// </summary>
        [STAThread]
        static void Main()
        {
            // To customize application configuration such as set high DPI settings or default font,
            // see https://aka.ms/applicationconfiguration.
            ApplicationConfiguration.Initialize();
            Console.SetOut(Log.CreateConsoleWriter("WiimoteApi"));

            var options = ShuttleOptions.FromEnvironment();
            // デバッグ画面から切り替えられるよう、mantleへのHTTPは常にエミュレーターを通す(無効の間は素通し)
            var mantleEmulator = new MantleEmulator
            {
                Pods = options.PodIds.Select((id, i) => new EmulatedPod(id, (short)(i + 1))).ToList(),
            };
            using var http = new HttpClient(mantleEmulator) { Timeout = TimeSpan.FromSeconds(5) };
            using var udp = new UnityUdpSender(options.UdpPort);
            using var wiimotes = new WiimoteHub(options.PodIds, PodAssignments.Load());
            var mantle = new MantleClient(http, options.MantleBaseUrl);
            var session = new SessionManager(mantle, udp, wiimotes, options);
            var tcp = new UnityTcpServer(options.TcpPort, session);
            var unityEmulator = new UnityEmulator(session, udp);
            using var cts = new CancellationTokenSource();

            var form = new Form1(tcp, mantle, new DebugTools(wiimotes, session, mantleEmulator, unityEmulator));
            // ログを画面に出せるようになってから通信・Wiiリモコンを開始する
            form.Shown += (_, _) =>
            {
                Log.Info($"mantle: {options.MantleBaseUrl}");
                _ = Task.Run(() => tcp.RunAsync(cts.Token));
                wiimotes.Start();
            };
            Application.Run(form);
            cts.Cancel();
        }
    }
}
