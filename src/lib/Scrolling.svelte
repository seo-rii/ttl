<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();

	let clientWidth = $state(1);
	let contentWidth = $state(1);
	let delta = $derived(Math.max(0, contentWidth - clientWidth));
</script>

<!-- Content wider than its cell slides back and forth so it can be read in full. -->
<div class="clip" bind:clientWidth>
	<span bind:clientWidth={contentWidth} class:scroll={delta > 1} style:--delta="{-delta}px">
		{@render children()}
	</span>
</div>

<style>
	.clip {
		position: relative;
		white-space: nowrap;
		width: 100%;
		overflow: hidden;
	}

	span {
		display: inline-block;
		width: fit-content;

		&.scroll {
			animation: scroll 4000ms ease-in-out infinite;
		}

		&:hover {
			animation-play-state: paused;
		}
	}

	/* Without motion, let long values wrap instead of sliding. */
	@media (prefers-reduced-motion: reduce) {
		.clip {
			white-space: normal;
		}

		span.scroll {
			animation: none;
		}
	}

	@keyframes scroll {
		0% {
			transform: translateX(0);
		}
		60%,
		80% {
			transform: translateX(var(--delta));
		}
		90% {
			transform: translateX(0);
		}
	}
</style>
