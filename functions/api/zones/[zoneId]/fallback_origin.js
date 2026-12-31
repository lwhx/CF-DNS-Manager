import { isHostname, isZoneId, jsonResponse, parseJsonBody, readUpstreamJson } from '../../_utils.js';

const fallbackUrl = zoneId =>
    `https://api.cloudflare.com/client/v4/zones/${zoneId}/custom_hostnames/fallback_origin`;

async function proxy(context, method, body) {
    const { cfToken } = context.data;
    const { zoneId } = context.params;
    const options = {
        method,
        headers: {
            'Authorization': `Bearer ${cfToken}`,
            'Content-Type': 'application/json'
        }
    };
    if (body !== undefined) options.body = JSON.stringify(body);

    const response = await fetch(fallbackUrl(zoneId), options);
    return jsonResponse(await readUpstreamJson(response), response.status);
}

export async function onRequestGet(context) {
    const { zoneId } = context.params;
    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);

    try {
        return await proxy(context, 'GET');
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to load fallback origin.' }, 502);
    }
}

export async function onRequestPut(context) {
    const { zoneId } = context.params;
    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);

    try {
        const body = await parseJsonBody(context.request);
        const origin = typeof body?.origin === 'string' ? body.origin.trim().toLowerCase() : '';
        if (!isHostname(origin)) {
            return jsonResponse({ success: false, error: 'A valid fallback origin hostname is required.' }, 400);
        }
        return await proxy(context, 'PUT', { origin });
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to update fallback origin.' }, 400);
    }
}

export async function onRequestDelete(context) {
    const { zoneId } = context.params;
    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);

    try {
        return await proxy(context, 'DELETE');
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to delete fallback origin.' }, 502);
    }
}
