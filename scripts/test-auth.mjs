
// Checks that unauthenticated visitors are blocked.
// Run while the Wrangler Pages server is running.

const base = process.env.BASE ?? 'http://localhost:8788';
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failed++;
    console.log('FAIL', name, '-', e.message);
  }
}

const expect = (ok, msg) => {
  if (!ok) throw new Error(msg);
};

const get = (path, opts = {}) =>
  fetch(base + path, { redirect: 'manual', ...opts });

// 1. Public login page
await check('login page is public', async () => {
  const r = await get('/studio/login/');
  expect(r.status === 200, `got ${r.status}`);
});

// 2. Unauthenticated API access
await check('/api/me without login is 401', async () => {
  const r = await get('/api/me');
  expect(r.status === 401, `got ${r.status}`);
});

await check('/api/admins without login is 401', async () => {
  const r = await get('/api/admins');
  expect(r.status === 401, `got ${r.status}`);
});

// 3. Forged session protection
await check('a forged session cookie is rejected', async () => {
  const r = await get('/api/me', {
    headers: {
      Cookie: 'studio_session=forged-token-value'
    }
  });
  expect(r.status === 401, `got ${r.status}`);
});

// 4. Unauthorized invitation protection
await check('inviting without login is blocked', async () => {
  const r = await get('/api/admins', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Studio': '1',
      Origin: base
    },
    body: '{"login":"octocat","role":"admin"}'
  });
  expect(r.status === 401, `got ${r.status}`);
});

// 5. Cross-site request protection
await check('a cross-site POST is blocked', async () => {
  const r = await get('/api/admins', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Studio': '1',
      Origin: 'https://evil.example'
    },
    body: '{}'
  });
  expect(r.status === 403 || r.status === 401, `got ${r.status}`);
});

// 6. Protected Studio pages
for (const p of [
  '/studio',
  '/studio/projects',
  '/Studio/projects',
  '//studio/projects',
  '/studio/%61dmins',
  '/studio/admins/'
]) {
  await check(`${p} is not served without login`, async () => {
    const r = await get(p);
    expect(r.status !== 200, 'got 200');
  });
}

// 7. Studio login redirect
await check('/studio redirects to the sign-in page', async () => {
  const r = await get('/studio');

  expect(
    r.status === 302 &&
    (r.headers.get('location') ?? '').includes('/studio/login'),
    `got ${r.status} ${r.headers.get('location')}`
  );
});

// 8. Local content API protection
await check('local content API needs login', async () => {
  const r = await get('/__studio/api/projects');
  expect(r.status === 401, `got ${r.status}`);
});

// Final result
console.log(
  failed
    ? `\n${failed} check(s) FAILED`
    : '\nAll checks passed'
);

process.exit(failed ? 1 : 0);
