<script lang="ts">
	import { Button } from 'nunui';
	import { getSettings, termName } from '../settings.svelte.ts';
	import { getPlanner } from '../state/planner.svelte.ts';
	import { parseTermKey } from '../core/terms.ts';

	let { semesters, onselect }: { semesters: string[]; onselect: (semester: string) => void } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
</script>

<div class="semesters" role="group" aria-label={l.SEMESTER}>
	{#each semesters as semester}
		{@const active = semester === planner.semester}
		{@const { year, term } = parseTermKey(semester)}
		<Button small outlined={!active} aria-pressed={active} onclick={() => onselect(semester)}>
			{year}
			{termName(term, l)}
		</Button>
	{/each}
</div>

<style>
	.semesters {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 10px;
	}

	.semesters :global(button[aria-pressed]) {
		font-size: 0.95rem;
		padding: 6px 8px;
		border-radius: 8px;
	}

	@media (min-width: 1100px) {
		.semesters :global(button[aria-pressed]) {
			min-height: 32px;
			padding-inline: calc(8px - var(--border, 0px));
		}
	}

	@media (max-width: 540px) {
		.semesters {
			gap: 4px;
		}

		.semesters :global(button[aria-pressed]) {
			padding: 7px 6px;
			font-size: 0.8rem;
			font-weight: 500;
		}
	}
</style>
