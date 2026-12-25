import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const pkgPath = path.resolve(__dirname, 'package.json');
  const pkg = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) : { version: '1.0.0' };
  const appVersion: string = pkg.version || '1.0.0';
  const buildTime: string = new Date().toISOString();
  const rawCommit: string = process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || 'dev';
  const appCommit: string = rawCommit === 'dev' ? 'dev' : rawCommit.slice(0, 7);

  if (command === 'build') {
    try {
      const versionJsonPath = path.resolve(__dirname, 'public', 'version.json');
      fs.writeFileSync(
        versionJsonPath,
        JSON.stringify(
          {
            version: appVersion,
            buildTime,
            commit: appCommit
          },
          null,
          2
        ) + '\n'
      );
    } catch {
      // ignore write warning in read-only environments
    }
  }
  
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __BUILD_TIME__: JSON.stringify(buildTime),
      __APP_COMMIT__: JSON.stringify(appCommit),
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0"),
      'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(env.VITE_FIREBASE_AUTH_DOMAIN || "afri-3e790.firebaseapp.com"),
      'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(env.VITE_FIREBASE_PROJECT_ID || "afri-3e790"),
      'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify(env.VITE_FIREBASE_STORAGE_BUCKET || "afri-3e790.firebasestorage.app"),
      'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(env.VITE_FIREBASE_MESSAGING_SENDER_ID || "693925706167"),
      'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(env.VITE_FIREBASE_APP_ID || "1:693925706167:web:4eef3da8e38e76a6931032"),
      'import.meta.env.VITE_CLOUDFLARE_R2_PUBLIC_DOMAIN': JSON.stringify(env.VITE_CLOUDFLARE_R2_PUBLIC_DOMAIN || "https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev"),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR === 'true' ? false : {
        clientPort: 443
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
    },
  };
});
