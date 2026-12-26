// Downloads pages and images from other sites. The address comes from a form, so only public
// web servers are reached (never something inside Azure), with a time and a size limit.
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const zlib = require('zlib');

const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 5;

const blocked = new net.BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
    // Azure's address for services inside the platform.
    ['168.63.129.16', 32],
]) {
    blocked.addSubnet(address, prefix, 'ipv4');
}
// Of IPv6, only the global unicast range is public.
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

function isPublicAddress(address) {
    if (net.isIPv4(address)) {
        return !blocked.check(address, 'ipv4');
    }
    return net.isIPv6(address) && globalV6.check(address, 'ipv6');
}

// Checks the address that is actually connected to, so a name cannot change in between.
function publicLookup(hostname, options, callback) {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) {
            return callback(err);
        }
        if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
            return callback(new Error(`${hostname} is not a public address`));
        }
        if (options.all) {
            return callback(null, addresses);
        }
        callback(null, addresses[0].address, addresses[0].family);
    });
}

function request(url, accept, signal) {
    return new Promise((resolve, reject) => {
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            return reject(new Error('Only http and https are supported'));
        }
        // An address written as numbers is not looked up, so it is checked here.
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (net.isIP(host) && !isPublicAddress(host)) {
            return reject(new Error(`${host} is not a public address`));
        }
        const client = url.protocol === 'https:' ? https : http;
        client.get(url, {
            lookup: publicLookup,
            signal,
            headers: {
                // Many shops refuse requests that do not look like a browser.
                'User-Agent': 'Mozilla/5.0 (compatible; wishlist/1.0)',
                'Accept': accept,
                'Accept-Encoding': 'gzip, deflate, br',
            },
        }, resolve).on('error', reject);
    });
}

function decompress(res) {
    const decoders = { gzip: zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };
    const create = decoders[res.headers['content-encoding']];
    if (!create) {
        return res;
    }
    const decoder = create();
    res.on('error', (err) => decoder.destroy(err));
    return res.pipe(decoder);
}

// Returns { body, url } with the address after redirects. A larger response is an error,
// unless "truncate" is set: then the first maxBytes are returned.
async function download(address, { accept = '*/*', maxBytes, truncate = false }) {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let url = new URL(address);
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
        const res = await request(url, accept, signal);
        const { statusCode, headers } = res;
        if (statusCode >= 300 && statusCode < 400 && headers.location) {
            res.destroy();
            url = new URL(headers.location, url);
            continue;
        }
        if (statusCode !== 200) {
            res.destroy();
            throw new Error(`${url.hostname} responded with ${statusCode}`);
        }
        const chunks = [];
        let size = 0;
        try {
            for await (const chunk of decompress(res)) {
                chunks.push(chunk);
                size += chunk.length;
                if (size > maxBytes) {
                    if (truncate) {
                        break;
                    }
                    throw new Error(`Response is larger than ${maxBytes} bytes`);
                }
            }
        } finally {
            res.destroy();
        }
        return { body: Buffer.concat(chunks).subarray(0, maxBytes), url: url.toString() };
    }
    throw new Error('Too many redirects');
}

module.exports = { download, isPublicAddress };
