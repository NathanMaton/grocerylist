package com.nathanmaton.grocerylist;

import static androidx.test.espresso.Espresso.pressBack;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PrivacyBackTest {
    @Test
    public void backFromPrivacyReturnsToPreviousScreen() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            openPage(scenario, "/signin");
            openPage(scenario, "/privacy.html");

            pressBack();

            waitForPage(scenario, "/signin");
        }
    }

    @Test
    public void backFromPrivacyWithoutHistoryReturnsToApp() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            openPage(scenario, "/privacy.html");
            scenario.onActivity(activity -> {
                var webView = activity.getBridge().getWebView();
                webView.clearHistory();
                assertFalse(webView.canGoBackOrForward(-1));
            });

            pressBack();

            waitForPage(scenario, "/");
        }
    }

    private static void openPage(ActivityScenario<MainActivity> scenario, String path) {
        scenario.onActivity(activity -> {
            var bridge = activity.getBridge();
            bridge.getWebView().loadUrl(bridge.getLocalUrl() + path);
        });
        waitForPage(scenario, path);
    }

    private static void waitForPage(ActivityScenario<MainActivity> scenario, String path) {
        AtomicBoolean loaded = new AtomicBoolean();
        for (long deadline = SystemClock.uptimeMillis() + 5000;
            !loaded.get() && SystemClock.uptimeMillis() < deadline;) {
            scenario.onActivity(activity -> {
                var bridge = activity.getBridge();
                var webView = bridge.getWebView();
                loaded.set(webView.getProgress() == 100 && (bridge.getLocalUrl() + path).equals(webView.getUrl()));
            });
            if (!loaded.get()) SystemClock.sleep(25);
        }
        assertTrue("Expected to see " + path, loaded.get());
    }
}
