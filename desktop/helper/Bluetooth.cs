// The laptop's end of the Bluetooth link to a tablet. Windows has everything needed for it, but only for
// programs that call it directly, which a page cannot. main.js starts this one and talks to it through pipes.
//   list                        the paired devices, as one line of JSON
//   connect <address> <service> joins stdin and stdout to the device. What happens to the connection goes to stderr.
// Built by build.cjs with the compiler that is part of Windows, so it is kept to C# 5.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Program {
    const int AF_BTH = 32, RFCOMM = 3;

    static int Main(string[] a) {
        try {
            if (a.Length == 1 && a[0] == "list") return List();
            if (a.Length == 3 && a[0] == "connect") return Connect(Convert.ToUInt64(a[1], 16), new Guid(a[2]));
        } catch (Exception e) {
            Say("{\"what\":\"failed\",\"code\":0,\"text\":" + Quote(e.Message) + "}");
            return 1;
        }
        return 2;
    }

    static void Say(string json) { Write(Console.OpenStandardError(), json); }
    static void Write(Stream to, string text) { byte[] b = Encoding.UTF8.GetBytes(text + "\n"); to.Write(b, 0, b.Length); to.Flush(); }

    static string Quote(string s) {
        var b = new StringBuilder("\"");
        foreach (char c in s) {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < ' ' || c > '~') b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }

    /* ---- the devices this computer is paired with */
    #pragma warning disable 649 // Windows fills these in
    [StructLayout(LayoutKind.Sequential)] struct RadioParams { public int Size; }
    [StructLayout(LayoutKind.Sequential)] struct SearchParams { public int Size, Authenticated, Remembered, Unknown, Connected, Inquiry; public byte Timeout; public IntPtr Radio; }
    [StructLayout(LayoutKind.Sequential)] struct Time { public short Year, Month, WeekDay, Day, Hour, Minute, Second, Ms; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Device {
        public int Size; public ulong Address; public uint Class; public int Connected, Remembered, Authenticated; public Time Seen, Used;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 248)] public string Name;
    }
    #pragma warning restore 649
    [DllImport("bthprops.cpl", SetLastError = true)] static extern IntPtr BluetoothFindFirstRadio(ref RadioParams p, out IntPtr radio);
    [DllImport("bthprops.cpl")] static extern bool BluetoothFindRadioClose(IntPtr find);
    [DllImport("bthprops.cpl", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr BluetoothFindFirstDevice(ref SearchParams p, ref Device d);
    [DllImport("bthprops.cpl", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool BluetoothFindNextDevice(IntPtr find, ref Device d);
    [DllImport("bthprops.cpl")] static extern bool BluetoothFindDeviceClose(IntPtr find);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

    static int List() {
        var rp = new RadioParams(); rp.Size = Marshal.SizeOf(rp);
        IntPtr radio, found = BluetoothFindFirstRadio(ref rp, out radio);
        bool on = found != IntPtr.Zero;
        if (on) { BluetoothFindRadioClose(found); CloseHandle(radio); }
        var b = new StringBuilder("{\"on\":" + (on ? "true" : "false") + ",\"devices\":[");
        if (on) {
            var sp = new SearchParams(); sp.Size = Marshal.SizeOf(sp); sp.Authenticated = sp.Remembered = 1;
            var d = new Device(); d.Size = Marshal.SizeOf(d);
            IntPtr find = BluetoothFindFirstDevice(ref sp, ref d); bool more = find != IntPtr.Zero, first = true;
            while (more) {
                if (d.Authenticated != 0) {
                    b.Append(first ? "" : ",").Append("{\"address\":\"" + d.Address.ToString("X12") + "\",\"name\":" + Quote(d.Name ?? "") + ",\"kind\":" + (d.Class >> 8 & 31) + ",\"connected\":" + (d.Connected != 0 ? "true" : "false") + "}");
                    first = false;
                }
                d = new Device(); d.Size = Marshal.SizeOf(d); more = BluetoothFindNextDevice(find, ref d);
            }
            if (find != IntPtr.Zero) BluetoothFindDeviceClose(find);
        }
        Write(Console.OpenStandardOutput(), b.Append("]}").ToString());
        return 0;
    }

    /* ---- the connection */
    /// SOCKADDR_BTH: family, address, service and a port. With port 0 Windows asks the device which port the service is on.
    class Place : EndPoint {
        readonly ulong address; readonly Guid service;
        public Place(ulong a, Guid s) { address = a; service = s; }
        public override AddressFamily AddressFamily { get { return (AddressFamily)AF_BTH; } }
        public override EndPoint Create(SocketAddress s) { return this; }
        public override SocketAddress Serialize() {
            var s = new SocketAddress((AddressFamily)AF_BTH, 30); byte[] a = BitConverter.GetBytes(address), g = service.ToByteArray();
            for (int i = 0; i < 8; i++) s[2 + i] = a[i];
            for (int i = 0; i < 16; i++) s[10 + i] = g[i];
            for (int i = 26; i < 30; i++) s[i] = 0;
            return s;
        }
    }

    static int Connect(ulong address, Guid service) {
        Socket s;
        try {
            s = new Socket((AddressFamily)AF_BTH, SocketType.Stream, (ProtocolType)RFCOMM);
            s.Connect(new Place(address, service));
        } catch (SocketException e) {
            Say("{\"what\":\"failed\",\"code\":" + e.ErrorCode + ",\"text\":" + Quote(e.Message) + "}");
            return 1;
        }
        Say("{\"what\":\"connected\"}");
        // From the pipe to the device. When main.js closes the pipe, or ends, so does this.
        var up = new Thread(delegate() {
            try {
                var from = Console.OpenStandardInput(); var b = new byte[16384];
                for (int n; (n = from.Read(b, 0, b.Length)) > 0; ) for (int sent = 0; sent < n; ) sent += s.Send(b, sent, n - sent, SocketFlags.None);
            } catch (Exception) { }
            s.Close(); Environment.Exit(0);
        });
        up.IsBackground = true; up.Start();
        int code = 0;
        try {
            var to = Console.OpenStandardOutput(); var b = new byte[16384];
            for (int n; (n = s.Receive(b)) > 0; ) { to.Write(b, 0, n); to.Flush(); }
        } catch (SocketException e) { code = e.ErrorCode; } catch (Exception) { }
        Say("{\"what\":\"lost\",\"code\":" + code + "}");
        return 0;
    }
}
