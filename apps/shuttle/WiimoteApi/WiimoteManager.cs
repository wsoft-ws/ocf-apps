using System.Collections.Generic;
using System;
using System.Threading;
using System.Runtime.InteropServices;
using WiimoteApi.Internal;

namespace WiimoteApi
{

    public class WiimoteManager
    {
        private const ushort vendor_id_wiimote = 0x057e;
        private const ushort product_id_wiimote = 0x0306;
        private const ushort product_id_wiimoteplus = 0x0330;

        /// A list of all currently connected Wii Remotes.
        public static List<Wiimote> Wiimotes { get { return _Wiimotes; } }
        private static List<Wiimote> _Wiimotes = new List<Wiimote>();

        /// If true, WiimoteManager and Wiimote will write data reports and other debug
        /// messages to the console.  Any incorrect usages / errors will still be reported.
        public static bool Debug_Messages = false;

        /// The maximum time, in milliseconds, between data report writes.  This prevents
        /// WiimoteApi from attempting to write faster than most bluetooth drivers can handle.
        ///
        /// If you attempt to write at a rate faster than this, the extra write requests will
        /// be queued up and written to the Wii Remote after the delay is up.
        public static int MaxWriteFrequency = 20; // In ms
        private static readonly Queue<WriteQueueData> WriteQueue = new Queue<WriteQueueData>();
        private static readonly HashSet<IntPtr> OpenHandles = new HashSet<IntPtr>();
        private static readonly HashSet<IntPtr> FailedHandles = new HashSet<IntPtr>();

        // ------------- RAW HIDAPI INTERFACE ------------- //

        /// \brief Attempts to find connected Wii Remotes, Wii Remote Pluses or Wii U Pro Controllers
        /// \return If any new remotes were found.
        public static bool FindWiimotes()
        {
            bool ret = _FindWiimotes(WiimoteType.WIIMOTE);
            ret = _FindWiimotes(WiimoteType.WIIMOTEPLUS) || ret;
            return ret;
        }

        private static bool _FindWiimotes(WiimoteType type)
        {
            //if (hidapi_wiimote != IntPtr.Zero)
            //    HIDapi.hid_close(hidapi_wiimote);

            ushort vendor = 0;
            ushort product = 0;

            if (type == WiimoteType.WIIMOTE)
            {
                vendor = vendor_id_wiimote;
                product = product_id_wiimote;
            }
            else if (type == WiimoteType.WIIMOTEPLUS || type == WiimoteType.PROCONTROLLER)
            {
                vendor = vendor_id_wiimote;
                product = product_id_wiimoteplus;
            }

            IntPtr ptr = HIDapi.hid_enumerate(vendor, product);
            IntPtr cur_ptr = ptr;

            if (ptr == IntPtr.Zero)
                return false;

            bool found = false;
            try
            {
                while (cur_ptr != IntPtr.Zero)
                {
                    var enumerate = (hid_device_info)Marshal.PtrToStructure(cur_ptr, typeof(hid_device_info));
                    cur_ptr = enumerate.next;
                    Wiimote remote = null;
                    bool fin = false;
                    foreach (Wiimote r in Wiimotes)
                    {
                        if (fin)
                            continue;

                        if (r.hidapi_path.Equals(enumerate.path))
                        {
                            remote = r;
                            fin = true;
                        }
                    }
                    if (remote == null)
                    {
                        IntPtr handle = HIDapi.hid_open_path(enumerate.path);
                        // Windowsに登録済みでも、切断中・他アプリが使用中なら開けない。
                        if (handle == IntPtr.Zero) continue;
                        lock (WriteQueue) OpenHandles.Add(handle);

                        WiimoteType trueType = type;

                        // Wii U Pro Controllers have the same identifiers as the newer Wii Remote Plus except for product
                        // string (WHY nintendo...)
                        if (enumerate.product_string?.EndsWith("UC") == true)
                            trueType = WiimoteType.PROCONTROLLER;

                        remote = new Wiimote(handle, enumerate.path, trueType, enumerate.serial_number);

                        if (Debug_Messages)
                            Console.WriteLine("Found New Remote: " + remote.hidapi_path);

                        Wiimotes.Add(remote);
                        found = true;

                        remote.SendDataReportMode(InputDataType.REPORT_BUTTONS);
                        remote.SendStatusInfoRequest();
                    }

                }
            }
            finally { HIDapi.hid_free_enumeration(ptr); }

            return found;
        }

