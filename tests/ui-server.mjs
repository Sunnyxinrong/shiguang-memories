// Disposable, isolated browser-verification database. Never touches ./data.
import { resolve } from 'node:path';
import { createApp } from '../server/index.mjs';
const { server, store } = createApp({ dataDir: resolve('test-results/ui-data') });
store.updateSettings({cloudConsent:false}); // Never send browser-verification fixtures to a live provider.
server.listen(3211, '127.0.0.1', () => console.log('UI verification: http://127.0.0.1:3211'));
const stop = () => server.close(() => { store.close(); process.exit(0); });
process.on('SIGINT', stop); process.on('SIGTERM', stop);
