package app.linkboard.editor;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.Closeable;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Waits for the laptop to connect over classic Bluetooth (RFCOMM), and passes lines of text both ways.
 * One laptop at a time. A new connection takes the place of the old one, because a laptop that went out of
 * range comes back before the old connection is known to be gone.
 */
@SuppressLint("MissingPermission") // open() asks first, and nothing else runs before it
@CapacitorPlugin(name = "BluetoothLink", permissions = {
    @Permission(alias = "nearby", strings = {Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE})
})
public class BluetoothLink extends Plugin {
    /** The same number is in desktop/main.js. */
    static final UUID SERVICE = UUID.fromString("9ae6350d-ff5e-4ade-b04f-3350c2e5d2e4");

    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private BluetoothServerSocket server;
    private BluetoothSocket peer;
    private int count;

    private BluetoothAdapter adapter() {
        BluetoothManager m = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return m == null ? null : m.getAdapter();
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 31 || getPermissionState("nearby") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void state(PluginCall call) {
        BluetoothAdapter a = adapter();
        JSObject r = new JSObject();
        r.put("supported", a != null);
        r.put("allowed", allowed());
        r.put("on", a != null && a.isEnabled());
        if (a != null && allowed()) r.put("name", a.getName());
        synchronized (this) { r.put("open", server != null); }
        call.resolve(r);
    }

    @PluginMethod
    public void allow(PluginCall call) {
        if (allowed()) state(call);
        else requestPermissionForAlias("nearby", call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) { state(call); }

    /** For a page that takes over from another one: the connection outlives the page, so changing app does not end it. */
    @PluginMethod
    public void resume(PluginCall call) {
        JSObject r = new JSObject();
        BluetoothSocket c;
        synchronized (this) {
            c = peer;
            r.put("open", server != null);
            if (c != null) r.put("n", count);
        }
        if (c != null) r.put("name", c.getRemoteDevice().getName());
        call.resolve(r);
    }

    /** Starts afresh, whatever an earlier page left behind. */
    @PluginMethod
    public void open(PluginCall call) {
        BluetoothAdapter a = adapter();
        if (a == null || !allowed() || !a.isEnabled()) { call.reject("Bluetooth is not ready", a == null ? "NONE" : allowed() ? "OFF" : "NOT_ALLOWED"); return; }
        shut();
        BluetoothServerSocket s;
        try {
            s = a.listenUsingRfcommWithServiceRecord("Linkboard", SERVICE);
        } catch (IOException e) {
            call.reject("Bluetooth did not start listening: " + e.getMessage(), "FAILED");
            return;
        }
        synchronized (this) { server = s; }
        new Thread(() -> accept(s), "link-accept").start();
        awake(true);
        call.resolve();
    }

    private void accept(BluetoothServerSocket s) {
        while (true) {
            BluetoothSocket c;
            try {
                c = s.accept();
            } catch (IOException e) {
                boolean mine;
                synchronized (this) { mine = server == s; if (mine) server = null; }
                close(s);
                if (mine) tell("stopped", 0, null);
                return;
            }
            int n;
            synchronized (this) {
                if (server != s) { close(c); return; }
                close(peer);
                peer = c;
                n = ++count;
            }
            tell("connected", n, c.getRemoteDevice().getName());
            new Thread(() -> read(c, n), "link-read").start();
        }
    }

    private void read(BluetoothSocket c, int n) {
        try {
            Lines.read(c.getInputStream(), text -> {
                JSObject m = new JSObject();
                m.put("n", n);
                m.put("text", text);
                notifyListeners("line", m);
            });
        } catch (IOException e) {
            // The same as an ordinary end: the laptop is gone.
        }
        synchronized (this) { if (peer == c) peer = null; }
        close(c);
        tell("lost", n, null);
    }

    /** Answers once the line has been handed to the radio, so the page never gets far ahead of it. */
    @PluginMethod
    public void send(PluginCall call) {
        String text = call.getString("text", "");
        BluetoothSocket c;
        synchronized (this) { c = peer; }
        if (c == null) { call.reject("Not connected", "LOST"); return; }
        writer.execute(() -> {
            try {
                c.getOutputStream().write((text + "\n").getBytes(StandardCharsets.UTF_8));
                call.resolve();
            } catch (IOException e) {
                close(c);
                call.reject("Not connected", "LOST");
            }
        });
    }

    /** Lets go of a laptop that has stopped answering. It can connect again. */
    @PluginMethod
    public void drop(PluginCall call) {
        synchronized (this) { close(peer); }
        call.resolve();
    }

    @PluginMethod
    public void close(PluginCall call) {
        shut();
        awake(false);
        call.resolve();
    }

    @PluginMethod
    public void turnOn(PluginCall call) {
        startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "asked");
    }

    @PluginMethod
    public void showToOthers(PluginCall call) {
        startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
            .putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180), "asked");
    }

    @ActivityCallback
    private void asked(PluginCall call, ActivityResult result) { if (call != null) state(call); }

    @PluginMethod
    public void settings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
        call.resolve();
    }

    private void tell(String what, int n, String name) {
        JSObject m = new JSObject();
        m.put("what", what);
        m.put("n", n);
        if (name != null) m.put("name", name);
        notifyListeners("link", m);
    }

    /** The screen stays on while a laptop may be following it. */
    private void awake(boolean on) {
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    private synchronized void shut() {
        BluetoothServerSocket s = server;
        server = null;
        close(s);
        close(peer);
        peer = null;
    }

    private static void close(Closeable c) {
        if (c != null) try { c.close(); } catch (IOException e) { /* already closed */ }
    }

    @Override protected void handleOnDestroy() {
        shut();
        writer.shutdown();
    }
}
