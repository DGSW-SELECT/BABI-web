package kr.prot.babi.demo;

import android.content.Intent;
import android.media.AudioFormat;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "LiveCaption")
public class LiveCaptionPlugin extends Plugin {
 private SpeechRecognizer recognizer;
 private ParcelFileDescriptor reader;
 private OutputStream writer;
 private ExecutorService audioWriter;
 private void cleanup() {
  if (recognizer != null) { recognizer.cancel(); recognizer.destroy(); recognizer = null; }
  try { if (writer != null) writer.close(); } catch (Exception ignored) {}
  try { if (reader != null) reader.close(); } catch (Exception ignored) {}
  writer = null; reader = null;
  if (audioWriter != null) { audioWriter.shutdownNow(); audioWriter = null; }
 }
 private void error(String reason) { JSObject data = new JSObject(); data.put("reason", reason); notifyListeners("captionError", data); }
 private void publish(Bundle data, boolean isFinal) {
  ArrayList<String> values = data == null ? null : data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  if (values == null || values.isEmpty()) return;
  JSObject result = new JSObject(); result.put("text", values.get(0)); result.put("isFinal", isFinal); notifyListeners("caption", result);
 }
 @PluginMethod public void start(PluginCall call) {
  getActivity().runOnUiThread(() -> {
   cleanup();
   if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) { call.reject("On-device recognition unavailable"); return; }
   try {
    ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe(); reader = pipe[0]; writer = new ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]);
    audioWriter = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<Runnable>(16), new ThreadPoolExecutor.DiscardPolicy());
    recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
    recognizer.setRecognitionListener(new RecognitionListener() {
     public void onReadyForSpeech(Bundle p) {} public void onBeginningOfSpeech() {} public void onRmsChanged(float x) {} public void onBufferReceived(byte[] x) {} public void onEndOfSpeech() {}
     public void onError(int code) { error("recognition:" + code); cleanup(); }
     public void onResults(Bundle results) { publish(results, true); cleanup(); }
     public void onPartialResults(Bundle results) { publish(results, false); }
     public void onEvent(int type, Bundle params) {}
    });
    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR");
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, reader);
    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, call.getInt("sampleRate", 16000));
    recognizer.startListening(intent); call.resolve();
   } catch (Exception e) { cleanup(); call.reject("Failed to start on-device recognition", e); }
  });
 }
 @PluginMethod public void write(PluginCall call) {
  String value = call.getString("audio"); OutputStream output = writer; ExecutorService queue = audioWriter;
  if (value != null && output != null && queue != null && !queue.isShutdown()) {
   byte[] bytes = Base64.decode(value, Base64.DEFAULT);
   try { queue.execute(() -> { try { output.write(bytes); } catch (Exception ignored) {} }); } catch (Exception ignored) {}
  }
  call.resolve();
 }
 @PluginMethod public void stop(PluginCall call) { getActivity().runOnUiThread(() -> { cleanup(); call.resolve(); }); }
 @Override protected void handleOnDestroy() { cleanup(); super.handleOnDestroy(); }
}
