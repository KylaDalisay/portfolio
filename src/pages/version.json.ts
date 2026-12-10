export const GET = () =>
  new Response(
    JSON.stringify({ commit: process.env.CF_PAGES_COMMIT_SHA ?? 'local', builtAt: new Date().toISOString() }),
    { headers: { 'Content-Type': 'application/json' } }
  );