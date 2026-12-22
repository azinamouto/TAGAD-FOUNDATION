// Set this before Vite reads local .env files so builds always use production React.
process.env.NODE_ENV = 'production';

const { build } = await import('vite');
await build();
