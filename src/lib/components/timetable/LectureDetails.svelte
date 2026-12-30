<script lang="ts" module>
	import type { OtlNumbers } from '../../core/links.ts';

	let numbers: OtlNumbers | undefined = $state.raw();
	let loading: Promise<void> | undefined;

	/** Loads the numbers of OTL's courses once, when the first course is opened. */
	function loadNumbers() {
		loading ??= fetch('/otl.json')
			.then(async (response) => {
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				numbers = await response.json();
			})
			.catch(() => {
				loading = undefined;
			});
	}
</script>

<script lang="ts">
	import { Icon } from 'nunui';
	import CoursePopover from './CoursePopover.svelte';
	import MiniWeek from './MiniWeek.svelte';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { examLine, examSummary } from '../../string/exams.ts';
	import { commonSection, meetingLines } from '../../string/schedule.ts';
	import { formatCompetition, isCrowded } from '../../core/compete.ts';
	import { isAddedByHand } from '../../core/lectures.ts';
	import { otlUrl } from '../../core/links.ts';
	import { fullPlace } from '../../core/places.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lecture: Lecture;
		/** The button that opened this. */
		anchor: HTMLElement;
		/** Show a bottom sheet instead of a popover. */
		mobile?: boolean;
		/** The courses that are both in the user's timetable and in the one beside it, from `counterparts()`. */
		common?: ReadonlyMap<unknown, Lecture> | null;
		/** What it means that a course is in both. */
		both?: string;
		onclose: () => void;
	}

	let { lecture, anchor, mobile = false, common, both, onclose }: Props = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let chosen = $derived(planner.isSelected(lecture));
	let favorite = $derived(planner.isFavorite(lecture));
	let times = $derived(meetingLines(l, lecture));
	let where = $derived(fullPlace(lecture.where, school) || (lecture.custom ? '' : l.NO_PLACE));
	let prof = $derived(lecture.prof?.join(', ') || (lecture.custom ? '' : l.NO_PROF));
	let credit = $derived(`${lecture.type ?? ''} ${lecture.credit}${settings.locale === 'ko' ? '' : ' '}${l.CREDIT}`.trim() + (lecture.au ? ` / ${lecture.au} AU` : ''));
	let dept = $derived(lecture.dept === undefined ? undefined : planner.catalog?.deptMap[lecture.dept]);
	let code = $derived([lecture.code, lecture.group].filter(Boolean).join(' '));
	let section = $derived(commonSection(l, lecture, common));
	let conflicts = $derived(planner.conflictsOf(lecture, null));
	/** In the class view, show just the exams for which the section has information. */
	let exams = $derived(lecture.custom ? [] : planner.exam ? [planner.exam] : planner.examModes);
	let examLines = $derived.by(() => {
		const known = exams.filter((exam) => planner.exam || planner.examOf(lecture, exam)?.length !== 0);
		if (!known.length) return [];
		const [first, second] = known.map((exam) => examLine(l, planner.examOf(lecture, exam)));
		if (first === second) return [first];
		return known.flatMap((exam) => {
			const times = planner.examOf(lecture, exam);
			const name = exam === 'midterm' ? l.MIDTERM : l.FINAL;
			if (!times?.length) return [`${name} ${examSummary(l, times)}`];
			return times.map((slot) => [name, examSummary(l, [slot]), slot.room].filter(Boolean).join(' '));
		});
	});
	/** Exams follow the class times, so courses whose classes overlap are not named again. */
	let examConflicts = $derived(new Set(exams.flatMap((exam) => planner.conflictsOf(lecture, exam)).filter((other) => !conflicts.includes(other))));
	let syllabus = $derived.by(() => {
		if (!school.syllabus || lecture.custom || !lecture.code || isAddedByHand(lecture, school)) return;
		const sections = planner.catalog?.data.filter((other) => other.code === lecture.code && !isAddedByHand(other, school)) ?? [];
		return school.syllabus(lecture, sections, { year: planner.year, term: planner.term, locale: settings.locale });
	});
	let otl = $derived(school.otl ? otlUrl(lecture, numbers) : undefined);
	$effect(() => {
		if (school.otl) loadNumbers();
	});
</script>

