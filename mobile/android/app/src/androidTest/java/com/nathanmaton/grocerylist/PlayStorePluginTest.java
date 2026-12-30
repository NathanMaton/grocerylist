package com.nathanmaton.grocerylist;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PlayStorePluginTest {
    private static final Uri CUSTOM_LISTING = Uri.parse(
        "https://play.google.com/store/apps/details?id=com.nathanmaton.healthtracker&listing=run-and-lift");

    @Test
    public void listingUsesThePlayStoreWithTheFullUrl() {
        List<Intent> intents = new ArrayList<>();
        PlayStorePlugin.launchListing(CUSTOM_LISTING, intents::add);

        assertEquals(1, intents.size());
        assertEquals(Intent.ACTION_VIEW, intents.get(0).getAction());
        assertEquals(CUSTOM_LISTING, intents.get(0).getData());
        assertEquals("com.android.vending", intents.get(0).getPackage());
    }

    @Test
    public void listingRetriesTheSameUrlWithoutAPackageWhenPlayStoreIsMissing() {
        List<Intent> intents = new ArrayList<>();
        PlayStorePlugin.launchListing(CUSTOM_LISTING, intent -> {
            intents.add(intent);
            if (intents.size() == 1) throw new ActivityNotFoundException();
        });

        assertEquals(2, intents.size());
        assertEquals("com.android.vending", intents.get(0).getPackage());
        assertEquals(Intent.ACTION_VIEW, intents.get(1).getAction());
        assertEquals(CUSTOM_LISTING, intents.get(1).getData());
        assertNull(intents.get(1).getPackage());
    }

    @Test
    public void listingPropagatesFailureWhenBothHandlersAreMissing() {
        List<Intent> intents = new ArrayList<>();
        assertThrows(ActivityNotFoundException.class, () -> PlayStorePlugin.launchListing(CUSTOM_LISTING, intent -> {
            intents.add(intent);
            throw new ActivityNotFoundException();
        }));
        assertEquals(2, intents.size());
    }

    @Test
    public void listingRejectsMissingAndUnrelatedUrlsFromTheWebApp() {
        String error = "error:Invalid Google Play listing URL";
        assertEquals(error, callPlugin("openListing({}).then(() => 'ok')"));
        assertEquals(error, callPlugin("openListing({url: 'https://play.google.com/store/apps/details?id=other.app'}).then(() => 'ok')"));
    }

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
