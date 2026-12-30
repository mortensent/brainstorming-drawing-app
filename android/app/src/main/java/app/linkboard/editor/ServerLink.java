package app.linkboard.editor;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.Closeable;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.Reader;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The document server for the pages, which come from inside the app and cannot reach it themselves. Only its /api/ is
 * passed on. Long texts go over the bridge in pieces: part() before a request, more() after it.
 */
@CapacitorPlugin(name = "ServerLink")
public class ServerLink extends Plugin {
    static final String USUAL = "http://programming.tail26ef5.ts.net:4200";
    private static final int PIECE = 500_000;

    private final ExecutorService work = Executors.newCachedThreadPool();
    /** Answers that are still being read. One that nobody finishes makes room for newer ones. */
    private final Map<String, Reader> open = new LinkedHashMap<>();
    private int count;

    private SharedPreferences kept() {
        return getContext().getSharedPreferences("server", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        String name = Settings.Global.getString(getContext().getContentResolver(), Settings.Global.DEVICE_NAME);
        r.put("address", kept().getString("address", USUAL));
        r.put("device", name == null || name.isEmpty() ? Build.MODEL : name);
        call.resolve(r);
    }

    @PluginMethod
    public void setAddress(PluginCall call) {
        String t = call.getString("url", "").trim(), wrong = "That is not an address. It looks like http://my-server:4200";
        if (t.isEmpty()) { keep(call, ""); return; }
        if (!t.matches("(?i)[a-z]+://.*")) t = "http://" + t;
        URI u;
        try { u = URI.create(t); } catch (IllegalArgumentException e) { call.reject(wrong); return; }
        String scheme = String.valueOf(u.getScheme()).toLowerCase(Locale.ROOT), host = u.getHost();
        if (host == null || u.getUserInfo() != null || !scheme.matches("https?")) { call.reject(wrong); return; }
        host = host.toLowerCase(Locale.ROOT);
        if (scheme.equals("http") && !host.endsWith(".ts.net")) {
            call.reject("Android only allows http to a full Tailscale name, which ends in .ts.net. Use https for any other server.");
            return;
        }
        keep(call, scheme + "://" + host + (u.getPort() < 0 ? "" : ":" + u.getPort()));
    }

    private void keep(PluginCall call, String address) {
        kept().edit().putString("address", address).apply();
        JSObject r = new JSObject();
        r.put("url", address);
        call.resolve(r);
    }

    private File upload(String id) { return new File(getContext().getCacheDir(), "upload-" + id.replaceAll("[^a-z0-9]", "")); }

    @PluginMethod
    public void part(PluginCall call) {
        work.execute(() -> {
            try (FileOutputStream out = new FileOutputStream(upload(call.getString("id", "")), true)) {
                out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
                call.resolve();
            } catch (IOException e) {
                call.reject("There is no room to prepare this for the server");
            }
        });
    }

    @PluginMethod
    public void request(PluginCall call) { work.execute(() -> send(call)); }

    private void send(PluginCall call) {
        String path = call.getString("path", ""), method = call.getString("method", "GET"), address = kept().getString("address", USUAL), id = call.getString("upload"), body = call.getString("body");
        File file = id == null ? null : upload(id);
        if (!path.startsWith("/api/") || path.contains("..")) { call.reject("Not allowed"); return; }
        if (address.isEmpty()) { away(call, "none"); return; }
        try {
            HttpURLConnection c = (HttpURLConnection) URI.create(address + path).toURL().openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(120000);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestMethod(method);
            JSObject headers = call.getObject("headers", new JSObject());
            for (Iterator<String> k = headers.keys(); k.hasNext(); ) { String name = k.next(); c.setRequestProperty(name, headers.getString(name)); }
            if (file != null || body != null) {
                byte[] text = body == null ? null : body.getBytes(StandardCharsets.UTF_8);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(file != null ? file.length() : text.length);
                try (InputStream in = file != null ? new FileInputStream(file) : new ByteArrayInputStream(text); OutputStream out = c.getOutputStream()) {
                    byte[] piece = new byte[64 * 1024];
                    for (int n; (n = in.read(piece)) >= 0; ) out.write(piece, 0, n);
                }
            }
            answer(call, c);
        } catch (IOException | IllegalArgumentException e) {
            away(call, "off");
        } finally {
            if (file != null) file.delete();
        }
    }

    private void answer(PluginCall call, HttpURLConnection c) throws IOException {
        int status = c.getResponseCode();
        JSObject r = new JSObject(), headers = new JSObject();
        for (int i = 0; c.getHeaderField(i) != null; i++) {
            String k = c.getHeaderFieldKey(i);
            if (k != null && !k.matches("(?i)content-length|content-encoding|transfer-encoding|connection|set-cookie")) headers.put(k.toLowerCase(Locale.ROOT), c.getHeaderField(i));
        }
        r.put("status", status);
        r.put("headers", headers);
        InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
        if (in == null) { c.disconnect(); r.put("body", ""); call.resolve(r); return; }
        Reader text = new InputStreamReader(in, StandardCharsets.UTF_8);
        JSObject first = piece(text);
        r.put("body", first.getString("text"));
        if (Boolean.TRUE.equals(first.getBool("end"))) close(text);
        else synchronized (open) {
            String id = "r" + ++count;
            open.put(id, text);
            if (open.size() > 4) { String oldest = open.keySet().iterator().next(); close(open.remove(oldest)); }
            r.put("more", id);
        }
        call.resolve(r);
    }

    @PluginMethod
    public void more(PluginCall call) {
        work.execute(() -> {
            String id = call.getString("id", "");
            Reader text;
            synchronized (open) { text = open.get(id); }
            if (text == null) { call.reject("The answer is no longer there"); return; }
            try {
                JSObject r = piece(text);
                if (Boolean.TRUE.equals(r.getBool("end"))) { synchronized (open) { open.remove(id); } close(text); }
                call.resolve(r);
            } catch (IOException e) {
                synchronized (open) { open.remove(id); }
                close(text);
                call.reject("The connection was lost");
            }
        });
    }

    /** The next characters. A pair that makes one character is never cut in two. */
    static JSObject piece(Reader in) throws IOException {
        char[] held = new char[PIECE + 1];
        int n = 0;
        boolean end = false;
        while (n < PIECE) { int k = in.read(held, n, PIECE - n); if (k < 0) { end = true; break; } n += k; }
        if (!end && Character.isHighSurrogate(held[n - 1])) { int k = in.read(); if (k >= 0) held[n++] = (char) k; else end = true; }
        JSObject r = new JSObject();
        r.put("text", new String(held, 0, n));
        r.put("end", end);
        return r;
    }

    private static void away(PluginCall call, String why) {
        JSObject r = new JSObject(), headers = new JSObject();
        headers.put("x-linkboard", "away");
        headers.put("x-why", why);
        r.put("status", 503);
        r.put("headers", headers);
        r.put("body", "");
        call.resolve(r);
    }

    private static void close(Closeable c) { try { c.close(); } catch (IOException e) { /* gone already */ } }

    @Override protected void handleOnDestroy() { work.shutdown(); }
}
