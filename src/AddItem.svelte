<script>
    import Modal from './Modal.svelte';
    import { post, ApiError } from './api.js';
    import { item_store, texts } from './stores.js';
    import { sharedItem, forgetSharedItem } from './shared.js';
    import { onMount } from 'svelte';

    // Without an item this is the "add" button; with one, the edit and delete buttons.
    let { item = null } = $props();
    const formId = $props.id();

    let showEdit = $state(false);
    let showDelete = $state(false);
    let busy = $state(false);
    let error = $state('');
    // The form edits a copy, so the card behind it only changes once it is saved.
    let draft = $state({});
    // Pictures found on the page of the link; null as long as nothing was searched.
    let found = $state(null);
    let searching = $state(false);
    let searchError = $state('');
    // Counts the searches, so a late answer does not end up in another form.
    let search = 0;

    function resetSearch() {
        search++;
        found = null;
        searching = false;
        searchError = '';
    }

    async function findImages() {
        resetSearch();
        const current = search;
        searching = true;
        try {
            const { images } = await post('/imageFind', { url: draft.url });
            if (current === search) found = images;
        } catch (err) {
            if (current === search) searchError = texts.findImageError;
        } finally {
            if (current === search) searching = false;
        }
    }

    function openEdit() {
        draft = {
            name: item?.name ?? '',
            // Stored in cents, entered in euros.
            price: item?.price > 0 ? item.price / 100 : null,
            url: item?.url ?? '',
            image: item?.image ?? '',
            claimable: item?.claimable ?? false,
            claimed: item?.claimed ?? false,
        };
        error = '';
        resetSearch();
        showEdit = true;
    }

    // The "add" button opens by itself for an item that the bookmark sent along.
    onMount(() => {
        if (item || !sharedItem) return;
        openEdit();
        Object.assign(draft, sharedItem, { claimable: true });
    });

    function closeEdit() {
        showEdit = false;
        if (!item) forgetSharedItem();
    }

    function openDelete() {
        error = '';
        showDelete = true;
    }

    function describe(err) {
        if (err instanceof ApiError && err.status === 409) return texts.conflict;
        if (err instanceof ApiError && err.message) return `${texts.saveError}: ${err.message}`;
        return texts.actionError;
    }

    async function save(e) {
        e.preventDefault();
        busy = true;
        error = '';
        const body = {
            name: draft.name,
            price: typeof draft.price === 'number' ? Math.round(draft.price * 100) : 0,
            claimable: draft.claimable,
            url: draft.url,
            image: draft.image,
        };
        // Only send "claimed" when it was changed here, so saving cannot undo
        // a claim that a visitor made while this form was open.
        if (!item || draft.claimed !== item.claimed) {
            body.claimed = draft.claimed;
        }
        try {
            await post(item ? `/itemEdit/${item.id}` : '/itemAdd', body);
            closeEdit();
        } catch (err) {
            error = describe(err);
        } finally {
            busy = false;
        }
        item_store.updateList();
    }

    async function remove() {
        busy = true;
        error = '';
        try {
            await post(`/itemDelete/${item.id}`);
            showDelete = false;
        } catch (err) {
            error = describe(err);
        } finally {
            busy = false;
        }
        item_store.updateList();
    }
</script>

{#if showEdit}
    <Modal title={item ? texts.edit : texts.add} onclose={closeEdit}>
        <form id={formId} class="edit-grid" onsubmit={save}>
            <div>
                <label>
                    {texts.name}
                    <!-- svelte-ignore a11y_autofocus -->
                    <input name="name" bind:value={draft.name} required maxlength="200" autofocus>
                </label>
                <label>
                    {texts.price}
                    <input name="price" type="number" min="0" step="0.01" inputmode="decimal" bind:value={draft.price}>
                </label>
                <label>
                    {texts.url}
                    <input name="url" type="url" bind:value={draft.url} oninput={resetSearch}>
                </label>
                <button type="button" class="outline find" disabled={!draft.url || searching} aria-busy={searching} onclick={findImages}>
                    {texts.findImage}
                </button>
                {#if searchError || found?.length === 0}
                    <p class="error" role="alert">{searchError || texts.noImages}</p>
                {:else if found}
                    <div class="found">
                        {#each found as src, i (src)}
                            <button type="button" class="choice" aria-pressed={draft.image === src}
                                    aria-label="{texts.chooseImage} {i + 1}" onclick={() => draft.image = src}>
                                <!-- Pictures that do not load are not worth choosing. -->
                                <img {src} alt="" onerror={(e) => e.currentTarget.parentElement.hidden = true} />
                            </button>
                        {/each}
                    </div>
                {/if}
                <label>
                    {texts.image}
                    <input name="image" type="url" bind:value={draft.image}>
                </label>
                <fieldset>
                    <label>
                        <input name="claimable" type="checkbox" role="switch" bind:checked={draft.claimable}>
                        {texts.claimable}
                    </label>
                    <label>
                        <input name="claimed" type="checkbox" role="switch" bind:checked={draft.claimed}>
                        {texts.claimed}
                    </label>
                </fieldset>
            </div>
            {#if draft.image}
                <img class="preview" src={draft.image} alt="" />
            {/if}
        </form>
        {#if error}
            <p class="error" role="alert">{error}</p>
        {/if}
        {#snippet footer()}
            <button type="button" class="secondary outline" onclick={closeEdit}>{texts.cancel}</button>
            <button type="submit" form={formId} disabled={busy} aria-busy={busy}>
                {item ? texts.save : texts.add}
            </button>
        {/snippet}
    </Modal>
{/if}

{#if showDelete}
    <Modal title={texts.delete} onclose={() => showDelete = false}>
        <p>{texts.confirmDelete}</p>
        <p><strong>{item.name}</strong></p>
        {#if error}
            <p class="error" role="alert">{error}</p>
        {/if}
        {#snippet footer()}
            <button type="button" class="secondary outline" onclick={() => showDelete = false}>{texts.cancel}</button>
            <button type="button" class="danger" disabled={busy} aria-busy={busy} onclick={remove}>{texts.delete}</button>
        {/snippet}
    </Modal>
{/if}

{#if item}
    <button class="icon secondary outline edit" onclick={openEdit} aria-label={texts.edit} title={texts.edit}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
    </button>
    <button class="icon secondary outline delete" onclick={openDelete} aria-label={texts.delete} title={texts.delete}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>
    </button>
{:else}
    <button class="add" onclick={openEdit}>+ {texts.add}</button>
{/if}

<style>
    .edit-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 1rem;
        margin: 0;
    }
    @media (min-width: 576px) {
        .edit-grid:has(.preview) {
            grid-template-columns: 3fr 2fr;
        }
    }
    .find {
        width: auto;
    }
    .found {
        margin-top: var(--pico-spacing);
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
        gap: 0.5rem;
        margin-bottom: var(--pico-spacing);
    }
    .choice {
        aspect-ratio: 1;
        margin: 0;
        padding: 0.25rem;
        background: var(--wl-image-bg);
        border: 2px solid var(--wl-accent-soft);
    }
    .choice:is(:hover, :focus) {
        background: var(--wl-image-bg);
    }
    .choice[aria-pressed="true"] {
        border-color: var(--wl-accent);
        box-shadow: 0 0 0 2px var(--wl-accent);
    }
    .choice[hidden] {
        display: none;
    }
    .choice img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
    .preview {
        width: 100%;
        max-height: 16rem;
        object-fit: contain;
        border-radius: var(--pico-border-radius);
        background: var(--wl-image-bg);
    }
</style>
