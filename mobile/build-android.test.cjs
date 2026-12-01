const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const { gradleCommand, releaseEnvironment } = require('./build-android.cjs');

const signing = {
  ANDROID_KEYSTORE_PATH: 'build-android.test.cjs',
  ANDROID_KEYSTORE_PASSWORD: 'test',
  ANDROID_KEY_ALIAS: 'upload',
  ANDROID_KEY_PASSWORD: 'test'
};

test('selects the native Gradle wrapper and task for APK and AAB builds', () => {
  assert.deepEqual(gradleCommand('linux', false), ['./gradlew', 'assembleDebug']);
  assert.deepEqual(gradleCommand('linux', true), ['./gradlew', 'bundleRelease']);
  assert.deepEqual(gradleCommand('win32', false), ['cmd.exe', '/d', '/c', '.\\gradlew.bat', 'assembleDebug']);
  assert.deepEqual(gradleCommand('win32', true), ['cmd.exe', '/d', '/c', '.\\gradlew.bat', 'bundleRelease']);
});

test('checks the signing inputs and resolves a relative keystore from the npm caller', () => {
  assert.throws(() => releaseEnvironment({}, __dirname), /Missing release signing variables/);
  assert.throws(() => releaseEnvironment({ ...signing, ANDROID_KEYSTORE_PATH: '.' }, __dirname), /point to a keystore file/);
  const env = releaseEnvironment({ ...signing, INIT_CWD: __dirname }, join(__dirname, 'android'));
  assert.equal(env.ANDROID_KEYSTORE_PATH, __filename);
});
