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
		--sky: light-dark(oklch(0.845 0.076 278), oklch(0.44 0.115 280));
		--lilac: light-dark(oklch(0.865 0.07 312), oklch(0.42 0.1 308));
		--rose: light-dark(oklch(0.925 0.04 350), oklch(0.35 0.07 330));
		--dusk: light-dark(oklch(0.915 0.045 335), oklch(0.36 0.08 325));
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
			light-dark(oklch(0.8 0.09 350), oklch(0.6 0.1 335)),
			light-dark(oklch(0.72 0.12 315), oklch(0.6 0.13 310)) 50%,
			light-dark(oklch(0.68 0.13 276), oklch(0.66 0.15 278))
		);
		mask:
			var(--texture-sand) 0 0 / 320px,
			var(--texture-flow) 0 0 / 700px,
			radial-gradient(110% 150% at 100% 0%, #000 0%, #000c 34%, #0007 62%, #0000 100%);
		mask-composite: intersect;
	}
</style>
