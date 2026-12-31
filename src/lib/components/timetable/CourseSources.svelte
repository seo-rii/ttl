<script lang="ts">
	import { Icon } from 'nunui';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { courseLinks } from '../../../schools/courseLinks.ts';
	import type { Lecture } from '../../core/types.ts';
	import type { Exam } from '../../core/exams.ts';

	let { lecture, exam }: { lecture: Lecture; exam?: Exam | null } = $props();
	const settings = getSettings();
	const school = getSchool();
	const planner = getPlanner();
	let l = $derived(settings.messages);
	let links = $derived(courseLinks(school, lecture, planner.catalog?.data ?? [], {
		year: planner.year, term: planner.term, locale: settings.locale
	}, exam));
</script>

{#if links.length}
	<div class="sources">
		{#each links as { href, label }}
			<a {href} target="_blank" rel="noopener noreferrer">
				<Icon icon={label.startsWith('PORTAL_') ? 'lock' : 'open_in_new'} size={15} />
				{l[label]}<span class="sr-only"> ({l.NEW_TAB})</span>
			</a>
		{/each}
	</div>
{/if}

<style>
	.sources {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		margin-top: 4px;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 28px;
		font-size: 13.5px;
		font-weight: 600;
		line-height: 1.3;
		text-decoration: none;
		color: var(--primary);
	}

	a:hover { text-decoration: underline; }
</style>
