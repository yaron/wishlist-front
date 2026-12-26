// Copies the images of the items that have no copy yet, for one instance from instances.json.
// Safe to run again. Needs CosmosDbConnectionString and IMAGES_STORAGE_CONNECTION_STRING,
// and the dependencies of the API (npm --prefix api ci).
//
// Usage: node scripts/cache-images.mjs <name>
import { readFileSync } from 'fs';
import { createRequire } from 'module';

const require = createRequire(new URL('../api/package.json', import.meta.url));
const { CosmosClient } = require('@azure/cosmos');
const { cacheImage } = require('./shared/images');

const instances = JSON.parse(readFileSync(new URL('../instances.json', import.meta.url), 'utf8'));
const instance = instances.find((i) => i.name === process.argv[2]);
const { CosmosDbConnectionString, IMAGES_STORAGE_CONNECTION_STRING } = process.env;
if (!instance || !CosmosDbConnectionString || !IMAGES_STORAGE_CONNECTION_STRING) {
    console.error('Usage: node scripts/cache-images.mjs <name>, with CosmosDbConnectionString and ' +
        `IMAGES_STORAGE_CONNECTION_STRING set. Names: ${instances.map((i) => i.name).join(', ')}`);
    process.exit(1);
}

const container = new CosmosClient(CosmosDbConnectionString)
    .database(instance.database).container(instance.container);
const { resources: items } = await container.items.readAll().fetchAll();

let copied = 0;
let failed = 0;
for (const item of items) {
    if (!item.image || item.cachedImage) continue;
    const cachedImage = await cacheImage(item.image, console.warn);
    if (!cachedImage) {
        failed++;
        continue;
    }
    try {
        // Only when the item was not changed in the meantime, for example claimed.
        await container.item(item.id, item.id).replace({ ...item, cachedImage },
            { accessCondition: { type: 'IfMatch', condition: item._etag } });
        copied++;
    } catch (err) {
        if (err.code !== 412 && err.code !== 404) throw err;
        console.warn(`"${item.name}" changed while copying; run the script again.`);
        failed++;
    }
}
console.log(`${instance.name}: ${copied} copied, ${failed} failed, ${items.length} items.`);
