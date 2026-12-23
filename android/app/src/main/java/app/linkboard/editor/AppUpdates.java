package app.linkboard.editor;

import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppUpdates")
public class AppUpdates extends Plugin {
    @PluginMethod
    public void installed(PluginCall call) {
        Context c = getContext();
        try {
            String version = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
            JSObject result = new JSObject();
            result.put("version", version);
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Version unavailable", e);
        }
    }

    @PluginMethod
    public void check(PluginCall call) {
        getActivity().runOnUiThread(() -> Updates.checkNow(getContext().getApplicationContext(), (state, version) -> {
            JSObject result = new JSObject();
            result.put("state", state);
            result.put("version", version);
            call.resolve(result);
        }));
    }
}
