package app.linkboard.editor;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Log;
import androidx.core.content.FileProvider;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

/** Sideloaded releases only. All network and APK work stays off the UI thread. */
public final class Updates extends BroadcastReceiver {
    private static final String BASE = "https://programming.tail26ef5.ts.net:5100/linkboard-updates/";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static Activity current;
    private static volatile boolean active;
    private static boolean checking, installing, prompted;
    private static long nextCheck;
    private static PackageInfo ready;
    interface Result { void send(String state, String version); }
    private static final java.util.List<Result> requests = new java.util.ArrayList<>();

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("updates", Context.MODE_PRIVATE);
    }
    private static File apk(Context c) { return new File(c.getCacheDir(), "linkboard-update.apk"); }

    static void resume(Activity a) {
        current = a;
        active = true;
        if (ready != null) { offer(a, false); return; }
        if (checking || installing || SystemClock.elapsedRealtime() < nextCheck) return;
        startCheck(a.getApplicationContext());
    }

    // Ignore the hourly throttle, but share a download already in progress.
    static void checkNow(Context c, Result result) {
        if (installing) { result.send("installing", ""); return; }
        if (ready != null && apk(c).isFile()) {
            reportReady(c, result);
            return;
        }
        ready = null;
        requests.add(result);
        if (!checking) startCheck(c);
    }

    private static void reportReady(Context c, Result result) {
        boolean needsAction = !allowed(c) || manual(c);
        result.send(needsAction ? "confirm" : "ready", ready.versionName);
        if (active && needsAction) offer(current, true);
    }

    private static void startCheck(Context c) {
        checking = true;
        worker.execute(() -> {
            PackageInfo found = null;
            boolean failed = false;
            try {
                found = check(c);
            } catch (Exception e) {
                Log.i("LinkboardUpdates", "Retry on a later resume", e);
                failed = true;
            }
            PackageInfo update = found;
            boolean error = failed;
            main.post(() -> {
                checking = false;
                nextCheck = SystemClock.elapsedRealtime() + (error ? 60000 : 3600000);
                ready = update;
                for (Result request : requests) {
                    if (update == null) request.send(error ? "error" : "current", "");
                    else reportReady(c, request);
                }
                requests.clear();
                if (update == null) return;
                if (active) offer(current, false);
                else schedule(c);
            });
        });
    }

    static void stop(Activity a) {
        if (current != a) return;
        current = null;
        active = false;
        schedule(a.getApplicationContext());
    }

    private static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }
    private static boolean manual(Context c) {
        return Build.VERSION.SDK_INT < 31 || prefs(c).getInt("confirm", 0) == ready.versionCode;
    }

    private static void offer(Activity a, boolean requested) {
        if ((!requested && prompted) || installing || a.isFinishing() || a.isDestroyed()) return;
        boolean permission = !allowed(a);
        if (!permission && !manual(a)) return;
        if (!requested && prefs(a).getLong(permission ? "permissionLater" : "later", 0) > System.currentTimeMillis()) return;
        prompted = true;
        new AlertDialog.Builder(a)
            .setTitle("Linkboard " + ready.versionName + " is ready")
            .setMessage(permission ? "Allow Linkboard to install its own signed updates. Updates install after you leave the app when Android permits."
                : "Android needs your confirmation. Finish your work before updating.")
            .setPositiveButton(permission ? "Open settings" : "Update", (d, which) -> {
                try {
                    if (permission) {
                        defer(a);
                        a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + a.getPackageName())));
                        prompted = false;
                    } else {
                        Uri uri = FileProvider.getUriForFile(a, a.getPackageName()+".fileprovider", apk(a));
                        a.startActivity(new Intent(Intent.ACTION_VIEW)
                            .setDataAndType(uri, "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                    }
                } catch (ActivityNotFoundException | SecurityException e) {
                    Log.w("LinkboardUpdates", "Installer unavailable", e);
                }
            })
            .setNegativeButton("Later", (d, which) -> defer(a))
            .setOnCancelListener(d -> defer(a)).show();
    }

    private static void defer(Context c) {
        prefs(c).edit().putLong(allowed(c) ? "later" : "permissionLater", System.currentTimeMillis()+86400000).apply();
        prompted = false;
    }

    private static void schedule(Context c) {
        main.postDelayed(() -> {
            if (active || ready == null || installing || !allowed(c) || manual(c)) return;
            installing = true;
            int code = ready.versionCode;
            worker.execute(() -> {
                try {
                    if (!active && install(c, code)) return;
                } catch (Exception e) {
                    Log.w("LinkboardUpdates", "Automatic install failed", e);
                    prefs(c).edit().putInt("confirm", code).apply();
                }
                main.post(() -> installing = false);
            });
        }, 3000);
    }

    private static HttpURLConnection open(String path) throws IOException {
        HttpURLConnection h = (HttpURLConnection)new URL(BASE + path).openConnection();
        h.setInstanceFollowRedirects(false);
        h.setUseCaches(false);
        h.setConnectTimeout(6000);
        h.setReadTimeout(20000);
        if (h.getResponseCode() != 200) {
            h.disconnect();
            throw new IOException("Update service unavailable");
        }
        return h;
    }

    private static PackageInfo check(Context c) throws Exception {
        PackageManager pm = c.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = pm.getPackageInfo(c.getPackageName(), flags);
        File file = apk(c);
        if (file.exists()) {
            PackageInfo cached = verified(pm, flags, installed, file);
            if (cached != null) return cached;
            file.delete();
        }
        HttpURLConnection h = open("latest.json");
        JSONObject release;
        try (InputStream in = h.getInputStream()) {
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            int b;
            while ((b=in.read()) != -1) {
                if (data.size() >= 2048) throw new IOException("Oversize manifest");
                data.write(b);
            }
            release = new JSONObject(data.toString("UTF-8"));
        } finally { h.disconnect(); }
        int code = release.getInt("code");
        if (code <= installed.versionCode) return null;
        String version = release.getString("version");
        long bytes = release.getLong("bytes");
        if (!version.matches("[0-9]+(\\.[0-9]+){1,2}") || bytes <= 0 || bytes > 200000000)
            throw new IOException("Invalid release");
        File temp = new File(c.getCacheDir(), "linkboard-part.apk");
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            h = open("Linkboard-" + version + ".apk");
            try (InputStream in = h.getInputStream(); FileOutputStream out = new FileOutputStream(temp)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n=in.read(buf)) != -1) {
                    if ((bytes-=n) < 0) throw new IOException("Oversize download");
                    out.write(buf,0,n);
                    digest.update(buf,0,n);
                }
            } finally { h.disconnect(); }
            String hash = android.util.Base64.encodeToString(digest.digest(), android.util.Base64.NO_WRAP);
            if (bytes != 0 || !hash.equals(release.getString("sha256"))) throw new IOException("Download mismatch");
            PackageInfo info = verified(pm, flags, installed, temp);
            if (info == null || info.versionCode != code || !version.equals(info.versionName) || !temp.renameTo(file))
                throw new IOException("Invalid APK");
            return info;
        } finally { temp.delete(); }
    }

    private static Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.signingInfo.getApkContentsSigners() : info.signatures;
    }
    private static PackageInfo verified(PackageManager pm, int flags, PackageInfo installed, File file) {
        PackageInfo info = pm.getPackageArchiveInfo(file.getPath(), flags);
        if (info == null || !installed.packageName.equals(info.packageName) || info.versionCode <= installed.versionCode
                || info.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT) return null;
        Signature[] keys = signers(installed);
        return keys != null && keys.length > 0 && Arrays.equals(keys, signers(info)) ? info : null;
    }

    private static boolean install(Context c, int code) throws IOException {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(c.getPackageName());
        params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(params);
        boolean submitted = false;
        try (PackageInstaller.Session session = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk(c)); OutputStream out = session.openWrite("base.apk",0,apk(c).length())) {
                byte[] buf = new byte[65536];
                int n;
                while ((n=in.read(buf)) != -1) out.write(buf,0,n);
                session.fsync(out);
            }
            if (active) return false;
            Intent result = new Intent(c, Updates.class).putExtra("code", code);
            session.commit(PendingIntent.getBroadcast(c,id,result,PendingIntent.FLAG_MUTABLE).getIntentSender());
            submitted = true;
            return true;
        } finally { if (!submitted) pi.abandonSession(id); }
    }

    @Override public void onReceive(Context c, Intent result) {
        installing = false;
        int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_SUCCESS) {
            apk(c).delete();
            return;
        }
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            int id = result.getIntExtra(PackageInstaller.EXTRA_SESSION_ID,-1);
            try { c.getPackageManager().getPackageInstaller().abandonSession(id); }
            catch (RuntimeException ignored) { /* Session already closed. */ }
        }
        prefs(c).edit().putInt("confirm",result.getIntExtra("code",0)).apply();
        prompted = false;
    }
}