{#snippet link(href: string, icon: string, title: string)}
	<a {href} class="action" target="_blank" rel="noopener noreferrer">
		<Icon {icon} size={20} />{title}<span class="sr-only"> ({l.NEW_TAB})</span>
	</a>
{/snippet}

{#snippet heart()}
	<button
		type="button"
		class={mobile ? 'icon-button heart' : 'action'}
		class:favorite
		aria-label={mobile ? l.FAVORITE : undefined}
		aria-pressed={mobile ? favorite : undefined}
		onclick={() => planner.toggleFavorite(lecture)}
	>
		<Icon icon="favorite" size={mobile ? 25 : 20} style={favorite ? '--fill:1' : ''} />
		{#if !mobile}{favorite ? l.UNFAVORITE : l.FAVORITE}{/if}
	</button>
{/snippet}

<CoursePopover label={fill(l.COURSE_INFO, { title: lecture.title })} {anchor} next={() => document.getElementById('all-courses')} {mobile} {onclose}>
	{#snippet children(close)}
		<div class="details" class:sheet={mobile}>
			<div class="heading">
				<div>
					<h2>{lecture.title}</h2>
					{#each times as line}<p class="time">{line}</p>{:else}<p class="time">{l.NO_TIME}</p>{/each}
					{#if where}<p>{where}</p>{/if}
					{#each examLines as line}<p>{line}</p>{/each}
					{#if !lecture.custom}
						<p>{credit} · {prof}</p>
						<p>{[dept, code].filter(Boolean).join(' · ')}</p>
						{#if section}<p>{both} · {section}</p>{/if}
					{/if}
				</div>
				{#if mobile && !lecture.custom}{@render heart()}{/if}
			</div>
			{#if school.competition && !lecture.custom}
				<dl>
					<div class:hot={isCrowded(lecture)}><dt>{l.COMPETITIVE}</dt><dd>{formatCompetition(lecture)}</dd></div>
					<div><dt>{l.APPLIED}</dt><dd>{fill(l.PEOPLE, { n: lecture.reg ?? 0 })}</dd></div>
					<div><dt>{l.SEATS}</dt><dd>{fill(l.PEOPLE, { n: lecture.cap ?? 0 })}</dd></div>
				</dl>
			{/if}
			{#if mobile}<MiniWeek {lecture} />{/if}
			{#if conflicts.length}
				<p class="conflict">{fill(l.CONFLICTS, { titles: conflicts.map(({ title }) => title).join(', ') })}</p>
			{/if}
			{#if examConflicts.size}
				<p class="conflict">{fill(l.EXAM_CONFLICTS, { titles: [...examConflicts].map(({ title }) => title).join(', ') })}</p>
			{/if}
			<div class="actions">
				{#if syllabus}{@render link(syllabus, 'description', l.SYLLABUS)}{/if}
				{#if school.history && lecture.code}
					<button type="button" class="action" onclick={() => { close(); planner.history = lecture; }}><Icon icon="history" size={20} />{l.HISTORY}</button>
				{/if}
				{#if otl}{@render link(otl, 'open_in_new', 'OTL')}{/if}
				{#if !mobile && !lecture.custom}{@render heart()}{/if}
				{#if !mobile}
					<button type="button" class="action choose" class:chosen onclick={() => { planner.toggle(lecture); close(); }}>
						<Icon icon={chosen ? 'close' : 'add'} size={20} />{chosen ? l.UNSCHEDULE : l.SCHEDULE}
					</button>
				{/if}
			</div>
			{#if mobile}
				<button type="button" class="press main" class:chosen onclick={() => { planner.toggle(lecture); close(); }}>{chosen ? l.UNSCHEDULE : l.SCHEDULE}</button>
			{/if}
		</div>
	{/snippet}
</CoursePopover>

<style>
	.details {
		--hot: var(--hot-on-glass);
		width: 288px;
		max-width: 100%;
		font-size: 14px;
		line-height: 1.35;
		letter-spacing: -0.02em;
	}

	.heading {
		padding: 16px 16px 13px;

		> div {
			display: grid;
			gap: 3px;
			min-width: 0;
		}
	}

	h2 {
		margin: 0 0 2px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.time {
		font-weight: 550;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	dl {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 2px 8px;
		margin: 0 16px;
		padding: 12px 0 13px;
		border-block: 1px solid var(--separator);
	}

	dt {
		font-size: 12.5px;
		font-weight: 550;
		color: var(--text-muted);
	}

	dd {
		margin: 1px 0 0;
		font-size: 17px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;

		.hot > & {
			color: var(--hot);
		}
	}

	.conflict {
		padding: 11px 16px 0;
		font-size: 13.5px;
		font-weight: 600;
		color: var(--hot);
	}

	.actions {
		padding: 5px 4px 4px;
	}

	.action {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 40px;
		padding: 0 14px 0 12px;
		border: 0;
		border-radius: 16px;
		background: transparent;
		color: inherit;
		font-size: 15px;
		font-weight: 550;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		:global(.notranslate) {
			color: var(--text-muted);
		}

		&.favorite :global(.notranslate) {
			color: var(--hot);
		}
	}

	.choose {
		font-weight: 600;
		color: var(--primary);

		&.chosen {
			color: var(--hot);
		}

		:global(.notranslate.notranslate) {
			color: inherit;
		}
	}

	.sheet {
		box-sizing: border-box;
		width: 100%;
		max-width: 560px;
		margin-inline: auto;
		padding: 4px 20px 22px;
		font-size: 14.5px;

		.heading {
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: 8px;
			padding: 0 0 14px;
		}

		h2 {
			margin-bottom: 3px;
			font-size: 22px;
			line-height: 1.2;
			letter-spacing: -0.035em;
		}

		.time {
			font-size: 15.5px;
			font-weight: 600;
		}

		dl {
			margin: 2px 0 0;
			padding: 13px 0 14px;
			border-bottom: 0;
		}

		dt {
			font-size: 13px;
			font-weight: 500;
		}

		dd {
			font-size: 19px;
		}

		.conflict {
			padding: 10px 2px 0;
			font-size: 14px;
		}

		.actions {
			display: flex;
			gap: 8px;
			padding: 14px 0 0;

			&:empty {
				display: none;
			}
		}

		.action {
			flex: 1 1 auto;
			justify-content: center;
			width: auto;
			min-height: 46px;
			gap: 7px;
			padding: 0 10px;
			background: var(--fill);
			font-weight: 600;
			white-space: nowrap;
		}
	}

	.heart {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: -8px -10px 0 0;
		padding: 0;
		border-radius: 50%;
		color: var(--icon-muted);

		&.favorite {
			color: var(--hot);
		}
	}

	.main {
		width: 100%;
		height: 54px;
		margin-top: 8px;
		border-radius: 27px;
		--ripple: currentColor;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 17px;
		font-weight: 650;

		&.chosen {
			background: var(--fill);
			color: var(--hot);
		}
	}
</style>
