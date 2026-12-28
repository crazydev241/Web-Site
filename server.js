try { process.loadEnvFile(); } catch {}
const { createApp } = await import('./app.js');
createApp().listen(process.env.PORT || 3000, () => console.log('CRAZY CHECK sur http://localhost:' + (process.env.PORT || 3000)));
