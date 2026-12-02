<script lang="ts">
	import { Button } from 'nunui';
	import { getSettings, termName } from '../settings.svelte.ts';
	import { getPlanner } from '../state/planner.svelte.ts';
	import { parseTermKey } from '../core/terms.ts';

	let { semesters }: { semesters: string[] } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
</script>

<div class="semesters" role="group" aria-label={l.SEMESTER}>
	{#each semesters as semester}
		{@const active = semester === planner.semester}
		{@const { year, term } = parseTermKey(semester)}
		<Button small outlined={!active} aria-pressed={active} onclick={() => planner.selectSemester(semester)}>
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
		margin: 10px 0 -2px 0;
	}
</style>
