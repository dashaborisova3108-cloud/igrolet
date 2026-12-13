import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseUrl, shouldLoad } from './src/release-url.ts';

test('a release requires a stable HTTPS domain, not a local dev server', () => {
  const value = 'https://app.igrolet.example.org';
  assert.equal(releaseUrl(value), value + '/');
  for (const bad of [undefined, 'http://app.igrolet.example.org', 'https://localhost',
    'https://192.168.1.11', 'https://192-168-1-11.sslip.io',
    'https://igrolet.home.local', 'https://user:pass@app.igrolet.example.org',
    'https://app.igrolet.example.org:5173', value + '/somewhere', value + '/?x=1']) {
    assert.equal(releaseUrl(bad), null, bad);
  }
});

test('the mobile webview does not follow other sites or custom schemes', () => {
  const app = 'https://app.igrolet.example.org/';
  assert.ok(shouldLoad(app, app));
  assert.ok(shouldLoad(app + 'catalog?filter=forest', app));
  for (const other of ['https://app.igrolet.example.org.evil.org/', 'https://app.igrolet.example.org@evil.org/',
    'http://app.igrolet.example.org/', 'file:///private.txt', 'intent://some.app', 'about:blank']) {
    assert.equal(shouldLoad(other, app), false, other);
  }
});
