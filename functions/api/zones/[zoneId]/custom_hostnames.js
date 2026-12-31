import {
    isHostname,
    isResourceId,
    isZoneId,
    jsonResponse,
    parseJsonBody,
    readUpstreamJson
} from '../../_utils.js';

const cloudflareUrl = (zoneId, suffix = '') =>
    `https://api.cloudflare.com/client/v4/zones/${zoneId}/custom_hostnames${suffix}`;

async function proxyJson({ cfToken, url, method, body }) {
    const options = {
        method,
        headers: {
            'Authorization': `Bearer ${cfToken}`,
            'Content-Type': 'application/json'
        }
    };
    if (body !== undefined) options.body = JSON.stringify(body);

    const response = await fetch(url, options);
    return jsonResponse(await readUpstreamJson(response), response.status);
}

export async function onRequestGet(context) {
    const { cfToken } = context.data;
    const { zoneId } = context.params;

    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);

    let allHostnames = [];
    let page = 1;
    let totalPages = 1;

    try {
        do {
            const response = await fetch(`${cloudflareUrl(zoneId)}?per_page=100&page=${page}`, {
                headers: {
                    'Authorization': `Bearer ${cfToken}`,
                    'Content-Type': 'application/json'
                }
            });
            const data = await readUpstreamJson(response);
            if (!response.ok || !data.success) return jsonResponse(data, response.status);

            allHostnames = allHostnames.concat(data.result || []);
            totalPages = data.result_info?.total_pages || 1;
            page++;
        } while (page <= totalPages);

        return jsonResponse({
            success: true,
            result: allHostnames,
            result_info: { count: allHostnames.length, total_count: allHostnames.length }
        });
    } catch (error) {
        return jsonResponse({ success: false, errors: [{ message: error.message || 'Unable to load custom hostnames.' }] }, 502);
    }
}

export async function onRequestPost(context) {
    const { cfToken } = context.data;
    const { zoneId } = context.params;

    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);

    try {
        const body = await parseJsonBody(context.request);
        if (!body || !isHostname(body.hostname)) {
            return jsonResponse({ success: false, error: 'A valid hostname is required.' }, 400);
        }
        return await proxyJson({ cfToken, url: cloudflareUrl(zoneId), method: 'POST', body });
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to create custom hostname.' }, 400);
    }
}

export async function onRequestDelete(context) {
    const { cfToken } = context.data;
    const { zoneId } = context.params;
    const hostnameId = new URL(context.request.url).searchParams.get('id');

    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);
    if (!isResourceId(hostnameId)) return jsonResponse({ success: false, error: 'A valid hostname ID is required.' }, 400);

    try {
        return await proxyJson({
            cfToken,
            url: cloudflareUrl(zoneId, `/${hostnameId}`),
            method: 'DELETE'
        });
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to delete custom hostname.' }, 502);
    }
}

export async function onRequestPatch(context) {
    const { cfToken } = context.data;
    const { zoneId } = context.params;
    const hostnameId = new URL(context.request.url).searchParams.get('id');

    if (!isZoneId(zoneId)) return jsonResponse({ success: false, error: 'Invalid zone ID.' }, 400);
    if (!isResourceId(hostnameId)) return jsonResponse({ success: false, error: 'A valid hostname ID is required.' }, 400);

    try {
        const body = await parseJsonBody(context.request);
        if (!body || (body.hostname !== undefined && !isHostname(body.hostname))) {
            return jsonResponse({ success: false, error: 'A valid hostname is required.' }, 400);
        }
        return await proxyJson({
            cfToken,
            url: cloudflareUrl(zoneId, `/${hostnameId}`),
            method: 'PATCH',
            body
        });
    } catch (error) {
        return jsonResponse({ success: false, error: error.message || 'Unable to update custom hostname.' }, 400);
    }
}
