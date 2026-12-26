// Keeps an own copy of every item image in Azure Blob Storage, so it stays when the shop
// removes it. One container serves all sites. Without IMAGES_STORAGE_CONNECTION_STRING
// nothing is copied and the site shows the images of the shops, as before.
const { createHash } = require('crypto');
const { BlobServiceClient } = require('@azure/storage-blob');
const fetcher = require('./fetch');

const CONTAINER = 'images';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

let containerPromise;

function getContainer() {
    const connectionString = process.env.IMAGES_STORAGE_CONNECTION_STRING;
    if (!connectionString) {
        return null;
    }
    if (!containerPromise) {
        containerPromise = (async () => {
            const container = BlobServiceClient.fromConnectionString(connectionString)
                .getContainerClient(CONTAINER);
            // "blob": anyone with the address can read an image, but nobody can list them.
            await container.createIfNotExists({ access: 'blob' });
            return container;
        })();
        // Try again next time when it failed.
        containerPromise.catch(() => { containerPromise = undefined; });
    }
    return containerPromise;
}

// The type according to the first bytes; what the server claims is not trusted.
// SVG is left out on purpose, because it can contain scripts.
function imageType(body) {
    const text = (start, end) => body.toString('latin1', start, end);
    if (body.length < 12) return null;
    if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return 'image/jpeg';
    if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
    if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return 'image/gif';
    if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
    if (text(4, 8) === 'ftyp' && ['avif', 'avis'].includes(text(8, 12))) return 'image/avif';
    return null;
}

// Returns the address of the copy of this image, or '' when there is none. A failure never
// stops the item from being saved.
async function cacheImage(url, log) {
    if (!url) {
        return '';
    }
    try {
        const container = await getContainer();
        if (!container) {
            return '';
        }
        // Named after the source (as in wishlist-images), so a known image is not downloaded again.
        const blob = container.getBlockBlobClient(createHash('sha256').update(url).digest('hex'));
        if (await blob.exists()) {
            return blob.url;
        }
        const { body } = await fetcher.download(url, { accept: 'image/*', maxBytes: MAX_IMAGE_BYTES });
        const type = imageType(body);
        if (!type) {
            throw new Error('Not a supported image');
        }
        await blob.uploadData(body, {
            blobHTTPHeaders: { blobContentType: type, blobCacheControl: 'public, max-age=31536000, immutable' },
        });
        return blob.url;
    } catch (err) {
        if (log) {
            log('Unable to copy image', url, err && err.message);
        }
        return '';
    }
}

module.exports = { cacheImage, imageType };
