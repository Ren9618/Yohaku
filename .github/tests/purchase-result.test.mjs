import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { setImmediate } from 'node:timers/promises';

const html = readFileSync(new URL('../../purchase/success/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

async function view(data) {
  const elements = {};
  const document = { getElementById(id) {
    assert.ok(html.includes('id="' + id + '"'));
    return elements[id] ??= { hidden: true, textContent: '', addEventListener() {} };
  } };
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({
    product: 'yohaku', licenseKey: 'example', emailSentAt: null, ...data,
  }) });
  const location = { search: '?session_id=test' };
  runInNewContext(script, { document, location, fetch, URLSearchParams });
  await setImmediate();
  return elements;
}

test('only an active Yohaku purchase displays the key', async () => {
  for (const status of ['revoked', 'expired', 'pending', undefined]) {
    const e = await view({ status });
    assert.equal(e['done-card'].hidden, true);
    assert.equal(e['license-key'].textContent, '');
    assert.match(e['done-title'].textContent, /無効|確認/);
    assert.doesNotMatch(e['email-status'].textContent, /送付済み/);
  }
  assert.equal((await view({ status: 'active', product: 'megrab' }))['done-card'].hidden, true);
});

test('email confirmation requires a sent timestamp', async () => {
  const waiting = await view({ status: 'active' });
  assert.equal(waiting['done-card'].hidden, false);
  assert.equal(waiting['license-key'].textContent, 'example');
  assert.match(waiting['email-status'].textContent, /保存/);
  const sent = await view({ status: 'active', emailSentAt: '2026-12-29T12:30:00Z' });
  assert.match(sent['email-status'].textContent, /送付済み/);
});
