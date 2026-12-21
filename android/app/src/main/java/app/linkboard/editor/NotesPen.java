package app.linkboard.editor;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NotesPen")
public class NotesPen extends Plugin {
    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        String mode = call.getString("mode", "notes");
        int penMode = !enabled ? MainActivity.PEN_OFF : "editor".equals(mode) ? MainActivity.PEN_EDITOR : MainActivity.PEN_NOTES;
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).setPenMode(penMode);
            call.resolve();
        });
    }

    @Override protected void handleOnDestroy() {
        ((MainActivity) getActivity()).setPenMode(MainActivity.PEN_OFF);
    }
}
