package app.linkboard.editor;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.net.wifi.SoftApConfiguration;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.Closeable;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A Wi-Fi network of the tablet's own, for as long as something large is on its way to the laptop or back. Android makes
 * up its name and password; the page tells them to the laptop over Bluetooth, with a key that has to come first on the
 * connection. The same lines of text go over it as over Bluetooth.
 */
@CapacitorPlugin(name = "WifiLane", permissions = {
    @Permission(alias = "nearby", strings = {Manifest.permission.NEARBY_WIFI_DEVICES}),
    @Permission(alias = "place", strings = {Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION})
})
public class WifiLane extends Plugin {
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private Object network; // WifiManager.LocalOnlyHotspotReservation, which Android 7 does not know
    private ServerSocket server;
    private Socket peer;
    private int run;

    private String permission() { return Build.VERSION.SDK_INT >= 33 ? "nearby" : "place"; }

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) { call.reject("This needs Android 8 or newer."); return; }
        if (getPermissionState(permission()) == PermissionState.GRANTED) begin(call);
        else requestPermissionForAlias(permission(), call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 26 && getPermissionState(permission()) == PermissionState.GRANTED) begin(call);
        else call.reject("Android did not give permission for Wi-Fi. In Android settings, open Apps → Linkboard → Permissions and allow " + (Build.VERSION.SDK_INT >= 33 ? "Nearby devices." : "Location."));
    }

    @RequiresApi(26)
    @SuppressLint("MissingPermission") // start() asked
    private void begin(PluginCall call) {
        shut();
        int mine;
        synchronized (this) { mine = ++run; }
        List<String> before = addresses();
        WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        try {
            wifi.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                @Override public void onStarted(WifiManager.LocalOnlyHotspotReservation r) {
                    synchronized (WifiLane.this) { if (run != mine) { r.close(); call.reject("Stopped"); return; } network = r; }
                    new Thread(() -> listen(call, r, before, mine), "lane").start();
                }
                @Override public void onStopped() { synchronized (WifiLane.this) { if (run != mine) return; } tell("lost"); }
                @Override public void onFailed(int why) {
                    call.reject(why == ERROR_INCOMPATIBLE_MODE ? "The tablet’s own hotspot is on. Turn it off and try again."
                        : why == ERROR_TETHERING_DISALLOWED ? "This tablet is not allowed to start a Wi-Fi network." : "The tablet could not start a Wi-Fi network. Is its Wi-Fi on?");
                }
            }, new Handler(Looper.getMainLooper()));
        } catch (SecurityException e) {
            call.reject(Build.VERSION.SDK_INT < 33 ? "Turn on Location on the tablet. Android needs it to start a Wi-Fi network." : "Android did not allow a Wi-Fi network.");
        } catch (RuntimeException e) {
            call.reject("The tablet could not start a Wi-Fi network.");
        }
    }

    @RequiresApi(26)
    @SuppressWarnings("deprecation")
    private void listen(PluginCall call, WifiManager.LocalOnlyHotspotReservation r, List<String> before, int mine) {
        try {
            JSObject a = new JSObject();
            if (Build.VERSION.SDK_INT >= 30) {
                SoftApConfiguration c = r.getSoftApConfiguration();
                a.put("ssid", c.getSsid());
                a.put("pass", c.getPassphrase());
                a.put("sae", c.getSecurityType() == SoftApConfiguration.SECURITY_TYPE_WPA3_SAE);
            } else {
                WifiConfiguration c = r.getWifiConfiguration();
                a.put("ssid", c.SSID);
                a.put("pass", c.preSharedKey);
                a.put("sae", false);
            }
            ServerSocket s = new ServerSocket(0);
            synchronized (this) { if (run != mine) { s.close(); call.reject("Stopped"); return; } server = s; }
            // The new network gets its address a moment after it has started. It is the one to try first.
            List<String> now = addresses();
            for (int i = 0; i < 30 && before.containsAll(now); i++) { Thread.sleep(100); now = addresses(); }
            List<String> first = new ArrayList<>(now);
            first.removeAll(before);
            for (String x : now) if (!first.contains(x)) first.add(x);
            a.put("port", s.getLocalPort());
            a.put("addresses", new JSArray(first));
            String key = call.getString("key", "");
            call.resolve(a);
            while (true) { Socket c = s.accept(); new Thread(() -> read(c, key, mine), "lane-read").start(); }
        } catch (IOException e) {
            // stop() closes the socket, which ends this
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Nothing is taken from a connection that does not begin with the key. */
    private void read(Socket c, String key, int mine) {
        boolean[] known = {false};
        try {
            c.setTcpNoDelay(true);
            c.setSoTimeout(8000);
            Lines.read(c.getInputStream(), text -> {
                if (known[0]) { JSObject m = new JSObject(); m.put("text", text); notifyListeners("line", m); return; }
                synchronized (this) {
                    if (run != mine || key.length() < 16 || peer != null || !MessageDigest.isEqual(text.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8))) { close(c); return; }
                    peer = c;
                }
                try { c.setSoTimeout(0); } catch (IOException e) { /* the next read says so */ }
                known[0] = true;
                tell("connected");
            });
        } catch (IOException e) {
            // The same as an ordinary end.
        }
        close(c);
        boolean told;
        synchronized (this) { told = known[0] && peer == c; if (peer == c) peer = null; }
        if (told) tell("lost");
    }

    @PluginMethod
    public void send(PluginCall call) {
        String text = call.getString("text", "");
        Socket c;
        synchronized (this) { c = peer; }
        if (c == null) { call.reject("Not connected"); return; }
        writer.execute(() -> {
            try {
                c.getOutputStream().write((text + "\n").getBytes(StandardCharsets.UTF_8));
                call.resolve();
            } catch (IOException e) {
                close(c);
                call.reject("Not connected");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) { shut(); call.resolve(); }

    private synchronized void shut() {
        run++;
        Socket c = peer;
        peer = null;
        close(c);
        close(server);
        server = null;
        if (Build.VERSION.SDK_INT >= 26 && network != null) ((WifiManager.LocalOnlyHotspotReservation) network).close();
        network = null;
    }

    private static List<String> addresses() {
        List<String> out = new ArrayList<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) out.add(a.getHostAddress());
            }
        } catch (IOException | NullPointerException e) { /* none, then */ }
        return out;
    }

    private void tell(String what) { JSObject m = new JSObject(); m.put("what", what); notifyListeners("lane", m); }

    private static void close(Closeable c) { if (c != null) try { c.close(); } catch (IOException e) { /* closed already */ } }

    @Override protected void handleOnDestroy() { shut(); writer.shutdown(); }
}
