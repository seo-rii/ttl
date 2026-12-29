<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import Silk from '#lib/components/Silk.svelte';

	/** The light behind the header. For a `complete` plan it slowly turns from blue into lilac and rose. */
	let { complete }: { complete: boolean } = $props();
</script>

<Silk sand />
{#if complete}
	<div class="complete" aria-hidden="true" transition:fade={{ duration: prefersReducedMotion.current ? 0 : 1400 }}>
		<span class="pools"></span>
		<span class="sand"></span>
		<span class="grain"></span>
	</div>
{/if}

<style>
	/* Covers the silk, on the ground that the silk lies on. */
	.complete {
		position: absolute;
		inset: 0;
		overflow: hidden;
		isolation: isolate;
		background: var(--ground, var(--card-solid));
		pointer-events: none;

		> span {
			position: absolute;
			inset: 0;
		}
	}

	.pools {
		--sky: light-dark(oklch(0.845 calc(0.076 * var(--tint)) calc(var(--hue) + 10 * var(--lean))), oklch(0.44 calc(0.115 * var(--tint)) calc(var(--hue) + 12 * var(--lean))));
		--lilac: light-dark(oklch(0.865 calc(0.07 * var(--tint)) calc(var(--hue) + 44 * var(--lean))), oklch(0.42 calc(0.1 * var(--tint)) calc(var(--hue) + 40 * var(--lean))));
		--rose: light-dark(oklch(0.925 calc(0.04 * var(--tint)) calc(var(--hue) + 82 * var(--lean))), oklch(0.35 calc(0.07 * var(--tint)) calc(var(--hue) + 62 * var(--lean))));
		--dusk: light-dark(oklch(0.915 calc(0.045 * var(--tint)) calc(var(--hue) + 67 * var(--lean))), oklch(0.36 calc(0.08 * var(--tint)) calc(var(--hue) + 57 * var(--lean))));
		background:
			radial-gradient(
				70% 120% at 100% -14%,
				var(--sky) 0%,
				color-mix(in oklab, var(--sky) 86%, transparent) 26%,
				color-mix(in oklab, var(--sky) 50%, transparent) 54%,
				color-mix(in oklab, var(--sky) 14%, transparent) 80%,
				transparent 100%
			),
			radial-gradient(
				50% 120% at 62% -10%,
				var(--lilac) 0%,
				color-mix(in oklab, var(--lilac) 86%, transparent) 26%,
				color-mix(in oklab, var(--lilac) 50%, transparent) 54%,
				color-mix(in oklab, var(--lilac) 14%, transparent) 80%,
				transparent 100%
			),
			radial-gradient(
				44% 110% at 28% 0%,
				var(--rose) 0%,
				color-mix(in oklab, var(--rose) 86%, transparent) 26%,
				color-mix(in oklab, var(--rose) 50%, transparent) 54%,
				color-mix(in oklab, var(--rose) 14%, transparent) 80%,
				transparent 100%
			),
			radial-gradient(
				60% 120% at 100% 110%,
				var(--dusk) 0%,
				color-mix(in oklab, var(--dusk) 86%, transparent) 26%,
				color-mix(in oklab, var(--dusk) 50%, transparent) 54%,
				color-mix(in oklab, var(--dusk) 14%, transparent) 80%,
				transparent 100%
			);
	}

	.sand {
		background: linear-gradient(
			100deg,
			light-dark(oklch(0.8 calc(0.09 * var(--tint)) calc(var(--hue) + 82 * var(--lean))), oklch(0.6 calc(0.1 * var(--tint)) calc(var(--hue) + 67 * var(--lean)))),
			light-dark(oklch(0.72 calc(0.12 * var(--tint)) calc(var(--hue) + 47 * var(--lean))), oklch(0.6 calc(0.13 * var(--tint)) calc(var(--hue) + 42 * var(--lean)))) 50%,
			light-dark(oklch(0.68 calc(0.13 * var(--tint)) calc(var(--hue) + 8 * var(--lean))), oklch(0.66 calc(0.15 * var(--tint)) calc(var(--hue) + 10 * var(--lean))))
		);
		mask:
			var(--texture-sand) 0 0 / 320px,
			var(--texture-flow) 0 0 / 700px,
			radial-gradient(110% 150% at 100% 0%, #000 0%, #000c 34%, #0007 62%, #0000 100%);
		mask-composite: intersect;
	}
</style>
