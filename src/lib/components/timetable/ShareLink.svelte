<script lang="ts">
	import { addSnackbar, Input } from 'nunui';
	import { qrCode } from './share.ts';
	import { getSettings } from '../../settings.svelte.ts';

	let { url, note }: {
		url: string | Promise<string>;
		/** What to know before sharing, in place of the usual line above the QR code. */
		note?: string;
	} = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let link = $state('');
	/** Empty when the link is too long for a QR code. */
	let qr = $state<string>();

	$effect(() => {
		let current = true;
		Promise.resolve(url).then((value) => {
			if (current) [link, qr] = [value, qrCode(value)];
		});
		return () => (current = false);
	});

	async function copy() {
		await navigator.clipboard.writeText(link);
		addSnackbar({ text: l.COPIED });
	}
</script>

<div class="share">
	<h2>{l.SHARE}</h2>
	<p>{note ?? l.SHARE_BELOW_QR}</p>
	{#if qr === ''}
		<p class="alone">{l.QR_TOO_LONG}</p>
	{:else}
		<div class="qr">
			{#if qr}<img src={qr} alt={l.QR_ALT} />{/if}
		</div>
		<p>{l.OR_USE_LINK}</p>
	{/if}
	<Input readonly placeholder="URL" value={link} trailing={{ icon: 'content_copy', onclick: copy }} block />
</div>

<style>
	.share {
		box-sizing: border-box;
		width: 288px;
		min-width: 100%;
		padding: 12px;
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	p {
		padding: 3px 0 0;
		font-size: 14px;
		line-height: 1.4;
		color: var(--text-muted);
		word-break: keep-all;
	}

	/* As large as the menu allows: a long link makes a dense code. */
	.qr {
		display: grid;
		place-items: center;
		height: 280px;

		+ p {
			padding-bottom: 10px;
		}
	}

	.alone {
		padding: 10px 0 12px;
	}

	img {
		width: 264px;
		height: 264px;
		border-radius: 20px;
		background: var(--glass-code);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.4);
	}
</style>
