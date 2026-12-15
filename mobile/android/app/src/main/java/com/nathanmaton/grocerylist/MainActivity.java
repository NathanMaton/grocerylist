package com.nathanmaton.grocerylist;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private boolean webContentVisible;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> getBridge() != null && !webContentVisible);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView view) {
                view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        webContentVisible = true;
                    }
                });
            }

            @Override
            public void onReceivedError(WebView view) {
                webContentVisible = true;
            }
        });
        registerPlugin(PlayStorePlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null) {
                    WebView webView = getBridge().getWebView();
                    if ((getBridge().getLocalUrl() + "/privacy.html").equals(webView.getUrl())) {
                        if (webView.canGoBackOrForward(-1)) {
                            webView.goBackOrForward(-1);
                        } else {
                            webView.evaluateJavascript("window.location.replace('/')", null);
                        }
                        return;
                    }
                    if (webView.canGoBack()) {
                        webView.goBack();
                        return;
                    }
                }

                setEnabled(false);
                try {
                    getOnBackPressedDispatcher().onBackPressed();
                } finally {
                    setEnabled(true);
                }
            }
        });
    }
}
