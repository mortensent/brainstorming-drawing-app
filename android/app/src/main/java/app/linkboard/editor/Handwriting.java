package app.linkboard.editor;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.common.MlKitException;
import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognition;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModel;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModelIdentifier;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizer;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizerOptions;
import com.google.mlkit.vision.digitalink.recognition.Ink;
import org.json.JSONArray;
import org.json.JSONException;

@CapacitorPlugin(name = "Handwriting")
public class Handwriting extends Plugin {
    @PluginMethod
    public void recognize(PluginCall call) {
        try {
            DigitalInkRecognitionModelIdentifier language =
                DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US");
            if (language == null) {
                call.reject("English recognition is unavailable.");
                return;
            }
            DigitalInkRecognitionModel model = DigitalInkRecognitionModel.builder(language).build();
            Ink.Builder ink = Ink.builder();
            JSONArray lines = call.getArray("strokes");
            if (lines == null || lines.length() == 0) {
                call.reject("Select some handwriting first.");
                return;
            }
            for (int i = 0; i < lines.length(); i++) {
                JSONArray points = lines.getJSONArray(i);
                Ink.Stroke.Builder stroke = Ink.Stroke.builder();
                for (int j = 0; j < points.length(); j++) {
                    JSONArray point = points.getJSONArray(j);
                    stroke.addPoint(Ink.Point.create((float) point.getDouble(0), (float) point.getDouble(1)));
                }
                ink.addStroke(stroke.build());
            }
            RemoteModelManager manager = RemoteModelManager.getInstance();
            manager.isModelDownloaded(model).addOnSuccessListener(ready -> {
                if (ready) {
                    read(call, model, ink.build());
                } else {
                    manager.download(model, new DownloadConditions.Builder().build())
                        .addOnSuccessListener(unused -> read(call, model, ink.build()))
                        .addOnFailureListener(e -> call.reject("English model download failed. Check your connection and retry.", e));
                }
            }).addOnFailureListener(e -> call.reject("Could not check the English model.", e));
        } catch (MlKitException | JSONException | IllegalArgumentException e) {
            call.reject("Could not prepare handwriting.", e);
        }
    }

    private void read(PluginCall call, DigitalInkRecognitionModel model, Ink ink) {
        DigitalInkRecognizer reader = DigitalInkRecognition.getClient(
            DigitalInkRecognizerOptions.builder(model).build());
        reader.recognize(ink).addOnSuccessListener(result -> {
            if (result.getCandidates().isEmpty()) {
                call.reject("No text recognised. Try selecting one line.");
                return;
            }
            call.resolve(new JSObject().put("text", result.getCandidates().get(0).getText()));
        }).addOnFailureListener(e -> call.reject("Recognition failed. Try one line.", e))
          .addOnCompleteListener(task -> reader.close());
    }
}
