<script lang="ts">
	import { Icon } from 'nunui';
	import CourseCode from './CourseCode.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { examLine, examSummary } from '../../string/exams.ts';
	import { fill } from '../../string/fill.ts';
	import { meetingLines, meetingSummary } from '../../string/schedule.ts';
	import { shortType } from '../../string/short.ts';
	import { formatCompetition, isCrowded } from '../../core/compete.ts';
	import type { Lecture } from '../../core/types.ts';

	let { lecture, onselect }: { lecture: Lecture; onselect: (event: MouseEvent) => void } = $props();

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

{#snippet when(text: string)}
	{text}{#if conflicts.length}{' '}<span class="conflict">{l.OVERLAPS}</span>{/if}
{/snippet}

{#snippet type()}
	{#if lecture.type}<span class="sr-only">{lecture.type}</span><span aria-hidden="true">{shortType(lecture.type)}</span>{/if}
	{lecture.credit}
{/snippet}

<button type="button" class="row" onclick={onselect}>
	<span class="name">
		<span class="title" aria-hidden="true">{lecture.title}</span>
		<span class="sr-only">{fill(l.ADD_COURSE, { title: lecture.title })},</span>
		<span class="second">
			<CourseCode {lecture} /><span class="when">{' · '}{@render when(planner.exam ? examLine(l, exam) : times)}</span><span class="rest">{#if prof}{' · '}{prof}{/if}{' · '}<span title={lecture.type}>{@render type()}</span></span>
		</span>
	</span>
	<span class="prof">{prof}</span>
	<span class="time" class:unknown={planner.exam && !exam?.length} title={timeTitle || undefined}>{@render when(times)}</span>
	<span class="type" title={lecture.type}>{@render type()}</span>
	<span class="seats"><span class="sr-only">{l.APPLIED_SEATS} </span>{lecture.reg ?? 0}/{lecture.cap ?? 0}</span>
	<span class="ratio" class:hot={isCrowded(lecture)}><span class="sr-only">{l.COMPETITIVE} </span>{formatCompetition(lecture)}</span>
</button>
<button
	type="button"
	class="icon-button heart"
	aria-label="{l.FAVORITE}: {lecture.title}"
	aria-pressed={favorite}
	onclick={() => planner.toggleFavorite(lecture)}
>
	<Icon icon="favorite" size={19} style={favorite ? '--fill:1' : ''} />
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
	.row {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: 12px;
		background: transparent;
		color: var(--text-muted);
		font-size: 14px;
		line-height: 1.22;
		text-align: start;
		cursor: pointer;

		> * {
			flex: none;
			overflow: hidden;
			white-space: nowrap;
			text-overflow: ellipsis;
		}
	}

	.row .name {
		flex: 1 1 0;
		min-width: 0;
		padding-right: 12px;
	}

	.title,
	.second {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.title {
		font-size: 15px;
		font-weight: var(--title-weight);
		letter-spacing: -0.025em;
		color: var(--text);
	}

	.when,
	.rest {
		display: none;
	}

	.second {
		font-size: 12.5px;
		font-variant-numeric: tabular-nums;
	}

	.prof {
		width: var(--prof);
		padding-right: 8px;
		box-sizing: border-box;
	}

	.time {
		width: var(--time);
		padding-right: 6px;
		box-sizing: border-box;
		letter-spacing: -0.02em;
		color: var(--text-soft);
		font-variant-numeric: tabular-nums;
	}

	.conflict {
		margin-left: 2px;
		font-size: 12px;
		color: var(--hot);
	}

	.unknown {
		color: inherit;
	}

	.type {
		width: var(--type);
	}

	.seats,
	.ratio {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}

	.seats {
		width: var(--seats);
	}

	.ratio {
		width: var(--ratio);
		color: var(--text-soft);

		&.hot {
			color: var(--hot);
			font-weight: 500;
		}
	}

	.icon-button {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 40px;
		padding: 0;
		border-radius: 12px;
		color: var(--icon-muted);
	}

	.heart {
		margin-left: 4px;

		&[aria-pressed='true'] {
			color: var(--hot);
		}
	}

	@media (hover: hover) {
		.heart:not([aria-pressed='true']) {
			opacity: 0;
			transition: opacity var(--fade), background-color var(--fade), transform var(--move-fast);
		}

		:global(li:is(:hover, :focus-within)) > .heart {
			opacity: 1;
		}
	}

	/* Where columns run out of room, the professor and type move next to the code, then the time too.
	   English names need the room earlier. */
	.row:lang(en) {
		.prof,
		.type {
			display: none;
		}

		.rest {
			display: inline;
		}
	}

	@container (max-width: 660px) {
		.prof,
		.type,
		.row:lang(en) .time {
			display: none;
		}

		.rest {
			display: inline;
		}

		.row:lang(en) .when {
			display: inline;
		}
	}

	@container (max-width: 480px) {
		.time {
			display: none;
		}

		.when {
			display: inline;
		}
	}
</style>
