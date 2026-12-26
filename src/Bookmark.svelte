<script>
	import Modal from './Modal.svelte';
	import { bookmarkletUrl } from './bookmarklet.js';
	import { texts } from './stores.js';

	let show = $state(false);
	let copied = $state(false);
	const code = bookmarkletUrl(config.sites || [], texts.whichList, texts.cancel);

	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			copied = true;
		} catch (e) {
			// No access to the clipboard: the code can be selected in the field.
		}
	}
</script>

<button type="button" class="secondary outline" onclick={() => { copied = false; show = true; }}>{texts.bookmark}</button>

{#if show}
	<Modal title={texts.bookmark} onclose={() => show = false}>
		<p>{texts.bookmarkIntro}</p>
		<ol>
			{#each texts.bookmarkSteps as step}
				<li>{step}</li>
			{/each}
		</ol>
		<input readonly value={code} aria-label={texts.bookmarkCode} onfocus={(e) => e.currentTarget.select()} />
		{#snippet footer()}
			<button type="button" onclick={copy}>{copied ? texts.copied : texts.bookmarkCopy}</button>
		{/snippet}
	</Modal>
{/if}

<style>
	ol {
		padding-inline-start: 1.25rem;
	}

	ol li {
		/* Pico makes list items inline-block, which hides the numbers. */
		display: list-item;
		list-style: decimal;
	}
</style>
