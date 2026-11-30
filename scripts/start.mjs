// Keep the cloud entrypoint in the package itself: hosted runtimes can use npm start
// without relying on platform-specific start-command overrides.
if (process.env.RAILWAY_PROJECT_ID) {
  await import('./start-railway.mjs');
} else {
  const {startServer}=await import('../server/index.mjs');
  startServer();
}
