// The "Op verlanglijst" bookmark: it runs on the page of a shop, in the visitor's own browser,
// so it also works for shops that refuse our server. It opens the chosen wishlist with the
// add form filled in; nothing is saved until the administrator presses "Add" there.

// This function is turned into text and runs on the shop's page, so it cannot use anything
// from outside its own body.
function addToWishlist(sites, question, cancel) {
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

	// A menu of real links on the page: the tap on a link opens the list in every browser.
	// Sending the browser there from code after a prompt() did nothing in Firefox on Android.
	// The styles are set as properties, which the security rules of a shop allow.
	const add = (parent, tag, text, style) => {
		const element = document.createElement(tag);
		element.textContent = text;
		element.style.cssText = `all:initial;display:block;box-sizing:border-box;font:18px sans-serif;color:#111;${style}`;
		return parent.appendChild(element);
	};
	const id = 'wishlist-menu';
	const old = document.getElementById(id);
	if (old) old.remove();
	const overlay = add(document.documentElement, 'div', '', 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;overflow:auto;padding:16px;background:rgba(0,0,0,0.6)');
	overlay.id = id;
	const menu = add(overlay, 'div', '', 'max-width:420px;margin:0 auto;padding:16px;border-radius:12px;background:#fff');
	add(menu, 'div', question, 'margin-bottom:12px;font-weight:bold');
	const button = 'width:100%;margin-top:8px;padding:14px;border:2px solid #1d4ed8;border-radius:8px;text-align:center;cursor:pointer;';
	for (const site of sites) {
		const link = add(menu, 'a', site.title, `${button}color:#1d4ed8`);
		link.href = `https://${site.domain}/#add=${encodeURIComponent(JSON.stringify(item))}`;
		// The shop's own scripts must not take over the tap.
		link.addEventListener('click', (event) => event.stopPropagation());
	}
	add(menu, 'button', cancel, `${button}border-color:#999`).addEventListener('click', () => overlay.remove());
}

export function bookmarkletUrl(sites, question, cancel) {
	const code = `(${addToWishlist})(${JSON.stringify(sites)},${JSON.stringify(question)},${JSON.stringify(cancel)})`;
	// Encoded as a whole, because a "#" or "%" would otherwise cut off or change the code.
	return `javascript:${encodeURIComponent(code)}`;
}
