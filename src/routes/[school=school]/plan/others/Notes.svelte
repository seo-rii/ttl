<script lang="ts">
	import { Icon } from 'nunui';
	import type { SchoolProfile, SchoolReport } from '#lib/graduation/school/evaluate.ts';
	import type { Cited, Graduation } from '#lib/graduation/school/format.ts';
	import type { Planner } from '../planner.svelte.ts';
	import Source from './Source.svelte';

	/** What is not known, what only counts towards the total, and the documents behind all of it. */
	let { planner }: { planner: Planner<SchoolProfile, SchoolReport> } = $props();

	let { t, report, rules } = $derived(planner);
	let checked = $derived((rules as typeof rules & { graduation: Graduation }).graduation.checked);
	/** Each document once, without the pages. */
	let sources = $derived([...new Set([...report.sources, ...report.rows.flatMap((row) => row.sources), ...report.conditions].map(({ source }: Cited) => source))]);
</script>

<div class="notes">
	{#if report.review.length}
		<ul class="review">
			{#each report.review as note}<li><Icon icon="info" size={18} /><span>{note}</span></li>{/each}
		</ul>
	{/if}
	{#if report.unassigned.length}
		<h3>{t('총학점에만 반영한 과목', 'Only in the total')}<span>{planner.credits(report.unassigned)}</span></h3>
		<ul class="courses">
			{#each report.unassigned as course}
				<li><span>{planner.title(course)}</span><span>{course.code}</span><span>{planner.credits([course])}</span></li>
			{/each}
		</ul>
	{/if}
	<p>{t('담은 과목을 모두 통과한 것으로 계산. 실제 졸업사정은 학과와 학사시스템에서 확인',
		'Assumes every course in the plan was passed. Verify official results with your department')}</p>
	<h3>{t('기준', 'Sources')}<span>{t(`${checked} 확인`, `as of ${checked}`)}</span></h3>
	<ul class="sources">
		{#each sources as source (source)}<li><Source {planner} cited={{ source }} dated /></li>{/each}
	</ul>
</div>

<style>
	.notes {
		font-size: 14px;
		font-weight: 450;
		line-height: 1.5;
		letter-spacing: -0.015em;
		color: var(--text-soft);
		word-break: keep-all;
		overflow-wrap: anywhere;
	}

	h3 {
		display: flex;
		align-items: baseline;
		gap: 7px;
		margin: 14px 0 4px;
		font-size: 15.5px;
		font-weight: 650;
		letter-spacing: -0.03em;
		color: var(--text);

		span {
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
		}
	}

	p {
		margin: 10px 0 0;
		color: var(--text-muted);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.review {
		display: grid;
		gap: 6px;
		font-weight: 500;
		color: var(--text);

		li {
			display: flex;
			gap: 7px;
		}

		:global(.notranslate) {
			flex: none;
			margin-top: 1px;
			color: var(--primary);
		}
	}

	.courses li {
		display: flex;
		gap: 10px;
		padding: 3px 0;
		font-variant-numeric: tabular-nums;

		> :first-child {
			flex: 1;
			color: var(--text);
		}

		> :last-child {
			white-space: nowrap;
		}
	}

	.sources {
		display: grid;
		gap: 3px;
		font-size: 13px;
		color: var(--text-muted);
	}
</style>
