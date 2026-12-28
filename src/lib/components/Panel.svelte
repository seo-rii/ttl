<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLElement> {
		children: Snippet;
		/** Clip what is inside to the rounded corners. Menus still escape: they open over the page. */
		clip?: boolean;
	}

	let { children, clip = false, class: className = '', ...rest }: Props = $props();
</script>

<section class={['panel', className]} class:clip {...rest}>
	{@render children()}
</section>

<style>
	.panel {
		position: relative;
		box-sizing: border-box;
		min-width: 0;
		border-radius: var(--panel-radius, 28px);
		background: var(--card);
		box-shadow: inset 0 0 0 1px var(--card-rim);
	}

	.clip {
		overflow: hidden;
	}
</style>
