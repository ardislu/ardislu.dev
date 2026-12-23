import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [cloudflare({ experimental: { headersAndRedirectsDevModeSupport: true } })],
  environments: {
    client: {
      build: { rolldownOptions: { input: ['index.html', 'errors/404.html'] } }
    }
  }
});
