<script lang="ts">
	import { Icon } from 'nunui';
	import CourseCode from './CourseCode.svelte';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { examSummary } from '../../string/exams.ts';
	import { fill } from '../../string/fill.ts';
	import { meetingLines, meetingSummary } from '../../string/schedule.ts';
	import { formatCompetition, isCrowded } from '../../core/compete.ts';
	import { shortPlace } from '../../core/places.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, onselect }: { lecture: Lecture; onselect: (event: MouseEvent) => void } = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let favorite = $derived(planner.isFavorite(lecture));
	let prof = $derived(lecture.prof?.join(', '));
	let exam = $derived(planner.exam && planner.examOf(lecture, planner.exam));
	let times = $derived(planner.exam ? examSummary(l, exam) : meetingSummary(l, lecture));
	let conflicts = $derived(planner.conflictsOf(lecture, planner.exam));
	let timeTitle = $derived([
		...(!planner.exam && lecture.time.length ? meetingLines(l, lecture) : []),
		...(conflicts.length ? [fill(planner.exam ? l.EXAM_CONFLICTS : l.CONFLICTS, { titles: conflicts.map(({ title }) => title).join(', ') })] : [])
	].join('\n'));
</script>

<button type="button" class="row" onclick={onselect}>
	<span class="title">
		<span class="sr-only">{fill(l.ADD_COURSE, { title: lecture.title })},</span>
		<span aria-hidden="true" title={lecture.title}>{lecture.title}</span>
	</span>
	<span class="code"><CourseCode {lecture} /></span>
	<span class="prof" title={prof}>{prof}</span>
	<span class="time" class:unknown={planner.exam && !exam?.length} title={timeTitle || undefined}>
		{times}{#if conflicts.length}{' '}<span class="conflict">{l.OVERLAPS}</span>{/if}
	</span>
	<span class="place" title={lecture.where}>{shortPlace(lecture.where, school)}</span>
	<span class="type" title={lecture.type}>
		{#if lecture.type}<span class="sr-only">{lecture.type}</span><span aria-hidden="true">{school.shortType(lecture.type)}</span>{/if}
		{lecture.credit}
	</span>
	{#if school.competition}
		<span class="seats" class:hot={isCrowded(lecture)}><span class="sr-only">{l.APPLIED_SEATS} </span>{lecture.reg ?? 0}/{lecture.cap ?? 0}</span>
		<span class="ratio" class:hot={isCrowded(lecture)}><span class="sr-only">{l.COMPETITIVE} </span>{formatCompetition(lecture)}</span>
	{/if}
</button>
<button
	type="button"
	class="icon-button heart"
	aria-label="{l.FAVORITE}: {lecture.title}"
	aria-pressed={favorite}
	onclick={() => planner.toggleFavorite(lecture)}
>
	<Icon icon="favorite" size={18} style={favorite ? '--fill:1' : ''} />
</button>
<button
	type="button"
	class="icon-button more"
	aria-label={fill(l.COURSE_INFO, { title: lecture.title })}
	aria-haspopup="dialog"
	onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget)}
>
	<Icon icon="more_horiz" size={20} />
</button>

<style>
	/* In the columns of the table, see LectureList. */
	.row {
		grid-area: 1 / 1 / auto / -2;
		display: grid;
		grid-template-columns: subgrid;
		align-content: center;
		align-items: baseline;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: 12px;
		background: transparent;
		color: var(--text-muted);
		font-size: 13.5px;
		line-height: 1.3;
		text-align: start;
		cursor: pointer;

		> * {
			overflow: hidden;
			white-space: nowrap;
			text-overflow: ellipsis;
		}
	}

	.title {
		font-size: 15px;
		font-weight: var(--title-weight);
		letter-spacing: -0.025em;
		color: var(--text);
	}

	.code {
		padding-right: 4px;
		font-size: 13px;
		letter-spacing: -0.02em;
	}

	.code,
	.time,
	.place,
	.type,
	.seats,
	.ratio {
		font-variant-numeric: tabular-nums;
	}

	.time {
		letter-spacing: -0.02em;
		color: var(--text-soft);
	}

	.conflict {
		margin-left: 2px;
		font-size: 12px;
		color: var(--hot);
	}

	.unknown {
		color: inherit;
	}

	.seats,
	.ratio {
		text-align: end;
	}

	.ratio {
		color: var(--text-soft);

		&.hot {
			color: var(--hot);
			font-weight: 500;
		}
	}

	.icon-button {
		grid-row: 1;
		display: grid;
		place-items: center;
		padding: 0;
		border-radius: 12px;
		color: var(--icon-muted);
	}

	.more {
		grid-column: -2;
		height: 40px;
	}

	/* At the end of the title, which makes room for it while it shows. */
	.heart {
		grid-column: 1;
		justify-self: end;
		width: 28px;
		height: 32px;

		&[aria-pressed='true'] {
			color: var(--hot);
		}
	}

	.title {
		padding-right: 30px;
	}

	@media (hover: hover) {
		.heart {
			transition: opacity var(--fade), background-color var(--fade), transform var(--move-fast);
		}

		:global(li:not(:hover, :focus-within)) {
			> .heart[aria-pressed='false'] {
				opacity: 0;
			}

			> .row:has(+ .heart[aria-pressed='false']) .title {
				padding-right: 0;
			}
		}
	}
</style>
