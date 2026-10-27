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
            using var http = new HttpClient { BaseAddress = options.MantleBaseUrl, Timeout = TimeSpan.FromSeconds(5) };
            using var udp = new UnityUdpSender(options.UdpPort);
            using var wiimotes = new WiimoteHub(options.PodIds);
            var session = new SessionManager(new MantleClient(http), udp, wiimotes, options);
            var tcp = new UnityTcpServer(options.TcpPort, session);
            using var cts = new CancellationTokenSource();

            var form = new Form1(wiimotes);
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
