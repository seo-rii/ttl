<script lang="ts">
	import { Icon } from 'nunui';
	import CourseCode from './CourseCode.svelte';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { examLine } from '../../string/exams.ts';
	import { meetingSummary } from '../../string/schedule.ts';
	import { formatCompetition, isCrowded } from '../../core/compete.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture }: { lecture: Lecture } = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let prof = $derived(lecture.prof?.join(', '));
	let times = $derived(planner.exam ? examLine(l, planner.examOf(lecture, planner.exam)) : meetingSummary(l, lecture));
	let conflicting = $derived(planner.conflictsOf(lecture, planner.exam).length > 0);
</script>

<button type="button" aria-haspopup="dialog" onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget)}>
	<span class="about">
		<span class="title">
			<span>{lecture.title}</span>
			{#if planner.isFavorite(lecture)}<Icon icon="favorite" size={16} style="--fill:1" /><span class="sr-only">{l.FAVORITE}</span>{/if}
		</span>
		<span class="second">
			<CourseCode {lecture} />{' · '}{times}{#if conflicting}{' '}<span class="conflict">{l.OVERLAPS}</span>{/if}{#if prof}{' · '}{prof}{/if}
		</span>
	</span>
	{#if school.competition}
		<span class="numbers">
			<span class="ratio" class:hot={isCrowded(lecture)}><span class="sr-only">{l.COMPETITIVE} </span>{formatCompetition(lecture)}</span>
			<span class="seats"><span class="sr-only">{l.APPLIED_SEATS} </span>{lecture.reg ?? 0}/{lecture.cap ?? 0}</span>
		</span>
	{/if}
</button>

<style>
	button {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		height: 62px;
		padding: 0 16px;
		border: 0;
		background: transparent;
		color: var(--text-muted);
		text-align: start;
		cursor: pointer;

		&:focus-visible {
			outline-offset: -3px;
			border-radius: 22px;
		}
	}

	.about,
	.numbers {
		display: grid;
		gap: 2px;
		line-height: 1.22;
	}

	.about {
		flex: 1;
		grid-template-columns: minmax(0, 1fr);
	}

	.title {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 16px;
		font-weight: var(--title-weight);
		letter-spacing: -0.025em;
		color: var(--text);

		> :global(.notranslate) {
			flex: none;
			color: var(--hot);
		}
	}

	.title > :first-child,
	.second {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	/* Small enough for the code, time and professor side by side on a phone 360px wide. */
	.second,
	.seats {
		font-size: 12.5px;
	}

	.second {
		letter-spacing: -0.02em;
	}

	.conflict {
		color: var(--hot);
	}

	.second,
	.numbers {
		font-variant-numeric: tabular-nums;
	}

	.numbers {
		text-align: end;
	}

	.ratio {
		font-size: 14.5px;
		color: var(--text-soft);

		&.hot {
			color: var(--hot);
			font-weight: 500;
		}
	}
</style>
