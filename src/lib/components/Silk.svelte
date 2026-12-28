<script lang="ts">
	interface Props {
		/** Any CSS length. By default the light fills its positioned parent. */
		height?: string;
		/** Coloured sand on top, for the planner's header. */
		sand?: boolean;
		/** Let the grain run out before the lower edge, when that edge is not covered by anything. */
		fade?: boolean;
	}

	let { height = '100%', sand = false, fade = false }: Props = $props();
</script>

<div class="light" class:fade style:height aria-hidden="true">
	<span class="silk"></span>
	<span class="silk-stipple"></span>
	{#if sand}<span class="silk-sand"></span>{/if}
	<span class="grain"></span>
</div>

<style>
	.light {
		position: absolute;
		inset: 0 0 auto;
		overflow: hidden;
		pointer-events: none;
	}

	.fade .grain {
		mask-image: linear-gradient(#000 30%, transparent);
	}
</style>
