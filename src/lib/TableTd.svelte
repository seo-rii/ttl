<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Lecture } from './types.ts';

	interface Props {
		data: Lecture;
		hover?: Lecture | null;
		background?: string;
		onchoose?: (lecture: Lecture) => void;
		children: Snippet;
	}

	let { data, hover = $bindable(null), background, onchoose, children }: Props = $props();
</script>

<td onmouseenter={() => (hover = data)} onmouseleave={() => (hover = null)} onclick={() => onchoose?.(data)} style:background>
	{@render children()}
</td>

<style>
	td {
		cursor: pointer;
		overflow: hidden;

		&,
		& :global(*) {
			color: var(--on-surface) !important;
		}
	}
</style>
