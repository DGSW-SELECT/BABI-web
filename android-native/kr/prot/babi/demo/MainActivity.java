package kr.prot.babi.demo;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LiveCaptionPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
