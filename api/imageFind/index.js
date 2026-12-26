const { denyUnlessAdmin, json } = require('../shared/auth');
const fetcher = require('../shared/fetch');
const { findImages } = require('../shared/findImages');

const MAX_PAGE_BYTES = 3 * 1024 * 1024;

module.exports = async function (context, req) {
    const denied = denyUnlessAdmin(req);
    if (denied) {
        context.res = denied;
        return;
    }

    const url = req.body && typeof req.body.url === 'string' ? req.body.url.trim() : '';
    if (!url || url.length > 2048) {
        context.res = json(400, { error: 'url is required' });
        return;
    }

    try {
        const page = await fetcher.download(url, { accept: 'text/html', maxBytes: MAX_PAGE_BYTES, truncate: true });
        context.res = json(200, { images: findImages(page.body.toString('utf8'), page.url) });
    } catch (err) {
        context.log.error('Unable to read page', url, err && err.message);
        context.res = json(502, { error: 'Unable to read the page' });
    }
};
