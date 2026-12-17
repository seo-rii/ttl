<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Lecture } from './core/types.ts';

	interface Props {
		data: Lecture;
		hover?: Lecture | null;
		background?: string;
		onchoose?: (lecture: Lecture) => void;
		children: Snippet;
	}

	let { data, hover = $bindable(null), background, onchoose, children }: Props = $props();
</script>

<!-- Rows are also operable through the course title button; the cell click is a mouse shortcut. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<td
	onmouseenter={() => (hover = data)}
	onmouseleave={() => (hover = null)}
	onfocusin={() => (hover = data)}
	onfocusout={() => (hover = null)}
	onclick={() => onchoose?.(data)}
	style:background
>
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
