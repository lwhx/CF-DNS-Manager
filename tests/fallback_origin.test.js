import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPut, onRequestDelete } from '../functions/api/zones/[zoneId]/fallback_origin.js';

const zoneId = 'b'.repeat(32);
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
function context(request) { return { request, params: { zoneId }, data: { cfToken: 'cf-token' } }; }
function jsonResponse(body, status = 200) { return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }); }

test('PUT normalizes and forwards fallback origin', async () => {
    let captured;
    globalThis.fetch = async (url, options) => { captured = { url, options }; return jsonResponse({ success: true, result: { origin: 'origin.example.com' } }); };
    const response = await onRequestPut(context(new Request('https://app.test/api', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin: ' Origin.Example.COM ' })
    })));
    assert.equal(response.status, 200);
    assert.equal(JSON.parse(captured.options.body).origin, 'origin.example.com');
});

test('DELETE proxies to fallback endpoint', async () => {
    let captured;
    globalThis.fetch = async (url, options) => { captured = { url, options }; return jsonResponse({ success: true, result: null }); };
    const response = await onRequestDelete(context(new Request('https://app.test/api', { method: 'DELETE' })));
    assert.equal(response.status, 200);
    assert.equal(captured.options.method, 'DELETE');
    assert.match(captured.url, /fallback_origin$/);
});

test('PUT rejects invalid origin without an upstream request', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse({ success: true }); };
    const response = await onRequestPut(context(new Request('https://app.test/api', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin: 'bad origin' })
    })));
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
});

test('GET returns upstream fallback response', async () => {
    globalThis.fetch = async () => jsonResponse({ success: true, result: { origin: 'origin.example.com', status: 'active' } });
    const response = await onRequestGet(context(new Request('https://app.test/api')));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).result.status, 'active');
});
