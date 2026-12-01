const { spawnSync } = require('node:child_process');
const { statSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = join(__dirname, '..');
const nativeProject = join(__dirname, 'android');

function releaseEnvironment(env, cwd) {
  const required = ['ANDROID_KEYSTORE_PATH', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
  const missing = required.filter(name => !env[name]);
  if (missing.length) throw new Error(`Missing release signing variables: ${missing.join(', ')}`);

  const keystorePath = resolve(env.INIT_CWD || cwd, env.ANDROID_KEYSTORE_PATH);
  if (!statSync(keystorePath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('ANDROID_KEYSTORE_PATH must point to a keystore file');
  }
  return { ...env, ANDROID_KEYSTORE_PATH: keystorePath };
}

function gradleCommand(platform, release) {
  const task = release ? 'bundleRelease' : 'assembleDebug';
  return platform === 'win32'
    ? ['cmd.exe', '/d', '/c', '.\\gradlew.bat', task]
    : ['./gradlew', task];
}

async function main() {
  const release = process.argv.includes('--release');
  const env = release ? releaseEnvironment(process.env, process.cwd()) : process.env;
  const { loadEnv } = await import('vite');
  const { VITE_FIREBASE_API_KEY, VITE_GOOGLE_WEB_CLIENT_ID } = loadEnv('android', root);
  if (release && !VITE_FIREBASE_API_KEY) {
    throw new Error('Set VITE_FIREBASE_API_KEY to the Firebase Web API key before building a release');
  }
  if (release && !VITE_GOOGLE_WEB_CLIENT_ID?.endsWith('.apps.googleusercontent.com')) {
    throw new Error('Set VITE_GOOGLE_WEB_CLIENT_ID to the Firebase project’s Web OAuth client ID before building a release');
  }

  const sync = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'sync'], {
    cwd: __dirname,
    stdio: 'inherit',
    env: { ...env, NODE_ENV: 'production' }
  });
  if (sync.error) throw sync.error;
  if (sync.status !== 0) return sync.status ?? 1;

  const [command, ...args] = gradleCommand(process.platform, release);
  const build = spawnSync(command, args, { cwd: nativeProject, stdio: 'inherit', env });
  if (build.error) throw build.error;
  return build.status ?? 1;
}

if (require.main === module) {
  main().then(status => {
    process.exitCode = status;
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { gradleCommand, releaseEnvironment };
