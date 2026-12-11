import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import sveltePreprocess from 'svelte-preprocess';
import Checker from 'vite-plugin-checker'
import * as path from 'path';
import * as fs from 'node:fs';

const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf-8'));

// Development against a running backend (nginx + auth + server), e.g. PSYREV_DEV_BACKEND=http://localhost:8080
const devBackend = process.env.PSYREV_DEV_BACKEND;

function devClientConf() {
  return {
    name: 'psyrev-dev-client-conf',
    configureServer(server: any) {
      server.middlewares.use('/clapshot_client.conf.json', (req: any, res: any) => {
        const host = req.headers.host;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          ws_url: `ws://${host}/api/ws`,
          upload_url: `http://${host}/api/upload`,
          logout_url: '/htwicket/logout',
          user_menu_extra_items: [],
          user_menu_show_basic_auth_logout: false,
          default_locale: 'de',
          supported_locales: ['en', 'de'],
          enable_mediabunny: true,
        }));
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  server: devBackend ? {
    proxy: {
      '/api': { target: devBackend, ws: true, changeOrigin: false },
      '/htwicket': { target: devBackend, changeOrigin: false },
      '/videos': { target: devBackend, changeOrigin: false },
    },
  } : undefined,
  plugins: [
    svelte({preprocess: [sveltePreprocess({ typescript: true })]}),
    Checker({ typescript: true }),
    ...(devBackend ? [devClientConf()] : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@clapshot_protobuf': path.resolve(__dirname, '../protobuf/libs')
    },
  },
  define: {
    'process.env.CLAPSHOT_MIN_SERVER_VERSION': JSON.stringify(packageJson.clapshot_min_server_version),
    'process.env.CLAPSHOT_MAX_SERVER_VERSION': JSON.stringify(packageJson.clapshot_max_server_version),
    'process.env.CLAPSHOT_CLIENT_VERSION': JSON.stringify(packageJson.version),
  },
});
