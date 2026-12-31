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
	let plan = $derived(lecture.plan);
	let showPlan = $state(false);
	let showSources = $state(false);
	let links = $derived(courseLinks(school, lecture, planner.catalog?.data ?? [], {
		year: planner.year, term: planner.term, locale: settings.locale
	}, exam));
</script>

{#if plan || links.length}
	<div class="sources">
		{#if plan}
			<button type="button" aria-expanded={showPlan} onclick={() => showPlan = !showPlan}>
				<Icon icon="description" size={16} />
				{plan.scope === 'course' ? l.COURSE_OUTLINE : l.SYLLABUS}
				<Icon icon={showPlan ? 'expand_less' : 'expand_more'} size={15} />
			</button>
		{/if}
		{#if links.length}
			<button type="button" class="secondary" aria-expanded={showSources} onclick={() => showSources = !showSources}>
				{l.SCHOOL_SOURCES}
				<Icon icon={showSources ? 'expand_less' : 'expand_more'} size={15} />
			</button>
		{/if}
		{#if showSources}
			<div class="links">
				{#each links as { href, label }}
					<a {href} target="_blank" rel="noopener noreferrer">
						<Icon icon={label.startsWith('PORTAL_') ? 'lock' : 'open_in_new'} size={15} />
						{l[label]}<span class="sr-only"> ({l.NEW_TAB})</span>
					</a>
				{/each}
			</div>
		{/if}
		{#if plan && showPlan}
			<!-- A scrollable reading pane must be reachable with the keyboard. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="plan" role="region" aria-label={plan.scope === 'course' ? l.COURSE_OUTLINE : l.SYLLABUS} tabindex="0">
				{#if plan.overview}
					{#if plan.scope !== 'course'}<h3>{l.PLAN_OVERVIEW}</h3>{/if}
					<div>{plan.overview}</div>
				{/if}
				{#if plan.objectives}<h3>{l.PLAN_GOALS}</h3><div>{plan.objectives}</div>{/if}
				{#if plan.grading}<h3>{l.PLAN_GRADING}</h3><div>{plan.grading}</div>{/if}
				{#if plan.textbooks}<h3>{l.PLAN_BOOKS}</h3><div>{plan.textbooks}</div>{/if}
				{#if plan.weeks?.length}
					<h3>{l.PLAN_TOPICS}</h3>
					{#each plan.weeks as week}<div class="week">{week}</div>{/each}
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.sources, .links {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 12px;
		min-width: 0;
	}

	.sources {
		margin-top: 4px;
	}

	.plan, .links {
		flex-basis: 100%;
	}

	.plan {
		min-width: 0;
		max-height: min(40dvh, 330px);
		overflow: auto;
		overscroll-behavior: contain;
		overflow-wrap: anywhere;
		white-space: pre-line;
		font-size: 14px;
		line-height: 1.55;
		padding: 10px 8px 10px 0;
		border-block: 1px solid var(--separator);
		user-select: text;
	}

	.plan h3 {
		font-size: inherit;
		font-weight: 650;
		margin: 12px 0 3px;
	}

	.plan h3:first-child {
		margin-top: 0;
	}

	.week + .week {
		padding-top: 5px;
		margin-top: 5px;
		border-top: 1px solid var(--separator);
	}

	button {
		padding: 0;
		font: inherit;
		cursor: pointer;
		border: 0;
		background: transparent;
	}

	button.secondary {
		color: var(--text-muted);
		font-weight: 500;
	}

	a, button {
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

	a:hover, button:hover { text-decoration: underline; }
</style>
