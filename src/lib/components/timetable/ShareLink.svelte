<script lang="ts">
	import { addSnackbar, Input } from 'nunui';
	import { qrCode } from './share.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { shareUrl } from '../../core/links.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lectures }: { lectures: Lecture[] } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let url = $derived(shareUrl(lectures, planner.semester));
	let qr = $derived(qrCode(url));

	async function copy() {
		await navigator.clipboard.writeText(url);
		addSnackbar({ text: l.COPIED });
	}
</script>

<div class="share">
	<h2>{l.SHARE}</h2>
	<p>{l.SHARE_BELOW_QR}</p>
	<div class="qr">
		{#await qr then src}<img {src} alt={l.QR_ALT} />{/await}
	</div>
	<p>{l.OR_USE_LINK}</p>
	<Input readonly placeholder="URL" value={url} trailing={{ icon: 'content_copy', onclick: copy }} block />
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
		color: var(--text-muted);
	}

	.qr {
		display: grid;
		place-items: center;
		height: 232px;

		+ p {
			padding-bottom: 10px;
		}
	}

	img {
		width: 216px;
		height: 216px;
		border-radius: 16px;
	}
</style>
