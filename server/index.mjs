// Select the game worker or the shared studio server at startup.
const query = new URL(import.meta.url).search;
if (process.env.GENERATION_MODE === 'codex') await import('./game-server.mjs' + query);
else await import('./studio-server.mjs' + query);
