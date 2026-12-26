// An item that the bookmark sent along in the address (#add=...). It is kept in this tab
// until an administrator opens it, so it survives logging in first.
const KEY = 'sharedItem';

function read() {
	const match = window.location.hash.match(/^#add=(.*)$/);
	if (match) {
		window.history.replaceState(null, '', window.location.pathname + window.location.search);
		try {
			sessionStorage.setItem(KEY, decodeURIComponent(match[1]));
		} catch (e) {
			// A broken address, or storage is not available.
		}
	}
	try {
		return clean(JSON.parse(sessionStorage.getItem(KEY)));
	} catch (e) {
		return null;
	}
}

// The address can be made by anyone, so only the expected values are taken over.
function clean(item) {
	if (!item || typeof item !== 'object') return null;
	const text = (value) => typeof value === 'string' ? value : '';
	const link = (value) => /^https?:\/\//i.test(text(value)) && value.length <= 2048 ? value : '';
	return {
		name: text(item.name).slice(0, 200),
		url: link(item.url),
		image: link(item.image),
		price: Number.isFinite(item.price) && item.price > 0 ? Math.round(item.price * 100) / 100 : null,
	};
}

export const sharedItem = read();

export function forgetSharedItem() {
	try {
		sessionStorage.removeItem(KEY);
	} catch (e) {
		// Nothing was stored.
	}
}
