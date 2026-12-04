## Running React on Replit

[React](https://reactjs.org/) is a popular JavaScript library for building user interfaces.

[Vite](https://vitejs.dev/) is a blazing fast frontend build tool that includes features like Hot Module Reloading (HMR), optimized builds, and TypeScript support out of the box.

Using the two in conjunction is one of the fastest ways to build a web app.

### Getting Started
- Hit run
- Edit [App.tsx](#src/App.tsx) and watch it live update!

By default, Replit runs the `dev` script, but you can configure it by changing the `run` field in the [configuration file](#.replit). Here are the vite docs for [serving production websites](https://vitejs.dev/guide/build.html).

## Android (Out of Broccoli)

Install Node.js 22+, JDK 21, and Android SDK Platform 36. Set `ANDROID_HOME` to your SDK directory, then run `npm ci` from the repo root.

- `npm run android:debug` builds `mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
- `npm run android:release` builds the signed Play bundle at `mobile/android/app/build/outputs/bundle/release/app-release.aab`. Set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in your shell. Keep the keystore and passwords out of the repository.
- `npm run android:test` checks the build commands and signing inputs.

Android uses Google's Credential Manager rather than the web popup and signs in to the same Firebase project (`test-2fb7c`). Before testing sign-in:

1. In [Firebase project settings](https://console.firebase.google.com/project/test-2fb7c/settings/general), register Android package `com.nathanmaton.grocerylist`. Add the SHA-1 of the signing certificate for each APK you install, and the Play **app signing** SHA-1 for Play installs. For a built APK, get the SHA-1 with `apksigner verify --print-certs mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
2. Set `VITE_FIREBASE_API_KEY` from the web app's Firebase SDK configuration. Use the same `VITE_FIREBASE_*` values as the deployed web app, including its storage bucket for legacy account-data deletion. Set these values in the shell or in the ignored root `.env.android.local`.
3. Find the **Web application** OAuth client ID in [Google Cloud credentials](https://console.cloud.google.com/apis/credentials?project=test-2fb7c) and set `VITE_GOOGLE_WEB_CLIENT_ID` alongside the Firebase settings. Do not use the Android client ID or a client secret. The JavaScript app still owns the Firebase session, so the Android build does not need `google-services.json` or a custom OAuth redirect.

A debug build can launch without Firebase or Google configuration, but grocery lists and sign-in are unavailable. The release command requires both the Firebase Web API key and the Google Web client ID.

### Grocery sharing rules tests

Run the authorization tests with JDK 21 and the local Firebase Auth and Firestore emulators:

```sh
npx --yes firebase-tools@14.20.0 emulators:exec --config firebase.grocery-emulator.json --project demo-grocerylist --only auth,firestore 'npm test'
```

`firestore.grocery.rules` covers grocery lists, items, and the user profiles used for sharing. It also preserves legacy post access and permits users to delete their own posts during account deletion. Before publishing, compare against the active Firestore policy again (including any overlapping wildcard grants) and preserve any intervening rules changes. Publish only after the matching app with exact-email sharing is available to users.

After approval and that release gate, an authorized operator can publish only Firestore rules from the repo root:

```sh
npx --yes firebase-tools@14.20.0 deploy --only firestore:rules --project test-2fb7c --config firebase.grocery-emulator.json
```

Profiles are private to their owners. Sharing uses an authenticated exact-email lookup in `userLookup` (no collection listing), whose entries contain only a UID and can be published only by the matching verified account. This uses Firestore and Firebase Auth only; no Cloud Functions or Blaze plan is needed. A signed-in user who guesses an exact address can still learn whether it is registered.

Existing grocery memberships don't change. An existing recipient can receive new invitations after signing in or restoring their session with the updated app. Older memberships show a generic label until the owner enters a recipient's email again; new labels are stored only in the owner's private profile. If an address is changed outside the app, its lookup is refreshed on the next verified sign-in.