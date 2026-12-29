package app.linkboard.editor;

import android.os.Bundle;
import android.view.MotionEvent;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onResume() {
        super.onResume();
        Updates.resume(this);
    }

    @Override public void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) Updates.stop(this);
    }

    @Override
    public void onCreate(Bundle state) {
        registerPlugin(Documents.class);
        registerPlugin(AppUpdates.class);
        registerPlugin(NotesPen.class);
        registerPlugin(Handwriting.class);
        registerPlugin(BluetoothLink.class);
        registerPlugin(WifiLane.class);
        registerPlugin(ServerLink.class);
        super.onCreate(state);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            // The page closes its top layer first (menus, dialogs, presentations,
            // drawers, Side quest's scene view). Only an empty stack leaves the page.
            @Override public void handleOnBackPressed() {
                android.webkit.WebView web = bridge.getWebView();
                web.evaluateJavascript("typeof appBack==='function'&&appBack()", handled -> {
                    if ("true".equals(handled)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }

    // Samsung's barrel-button contact actions (Chromium SPenSupport).
    private static final int PEN_DOWN = 211, PEN_UP = 212, PEN_MOVE = 213, PEN_CANCEL = 214;
    // Notes: a side-button stroke erases. Editor: it opens menus, lassoes and nudges.
    static final int PEN_OFF = 0, PEN_NOTES = 1, PEN_EDITOR = 2;
    private int penMode = PEN_OFF;
    private boolean notesEnabled;
    private int erasingId = -1;
    private final int[] webOrigin = new int[2];

    void setPenMode(int mode) {
        if (mode != penMode) cancelContact();
        penMode = mode;
        notesEnabled = mode == PEN_NOTES;
        erasingId = -1;
        barrelDown = false;
    }

    private boolean barrelDown;
    private static final int BARREL = MotionEvent.BUTTON_STYLUS_PRIMARY
        | MotionEvent.BUTTON_STYLUS_SECONDARY | MotionEvent.BUTTON_SECONDARY;

    private void setBarrel(boolean down) {
        if (!notesEnabled || bridge == null || barrelDown == down) return;
        barrelDown = down;
        bridge.getWebView().evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('linkboard-pen-button',{detail:" + down + "}))", null);
    }

    private void trackStylus(MotionEvent event) {
        int action = event.getActionMasked();
        for (int i = 0; i < event.getPointerCount(); i++) {
            if (event.getToolType(i) != MotionEvent.TOOL_TYPE_STYLUS) continue;
            boolean down = (event.getButtonState() & BARREL) != 0;
            if ((event.getActionButton() & BARREL) != 0) {
                if (action == MotionEvent.ACTION_BUTTON_PRESS) down = true;
                if (action == MotionEvent.ACTION_BUTTON_RELEASE) down = false;
            }
            setBarrel(action != MotionEvent.ACTION_CANCEL && down);
            break;
        }
    }

    private void sendContact(String phase, float x, float y) {
        bridge.getWebView().evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('" + (penMode == PEN_EDITOR ? "linkboard-barrel-contact" : "linkboard-erase-contact")
            + "',{detail:{phase:'"
            + phase + "',x:" + x + ",y:" + y + "}}))", null);
    }

    private void cancelContact() {
        if (erasingId != -1 && bridge != null) sendContact("cancel", 0, 0);
        erasingId = -1;
    }

    // A button-held stroke may never reach Chromium. Capture just that contact
    // in editable Notes, leaving normal pressure, hover and diagram tools alone.
    private boolean routeEraser(MotionEvent e) {
        if (penMode == PEN_OFF || bridge == null) return false;
        int action = e.getActionMasked();
        boolean samsung = action >= PEN_DOWN && action <= PEN_CANCEL;
        if (action == MotionEvent.ACTION_CANCEL || action == PEN_CANCEL) {
            boolean hadContact = erasingId != -1;
            cancelContact();
            setBarrel(false);
            return hadContact || samsung;
        }
        boolean start = action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN
            || action == PEN_DOWN;
        int index = e.getActionIndex();
        if (start && (samsung || e.getToolType(index) == MotionEvent.TOOL_TYPE_STYLUS)
                && (samsung || barrelDown || (e.getButtonState() & BARREL) != 0)) {
            cancelContact();
            erasingId = e.getPointerId(index);
            setBarrel(true);
        }
        if (erasingId == -1) return false;
        int i = e.findPointerIndex(erasingId);
        if (i < 0) {
            cancelContact();
            return false;
        }
        boolean end = action == PEN_UP || action == MotionEvent.ACTION_UP
            || (action == MotionEvent.ACTION_POINTER_UP && index == i);
        if (start && index != i) return true;
        if (!start && !end && action != MotionEvent.ACTION_MOVE && action != PEN_MOVE) return true;
        android.webkit.WebView web = bridge.getWebView();
        web.getLocationInWindow(webOrigin);
        // Activity coordinates are window pixels. Send viewport fractions so
        // display density and the system bar insets don't shift the hit point.
        if (web.getWidth() > 0 && web.getHeight() > 0) {
            float x = (e.getX(i) - webOrigin[0]) / web.getWidth();
            float y = (e.getY(i) - webOrigin[1]) / web.getHeight();
            sendContact(start ? "down" : end ? "up" : "move", x, y);
        }
        if (end) {
            erasingId = -1;
            setBarrel(false);
        }
        return true;
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        if (routeEraser(event)) return true;
        if (notesEnabled) trackStylus(event);
        return super.dispatchTouchEvent(event);
    }

    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action >= PEN_DOWN && action <= PEN_CANCEL && routeEraser(event)) return true;
        if (notesEnabled) trackStylus(event);
        return super.dispatchGenericMotionEvent(event);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) { cancelContact(); setBarrel(false); }
    }
}
