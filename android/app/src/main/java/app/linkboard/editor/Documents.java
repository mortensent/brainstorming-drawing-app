package app.linkboard.editor;

import android.app.Activity;
import android.content.Intent;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

// Android's document picker grants access only to the file chosen for this export.
@CapacitorPlugin(name = "Documents")
public class Documents extends Plugin {
    private OutputStream stream;
    private boolean busy;

    @PluginMethod
    public synchronized void create(PluginCall call) {
        if (busy) {
            call.reject("Another export is in progress.");
            return;
        }
        String type = call.getString("type", "");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type.isEmpty() ? "application/octet-stream" : type)
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "Linkboard"));
        busy = true;
        try {
            startActivityForResult(call, intent, "selected");
        } catch (RuntimeException e) {
            busy = false;
            call.reject("Could not open file picker.", e);
        }
    }

    @ActivityCallback
    private synchronized void selected(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        if (call == null || result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            busy = false;
            if (call != null) call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        try {
            stream = getContext().getContentResolver().openOutputStream(data.getData(), "wt");
            if (stream == null) throw new IOException("No output stream");
            call.resolve();
        } catch (IOException | SecurityException e) {
            busy = false;
            call.reject("Could not open selected file.", e);
        }
    }

    @PluginMethod
    public synchronized void write(PluginCall call) {
        if (stream == null) {
            call.reject("No file selected.");
            return;
        }
        try {
            stream.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("File write failed.", e);
        }
    }

    @PluginMethod
    public synchronized void finish(PluginCall call) {
        try {
            closeStream();
            call.resolve();
        } catch (IOException e) {
            call.reject("File close failed.", e);
        }
    }

    private synchronized void closeStream() throws IOException {
        OutputStream out = stream;
        stream = null;
        busy = false;
        if (out != null) out.close();
    }

    @Override protected void handleOnDestroy() {
        try { closeStream(); } catch (IOException ignored) {}
    }
}
