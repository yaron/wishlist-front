// Looks for pictures on a product page, like /parse in wishlist-images.
const MAX_IMAGES = 12;

function decode(text) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, code) => {
        if (code[0] !== '#') return named[code.toLowerCase()];
        const number = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return number <= 0x10ffff ? String.fromCodePoint(number) : match;
    });
}

function attributes(tag) {
    const result = {};
    for (const [, name, double, single, bare] of tag.matchAll(/([^\s"'<>\/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
        result[name.toLowerCase()] = decode(double ?? single ?? bare);
    }
    return result;
}

// The "image" values in the structured data that shops add for search engines.
function jsonImages(value, found = [], depth = 0) {
    if (depth > 8 || !value || typeof value !== 'object') return found;
    for (const [key, child] of Object.entries(value)) {
        if (key === 'image') {
            for (const image of [child].flat()) {
                const url = typeof image === 'string' ? image : image?.url || image?.contentUrl;
                if (typeof url === 'string') found.push(url);
            }
        }
        jsonImages(child, found, depth + 1);
    }
    return found;
}

// Returns absolute http(s) addresses, the most likely product pictures first.
function findImages(html, pageUrl) {
    const preferred = [];
    const other = [];
    for (const [, type, content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (!type.includes('application/ld+json')) continue;
        try {
            preferred.push(...jsonImages(JSON.parse(content)));
        } catch (e) {
            // Broken structured data; the tags below may still work.
        }
    }
    const markup = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, '');
    for (const [tag, name] of markup.matchAll(/<(meta|link|img)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
        const a = attributes(tag);
        if (name.toLowerCase() === 'meta') {
            const key = (a.property || a.name || a.itemprop || '').toLowerCase();
            if (['og:image', 'og:image:secure_url', 'twitter:image', 'image'].includes(key)) preferred.push(a.content);
        } else if (name.toLowerCase() === 'link') {
            if (a.rel === 'image_src') preferred.push(a.href);
        } else {
            // Pages that load images later keep the real address in data-src.
            other.push(a['data-src'] || a.src);
        }
    }

    const images = new Set();
    for (const candidate of [...preferred, ...other]) {
        if (!candidate || images.size >= MAX_IMAGES) continue;
        let url;
        try {
            url = new URL(candidate.trim(), pageUrl);
        } catch (e) {
            continue;
        }
        // Drawings are icons and logos, and cannot be copied anyway.
        if ((url.protocol === 'http:' || url.protocol === 'https:') && !/\.svg$/i.test(url.pathname)
            && url.href.length <= 2048) {
            images.add(url.href);
        }
    }
    return [...images];
}

module.exports = { findImages };