        /// \brief Disables the given \c Wiimote by closing its bluetooth HID connection.  Also removes the remote from Wiimotes
        /// \param remote The remote to cleanup
        public static void Cleanup(Wiimote remote)
        {
            if (remote != null)
            {
                // 送信中には閉じない。古い接続への送信待ちも捨て、ハンドル再利用時の誤送信を防ぐ。
                lock (WriteQueue)
                {
                    var handle = remote.hidapi_handle;
                    var pending = WriteQueue.Count;
                    for (var i = 0; i < pending; i++)
                    {
                        var item = WriteQueue.Dequeue();
                        if (item.pointer != handle) WriteQueue.Enqueue(item);
                    }
                    FailedHandles.Remove(handle);
                    if (OpenHandles.Remove(handle)) HIDapi.hid_close(handle);
                }

                Wiimotes.Remove(remote);
            }
        }

        /// \return If any Wii Remotes are connected and found by FindWiimote
        public static bool HasWiimote()
        {
            return !(Wiimotes.Count <= 0 || Wiimotes[0] == null || Wiimotes[0].hidapi_handle == IntPtr.Zero);
        }

        /// \brief Sends RAW DATA to the given bluetooth HID device.  This is essentially a wrapper around HIDApi.
        /// \param hidapi_wiimote The HIDApi device handle to write to.
        /// \param data The data to write.
        /// \sa Wiimote::SendWithType(OutputDataType, byte[])
        /// \warning DO NOT use this unless you absolutely need to bypass the given Wiimote communication functions.
        ///          Use the functionality provided by Wiimote instead.
        public static int SendRaw(IntPtr hidapi_wiimote, byte[] data)
        {
            if (hidapi_wiimote == IntPtr.Zero) return -2;

            lock (WriteQueue)
            {
                if (!OpenHandles.Contains(hidapi_wiimote) || FailedHandles.Contains(hidapi_wiimote)) return -2;
                if (SendThreadObj == null)
                {
                    SendThreadObj = new Thread(new ThreadStart(SendThread));
                    // フォアグラウンドスレッドのままだとアプリ終了時にプロセスが残るため
                    SendThreadObj.IsBackground = true;
                    SendThreadObj.Start();
                }

                WriteQueueData wqd = new WriteQueueData();
                wqd.pointer = hidapi_wiimote;
                wqd.data = data;
                WriteQueue.Enqueue(wqd);
            }

            return 0; // TODO: Better error handling
        }

        private static Thread SendThreadObj;
        private static void SendThread()
        {
            while (true)
            {
                lock (WriteQueue)
                {
                    if (WriteQueue.Count != 0)
                    {
                        WriteQueueData wqd = WriteQueue.Dequeue();
                        if (!OpenHandles.Contains(wqd.pointer) || FailedHandles.Contains(wqd.pointer)) continue;
                        int res = HIDapi.hid_write(wqd.pointer, wqd.data, new UIntPtr(Convert.ToUInt32(wqd.data.Length)));
                        if (res < 0)
                        {
                            FailedHandles.Add(wqd.pointer);
                            Console.WriteLine("HidAPI reports error " + res + " on write: " + Marshal.PtrToStringUni(HIDapi.hid_error(wqd.pointer)));
                        }
                        else if (Debug_Messages) Console.WriteLine("Sent " + res + "b: [" + wqd.data[0].ToString("X").PadLeft(2, '0') + "] " + BitConverter.ToString(wqd.data, 1));
                    }
                }
                Thread.Sleep(MaxWriteFrequency);
            }
        }

        /// \brief Attempts to recieve RAW DATA to the given bluetooth HID device.  This is essentially a wrapper around HIDApi.
        /// \param hidapi_wiimote The HIDApi device handle to write to.
        /// \param buf The data to write.
        /// \sa Wiimote::ReadWiimoteData()
        /// \warning DO NOT use this unless you absolutely need to bypass the given Wiimote communication functions.
        ///          Use the functionality provided by Wiimote instead.
        public static int RecieveRaw(IntPtr hidapi_wiimote, byte[] buf)
        {
            if (hidapi_wiimote == IntPtr.Zero) return -2;
            lock (WriteQueue)
                if (!OpenHandles.Contains(hidapi_wiimote) || FailedHandles.Contains(hidapi_wiimote)) return -2;

            HIDapi.hid_set_nonblocking(hidapi_wiimote, 1);
            int res = HIDapi.hid_read(hidapi_wiimote, buf, new UIntPtr(Convert.ToUInt32(buf.Length)));

            return res;
        }

        private class WriteQueueData
        {
            public IntPtr pointer;
            public byte[] data;
        }
    }
} // namespace WiimoteApi
