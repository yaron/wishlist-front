<script>
	import { onMount } from 'svelte';
	import { texts } from './stores.js';

	let { title, onclose = () => {}, children, footer } = $props();

	let dialog = $state();

	// A native modal dialog traps focus, makes the page behind it inert
	// and gives focus back to the previous element when it closes.
	onMount(() => {
		dialog.showModal();
		const stopFitting = fitVisibleArea();
		return () => {
			stopFitting();
			if (dialog.open) dialog.close();
		};
	});

	// A phone keyboard lies on top of the page without making it smaller, so the lower
	// fields would be out of reach. Keep the dialog within the part that can be seen:
	// it then scrolls while the keyboard stays open.
	function fitVisibleArea() {
		const viewport = window.visualViewport;
		if (!viewport) return () => {};
		function fit() {
			// Zooming in also shrinks the visible part; leave the dialog as it is then.
			if (viewport.scale > 1.01) return;
			dialog.style.setProperty('--visible-top', `${viewport.offsetTop}px`);
			dialog.style.setProperty('--visible-height', `${viewport.height}px`);
		}
		function resize() {
			fit();
			// The keyboard may have just covered the field that is being filled in.
			const field = document.activeElement;
			if (dialog.contains(field) && field.matches('input, textarea')) {
				field.scrollIntoView({ block: 'nearest' });
			}
		}
		fit();
		viewport.addEventListener('resize', resize);
		viewport.addEventListener('scroll', fit);
		return () => {
			viewport.removeEventListener('resize', resize);
			viewport.removeEventListener('scroll', fit);
		};
	}

	// Escape: let the parent decide, so it can reset its own state.
	function handleCancel(e) {
		e.preventDefault();
		onclose();
	}

	// Clicks on the dialog itself (outside the article) are clicks on the backdrop.
	function handleClick(e) {
		if (e.target === dialog) onclose();
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} oncancel={handleCancel} onclick={handleClick}>
	<article>
		<header>
			<button type="button" rel="prev" aria-label={texts.close} onclick={() => onclose()}></button>
			<h2>{title}</h2>
		</header>
		{@render children?.()}
		{#if footer}
			<footer>
				{@render footer()}
			</footer>
		{/if}
	</article>
</dialog>

<style>
	/* The variables are set by fitVisibleArea; without them the dialog fills the screen. */
	dialog {
		top: var(--visible-top, 0);
		bottom: auto;
		height: var(--visible-height, 100%);
		min-height: 0;
		/* Browsers limit the height of a modal dialog unless told otherwise. */
		max-height: none;
	}

	article {
		width: min(36rem, 100%);
		max-height: calc(var(--visible-height, 100vh) - var(--pico-spacing) * 2);
	}

	header h2 {
		margin: 0;
		font-size: 1.25rem;
	}
</style>
