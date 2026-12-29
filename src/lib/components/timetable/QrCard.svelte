<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** From `qrCode()`, without a ground of its own. */
		code: string;
		size: number;
		/** The light at the top of the image, once more. */
		light: Snippet;
	}

	let { code, size, light }: Props = $props();
</script>

<!-- Frosted glass in the header of an image. Chromium and WebKit leave `backdrop-filter` out when they draw
     HTML into an image, so what lies behind the glass is drawn once more inside it and blurred there. -->
<div class="card" style:--size="{size}px">
	<div class="behind">{@render light()}</div>
	<img src={code} alt="" />
</div>

<style>
	.card {
		position: relative;
		flex: none;
		width: var(--size);
		height: var(--size);
		margin: -8px -8px var(--below, 0) 0;
		overflow: hidden;
		border-radius: 14px;

		/* Light in dark mode too, or the code could not be scanned. */
		&::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			background: light-dark(rgb(255 255 255 / 0.5), rgb(222 226 255 / 0.76));
			box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.4);
		}
	}

	/* From the corner of the image, which is this far away from the corner of the card. */
	.behind {
		position: absolute;
		top: -18px;
		right: -16px;
		width: 540px;
		height: 400px;
		background: var(--card-solid);
		filter: blur(12px) saturate(1.2);
	}

	img {
		position: relative;
		z-index: 1;
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
