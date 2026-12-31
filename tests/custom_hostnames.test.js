import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost, onRequestPatch, onRequestDelete } from '../functions/api/zones/[zoneId]/custom_hostnames.js';

const zoneId = 'a'.repeat(32);
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function context(request) {
    return { request, params: { zoneId }, data: { cfToken: 'cf-token' } };
}
function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

test('POST forwards official custom_origin_sni', async () => {
    let captured;
    globalThis.fetch = async (url, options) => {
        captured = { url, options };
        return jsonResponse({ success: true, result: { id: 'hostname-id-123456', hostname: 'app.example.com' } });
    };

    const response = await onRequestPost(context(new Request('https://app.test/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostname: 'app.example.com', custom_origin_server: 'origin.example.com', custom_origin_sni: 'sni.example.com' })
    })));

    assert.equal(response.status, 200);
    const forwarded = JSON.parse(captured.options.body);
    assert.equal(forwarded.custom_origin_sni, 'sni.example.com');
    assert.equal(forwarded.custom_origin_snihost, undefined);
    assert.equal(response.headers.get('Cache-Control'), 'no-store, private');
});

test('POST rejects invalid JSON and invalid hostname before upstream request', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse({ success: true }); };

    const badJson = await onRequestPost(context(new Request('https://app.test/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
    })));
    const badHostname = await onRequestPost(context(new Request('https://app.test/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostname: '-bad.example.com' })
    })));

    assert.equal(badJson.status, 400);
    assert.equal(badHostname.status, 400);
    assert.equal(calls, 0);
});

test('GET aggregates all Cloudflare pages', async () => {
    const urls = [];
    globalThis.fetch = async url => {
        urls.push(String(url));
        const page = new URL(url).searchParams.get('page');
        return jsonResponse({ success: true, result: [{ id: `hostname-${page}` }], result_info: { total_pages: 2 } });
    };

    const response = await onRequestGet(context(new Request('https://app.test/api')));
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.result.map(item => item.id), ['hostname-1', 'hostname-2']);
    assert.equal(urls.length, 2);
});

test('PATCH and DELETE reject invalid resource IDs', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return jsonResponse({ success: true }); };
    const patch = await onRequestPatch(context(new Request('https://app.test/api?id=bad', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostname: 'app.example.com' })
    })));
    const del = await onRequestDelete(context(new Request('https://app.test/api?id=bad', { method: 'DELETE' })));
    assert.equal(patch.status, 400);
    assert.equal(del.status, 400);
    assert.equal(calls, 0);
});
