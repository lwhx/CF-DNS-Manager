export const NO_STORE_HEADERS = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, private'
};

export function jsonResponse(body, status = 200, headers = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...NO_STORE_HEADERS, ...headers }
    });
}

export async function parseJsonBody(request) {
    const contentType = request.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error('Content-Type must be application/json');
    }

    try {
        return await request.json();
    } catch {
        throw new Error('Invalid JSON body');
    }
}

export function isZoneId(value) {
    return typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value);
}

export function isResourceId(value) {
    return typeof value === 'string' && /^[a-z0-9-]{16,64}$/i.test(value);
}

export function isHostname(value) {
    if (typeof value !== 'string' || value.length < 1 || value.length > 255) return false;
    if (/\s/.test(value) || value.startsWith('.') || value.endsWith('.') || value.includes('..')) return false;
    return value.split('.').every(label =>
        label.length > 0 && label.length <= 63 &&
        !label.startsWith('-') && !label.endsWith('-') &&
        /^[a-z0-9-]+$/i.test(label)
    );
}

export async function readUpstreamJson(response) {
    try {
        return await response.json();
    } catch {
        return {
            success: false,
            errors: [{ message: 'Cloudflare returned an invalid response.' }]
        };
    }
}
