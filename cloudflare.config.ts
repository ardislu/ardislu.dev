import { bindings, defineConfig, triggers } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'ardislu-dev',
    workersDev: true,
    triggers: [triggers.fetch({ pattern: 'ardislu.dev/*', zone: 'ardislu.dev' })],
    entrypoint: './functions/index.js',
    compatibilityDate: '2026-12-22',
    cache: { enabled: true, crossVersionCache: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api', '/atom.xml', '/feed.json', '/errors/NotFound']
    },
    env: {
      ASSETS: bindings.assets(),
      EMAIL: bindings.secret(),
      PRIVATE_KEY: bindings.secret()
    }
  }
});
