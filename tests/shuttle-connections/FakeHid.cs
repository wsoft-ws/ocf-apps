using System.Runtime.InteropServices;

// Native boundary replacement: tests never access Bluetooth or the user's controllers.
public static class HIDapi
{
    public sealed class Device(int id)
    {
        public readonly int Id = id;
        public volatile bool Present, FailRead, FailWrite, Silent;
        public volatile bool CanOpen = true;
        public int Opens, Closes, Writes, WritesAfterClose;
        public bool Open;
        public long NextReport;
    }

    public static readonly Device Old = new(0x0306), Plus = new(0x0330);
    static Device DeviceFor(IntPtr handle) => handle.ToInt32() == Old.Id ? Old : Plus;
    public static int hid_init() => 0;
    public static int hid_exit() => 0;
    public static IntPtr hid_error(IntPtr handle) => IntPtr.Zero;
    public static IntPtr hid_enumerate(ushort vendor, ushort product)
    {
        var device = product == Old.Id ? Old : Plus;
        if (!device.Present) return IntPtr.Zero;
        var node = new hid_device_info
        {
            path = device.Id.ToString(), serial_number = $"00000000{device.Id:X4}",
            product_string = null, product_id = product,
        };
        var pointer = Marshal.AllocHGlobal(Marshal.SizeOf<hid_device_info>());
        Marshal.StructureToPtr(node, pointer, false);
        return pointer;
    }
    public static void hid_free_enumeration(IntPtr pointer)
    {
        Marshal.DestroyStructure<hid_device_info>(pointer);
        Marshal.FreeHGlobal(pointer);
    }
    public static IntPtr hid_open_path(string path)
    {
        var device = int.Parse(path) == Old.Id ? Old : Plus;
        lock (device)
        {
            if (!device.Present || !device.CanOpen) return IntPtr.Zero;
            device.Open = true;
            device.Opens++;
            return new IntPtr(device.Id); // Deliberately reuse native handles after reconnect.
        }
    }
    public static void hid_close(IntPtr handle)
    {
        var device = DeviceFor(handle);
        lock (device) { device.Open = false; device.Closes++; }
    }
    public static int hid_write(IntPtr handle, byte[] data, UIntPtr length)
    {
        var device = DeviceFor(handle);
        lock (device)
        {
            if (!device.Open) device.WritesAfterClose++;
            device.Writes++;
            return device.FailWrite ? -1 : (int)length;
        }
    }
    public static int hid_set_nonblocking(IntPtr handle, int value) => 0;
    public static int hid_read(IntPtr handle, byte[] data, UIntPtr length)
    {
        var device = DeviceFor(handle);
        if (device.FailRead) return -1;
        if (device.Silent || Environment.TickCount64 < device.NextReport) return 0;
        device.NextReport = Environment.TickCount64 + 20;
        data[0] = 0x30;
        data[1] = 0;
        data[2] = 4; // B held down, including across silent disconnects.
        return 3;
    }
}

struct hid_device_info
{
    [MarshalAs(UnmanagedType.LPStr)] public string path;
    public ushort vendor_id, product_id;
    [MarshalAs(UnmanagedType.LPWStr)] public string serial_number;
    public ushort release_number;
    [MarshalAs(UnmanagedType.LPWStr)] public string manufacturer_string;
    [MarshalAs(UnmanagedType.LPWStr)] public string product_string;
    public ushort usage_page, usage;
    public int interface_number;
    public IntPtr next;
}
