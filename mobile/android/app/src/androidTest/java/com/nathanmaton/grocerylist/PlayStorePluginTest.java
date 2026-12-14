package com.nathanmaton.grocerylist;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PlayStorePluginTest {
    @Test
    public void installReferrerIsReadableFromTheWebApp() {
        String result = callPlugin("getInstallReferrer().then(r => 'ok:' + typeof r.referrer + ':' + typeof r.installBeginSeconds)");
        assertTrue(result, result.equals("ok:string:number") || result.equals("error:Install referrer is unavailable"));
    }

    @Test
    public void reviewRequestSettlesWithoutCrashing() {
        String result = callPlugin("requestReview().then(() => 'ok')");
        assertTrue(result, result.equals("ok") || result.equals("error:In-app review is unavailable"));
    }

    private static String callPlugin(String call) {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            String script = "window.__playStoreResult = undefined;"
                + "window.Capacitor.Plugins.PlayStore." + call
                + ".catch(e => 'error:' + e.message).then(r => { window.__playStoreResult = r; }); 'started'";
            AtomicReference<String> result = new AtomicReference<>();
            for (long deadline = SystemClock.uptimeMillis() + 5000; SystemClock.uptimeMillis() < deadline;) {
                AtomicReference<Boolean> ready = new AtomicReference<>(false);
                scenario.onActivity(activity -> ready.set(activity.getBridge().getWebView().getProgress() == 100));
                if (ready.get()) break;
                SystemClock.sleep(50);
            }
            scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(script, null));
            for (long deadline = SystemClock.uptimeMillis() + 15000;
                result.get() == null && SystemClock.uptimeMillis() < deadline;) {
                scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                    "window.__playStoreResult === undefined ? null : String(window.__playStoreResult)",
                    value -> { if (!"null".equals(value)) result.set(value.replaceAll("^\"|\"$", "")); }));
                SystemClock.sleep(100);
            }
            assertNotNull("PlayStore plugin call did not settle", result.get());
            return result.get();
        }
    }
}
