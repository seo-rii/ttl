<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { Button, Checkbox, Icon, Input } from 'nunui';
	import { prepareImages } from './render.ts';
	import { canCopyImages, qrCode } from './share.ts';
	import type { ImageOptions } from './capture.svelte.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { readImageQr, writeImageQr } from '../../state/storage.ts';

	let { url, onsave }: {
		/** What a QR code on the image leads to. */
		url: string | Promise<string>;
		/** Saves the image, or copies it. */
		onsave: (options: ImageOptions, copy: boolean) => void;
	} = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let name = $state('');
	let naming = $state(false);
	let qr = $state(readImageQr());
	/** Whether a QR code can hold the link. */
	let codable = $state(true);
	let body: HTMLDivElement;

	$effect(() => {
		let current = true;
		Promise.resolve(url).then(qrCode).then((image) => current && (codable = !!image));
		return () => (current = false);
	});

	// Gets ahead while the user chooses. A failure shows, if it lasts, when the image is drawn.
	onMount(() => {
		prepareImages().catch(() => {});
	});

	const save = (copy: boolean) => onsave({ name, qr }, copy);

	async function askName() {
		naming = true;
		await tick();
		body.querySelector('input')?.focus({ preventScroll: true });
	}
</script>

<div class="save" bind:this={body}>
	<h2>{l.SAVE_IMG}</h2>
	{#if naming}
		<Input bind:value={name} placeholder={l.NAME} block onsubmit={() => save(false)} />
	{:else}
		<button type="button" class="press name" onclick={askName}><Icon icon="edit" size={18} />{l.SET_NAME}</button>
	{/if}
	{#if codable}
		<div class="qr" class:naming><Checkbox label={l.QR_ON_IMAGE} bind:checked={() => qr, (on) => writeImageQr((qr = on))} /></div>
	{:else}
		<p>{l.NO_QR_ON_IMAGE}</p>
	{/if}
	<div class="actions">
		{#if canCopyImages()}
			<button type="button" class="press copy" onclick={() => save(true)}><Icon icon="content_copy" size={18} />{l.COPY}</button>
		{/if}
		<Button full onclick={() => save(false)}>{l.SAVE}</Button>
	</div>
</div>

<style>
	.save {
		box-sizing: border-box;
		display: grid;
		width: 264px;
		min-width: 100%;
		padding: 12px;
	}

	h2 {
		margin: 0 0 6px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	.press {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 15px;
	}

	.name {
		justify-self: start;
		min-height: 40px;
		margin: 0 -8px;
		padding: 0 12px 0 8px;
		border-radius: 13px;
		font-weight: 550;
		color: var(--text-soft);
	}

	/* In line with the button above it. */
	.qr {
		margin-left: -4px;
		font-size: 15px;
		font-weight: 550;
		color: var(--text-soft);

		&.naming {
			margin-top: 6px;
		}
	}

	p {
		margin: 6px 0;
		font-size: 13.5px;
		line-height: 1.4;
		color: var(--text-muted);
	}

	.actions {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 8px;
		margin-top: 8px;

		> :global(button) {
			min-height: 44px;
			font-size: 15px;
			font-weight: 600;
		}
	}

	.copy {
		justify-content: center;
		border-radius: var(--button-radius);
		background: var(--fill);
		color: var(--text);
	}
</style>
