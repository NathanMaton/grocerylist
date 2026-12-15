package com.nathanmaton.grocerylist;

import android.os.RemoteException;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.android.installreferrer.api.ReferrerDetails;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "PlayStore")
public class PlayStorePlugin extends Plugin {
    @PluginMethod
    public void requestReview(PluginCall call) {
        ReviewManager manager = ReviewManagerFactory.create(getContext());
        manager.requestReviewFlow().addOnCompleteListener(request -> {
            if (!request.isSuccessful() || getActivity() == null) {
                call.reject("In-app review is unavailable");
                return;
            }
            manager.launchReviewFlow(getActivity(), request.getResult()).addOnCompleteListener(flow -> call.resolve());
        });
    }

    @PluginMethod
    public void getInstallReferrer(PluginCall call) {
        InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        AtomicBoolean settled = new AtomicBoolean();
        try {
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int responseCode) {
                    if (!settled.compareAndSet(false, true)) return;
                    try {
                        if (responseCode != InstallReferrerClient.InstallReferrerResponse.OK) {
                            call.reject("Install referrer is unavailable", String.valueOf(responseCode));
                            return;
                        }
                        ReferrerDetails details = client.getInstallReferrer();
                        JSObject result = new JSObject();
                        result.put("referrer", details.getInstallReferrer());
                        result.put("installBeginSeconds", details.getInstallBeginTimestampSeconds());
                        call.resolve(result);
                    } catch (RemoteException | RuntimeException error) {
                        call.reject("Install referrer is unavailable", error);
                    } finally {
                        client.endConnection();
                    }
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    if (settled.compareAndSet(false, true)) call.reject("Install referrer is unavailable");
                }
            });
        } catch (RuntimeException error) {
            if (settled.compareAndSet(false, true)) call.reject("Install referrer is unavailable", error);
        }
    }
}
