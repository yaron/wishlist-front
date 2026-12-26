// The "Op verlanglijst" bookmark: it runs on the page of a shop, in the visitor's own browser,
// so it also works for shops that refuse our server. It opens the chosen wishlist with the
// add form filled in; nothing is saved until the administrator presses "Add" there.

// This function is turned into text and runs on the shop's page, so it cannot use anything
// from outside its own body.
function addToWishlist(sites, question) {
	const meta = (...names) => {
		for (const name of names) {
			const tag = document.querySelector(`meta[property="${name}"], meta[name="${name}"], meta[itemprop="${name}"]`);
			if (tag && tag.content) return tag.content;
		}
		return '';
	};

	// The structured data that shops add for search engines.
	let product = {};
	const search = (value, depth) => {
		if (!value || typeof value !== 'object' || depth > 6) return;
		if ([value['@type']].flat().some((type) => type === 'Product' || type === 'ProductGroup')) {
			product = value;
			return;
		}
		Object.values(value).forEach((child) => product.name || search(child, depth + 1));
	};
	document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
		try {
			if (!product.name) search(JSON.parse(script.textContent), 0);
		} catch (e) {
			// Broken data; the tags of the page are used instead.
		}
	});

	const first = (value) => [value].flat()[0];
	const image = first(product.image);
	const offer = first(product.offers) || {};
	const absolute = (address) => {
		try {
			return address ? new URL(address, location.href).href : '';
		} catch (e) {
			return '';
		}
	};
	const heading = document.querySelector('h1');
	const item = {
		name: String(product.name || meta('og:title') || (heading && heading.textContent) || document.title).trim().slice(0, 200),
		url: location.href,
		image: absolute((image && (image.url || image.contentUrl)) || (typeof image === 'string' && image) || meta('og:image', 'twitter:image', 'image')),
		price: Number(String(offer.price || offer.lowPrice || meta('product:price:amount', 'og:price:amount', 'price')).replace(',', '.')) || 0,
	};

	const choice = prompt(`${question}\n${sites.map((site, i) => `${i + 1}. ${site.title}`).join('\n')}`);
	const site = sites[Number(choice) - 1];
	if (site) location.href = `https://${site.domain}/#add=${encodeURIComponent(JSON.stringify(item))}`;
}

export function bookmarkletUrl(sites, question) {
	const code = `(${addToWishlist})(${JSON.stringify(sites)},${JSON.stringify(question)})`;
	// Encoded as a whole, because a "#" or "%" would otherwise cut off or change the code.
	return `javascript:${encodeURIComponent(code)}`;
}
