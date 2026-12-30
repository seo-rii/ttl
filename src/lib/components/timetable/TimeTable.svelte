<script module lang="ts">
	/** A timetable beside the user's current one, to look at and to compare: a shared one or another of the user's own. */
	export interface OtherTable {
		name: string;
		shared: boolean;
		/** Goes on with it, or with a copy if it is a shared one. */
		onuse: () => void;
		onclose: () => void;
	}

	export interface Heights {
		figures: number;
		notes: number;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { CircularProgress, Icon } from 'nunui';
	import CourseChip from '../CourseChip.svelte';
	import Dropdown from '../Dropdown.svelte';
	import ModeSwitch from '../ModeSwitch.svelte';
	import RollingNumber from '../RollingNumber.svelte';
	import Silk from '../Silk.svelte';
	import DiffSummary from './DiffSummary.svelte';
	import Poster from './Poster.svelte';
	import ExamPeriod from './ExamPeriod.svelte';
	import TableMenu from './TableMenu.svelte';
	import TableSwitcher from './TableSwitcher.svelte';
	import WeekGrid from './WeekGrid.svelte';
	import { Capture } from './capture.svelte.ts';
	import { loadCampus } from '#schools';
	import { getSchool } from '../../school.ts';
	import { getSettings, shortTermName, termName } from '../../settings.svelte.ts';
	import { getPlanner, type TableMode } from '../../state/planner.svelte.ts';
	import { busyExamDays, periodText } from '../../string/exams.ts';
	import { diffSentence } from '../../string/diff.ts';
	import { fill } from '../../string/fill.ts';
	import { commonSection } from '../../string/schedule.ts';
	import { differs, standsOut, type CourseDiff, type Highlight } from '../../core/lectures.ts';
	import { courseKey } from '../../core/palette.ts';
	import type { TableInfo } from '../../core/tables.ts';
	import { parseTermKey } from '../../core/terms.ts';
	import { hasOverlap } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		/** The courses to show: the planner's selection, or those of another timetable. */
		lectures: Lecture[];
		/** Set for a timetable beside the user's current one, which is read-only. */
		other?: OtherTable | null;
		mobile?: boolean;
		/** What the timetable beside the user's current one has and lacks compared with that. Both show their part of it. */
		diff?: CourseDiff | null;
		/** The courses that are in both, from `counterparts()`. */
		common?: ReadonlyMap<unknown, Lecture> | null;
		highlight?: Highlight;
		/** How high the figures and the notes above the week are. */
		heights?: Heights;
		/** The same of the timetable beside this one, whose rows and hours are to be level with these. */
		beside?: Heights | null;
		/** The course list is on screen instead: keep the semester and a one-line summary. */
		compact?: boolean;
		semesters?: string[];
		onsemester?: (semester: string) => void;
		/** Puts a timetable beside this one: another one of the user's, or the shared one that this was made from. */
		oncompare?: (table: TableInfo) => void;
	}

	let {
		lectures, other = null, mobile = false, diff = null, common = null, highlight = $bindable('none'),
		heights = $bindable(), beside = null, compact = false,
		semesters = [], onsemester, oncompare
	}: Props = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	/** Another semester is on its way. The courses still shown do not belong to it. */
	let loading = $derived(planner.status === 'loading');

	let hues = $derived(other ? planner.sharedHues(lectures) : null);
	const hueOf = (lecture: Lecture) => hues?.get(courseKey(lecture)) ?? planner.hueOf(lecture);

	let pointed = $derived(planner.pointed ?? planner.details?.lecture ?? planner.preview);
	let preview = $derived.by(() => {
		const lecture = planner.details?.lecture ?? planner.preview;
		return other || !lecture || planner.isSelected(lecture) ? null : lecture;
	});

	const creditsOf = (list: Lecture[]) => list.reduce((sum, lecture) => sum + (lecture.credit || 0), 0);
	let credit = $derived(creditsOf(lectures));
	/** How many more this one has than the user's own. */
	let more = $derived(other && diff ? +(credit - creditsOf(planner.selected)).toFixed(1) : 0);
	let au = $derived(lectures.reduce((sum, lecture) => sum + (lecture.au || 0), 0));
	let courses = $derived(lectures.filter((lecture) => !lecture.custom).length);
	let types = $derived.by(() => {
		const sums = new Map<string, number>();
		for (const { type, credit } of school.creditsByType === false ? [] : lectures) if (type && credit) sums.set(type, (sums.get(type) ?? 0) + credit);
		return [...sums].sort(([, a], [, b]) => b - a);
	});
	let timeless = $derived(lectures.filter((lecture) => !lecture.time.length));

	const semesterName = (key: string, short = false) => {
		const { year, term } = parseTermKey(key);
		return short ? `${year % 100} ${shortTermName(term, l)}` : `${year} ${termName(term, l)}`;
	};
	let options = $derived(semesters.map((key) => ({ value: key, label: semesterName(key) })));

	/** What can be shown here, in the order of the switch. Another timetable than the current one has its classes only. */
	let modes = $derived.by(() => {
		const offered: { key: TableMode; label: string; name: string }[] = [{ key: 'class', label: l.CLASSES, name: l.CLASS_TABLE }];
		if (!other) for (const key of planner.examModes) {
			offered.push(key === 'midterm' ? { key, label: l.MID, name: l.MIDTERM_TABLE } : { key, label: l.FIN, name: l.FINAL_TABLE });
		}
		if (!other) offered.push({ key: 'map', label: l.MAP, name: l.CAMPUS_MAP });
		return offered;
	});
	let mode = $derived(modes.some(({ key }) => key === planner.mode) ? planner.mode : 'class');

	/** Which courses can stand out in the timetable beside the user's own, if the two can be compared. */
	let highlights = $derived.by(() => {
		if (!other || !diff) return [];
		const same = diff.same.length + diff.moved.length;
		const different = diff.added.length + diff.removed.length + diff.moved.length;
		return [
			{ key: 'none', label: l.ALL, name: l.ALL },
			{ key: 'common', label: fill(l.IN_BOTH, { n: same }), name: !other.shared ? fill(l.SAME_COUNT, { n: same }) : same ? fill(l.COMMON_COUNT, { n: same }) : l.NO_COMMON, disabled: !same },
			{ key: 'different', label: fill(l.DIFFERENT, { n: different }), name: fill(l.DIFFERENCE_COUNT, { n: different }), disabled: !different }
		] satisfies { key: Highlight; label: string; name: string; disabled?: boolean }[];
	});

	/** Counts the times the map gave way to exams, which then get a new grid.
	    In the old one the classes behind the map would first have to fade out. */
	let grids = $state(0);

	let section: HTMLElement;
	let figures: HTMLElement;
	let content: HTMLElement;
	let resizing: Animation[] = [];

	/** Whichever table the map gives way to is complete beneath it: nothing in it makes an entrance,
	    and where the card or its head gets another height, it does so while the map fades. */
	async function uncover() {
		const heights = () => [section, figures].map((box) => `${box.getBoundingClientRect().height}px`);
		const before = heights();
		await tick();
		for (const part of [figures, content]) {
			for (const animation of part.getAnimations({ subtree: true })) animation.finish();
		}
		const after = heights();
		const timing = { duration: prefersReducedMotion.current ? 0 : 270, easing: 'ease-out' };
		resizing = [section, figures].map((box, i) => box.animate({ height: [before[i], after[i]] }, timing));
	}

	function show(next: TableMode) {
		for (const animation of resizing) animation.cancel();
		if (mode === 'map') {
			uncover();
			if (next !== 'class') grids += 1;
		}
		planner.mode = next;
	}

	let headHeight = $state(0);
	let headWidth = $state(0);
	/** Two timetables side by side: the semester leaves the timetable's name its room. */
	let tight = $derived(!!beside && headWidth < 460);
	let figureHeight = $state(0);
	let noteHeight = $state(0);
	$effect(() => {
		heights = { figures: figureHeight, notes: noteHeight };
	});
	let mapHeight = $state(0);

	let exam = $derived(other ? null : planner.exam);
	let examined = $derived(exam ? lectures.filter((lecture) => !lecture.custom).map((lecture) => ({ lecture, time: planner.examOf(lecture, exam) })) : []);
	let sittings = $derived(examined.flatMap(({ time }) => time ?? []));
	let missing = $derived(examined.filter(({ time }) => !time?.length));
	/** What the head says about the exams, in place of the credits. */
	let summary = $derived.by(() => {
		if (!exam) return null;
		const period = periodText(l, settings.locale, exam, planner.periodsOfExams[exam]);
		const scope = exam === 'midterm' ? planner.announced?.midtermNote : planner.announced?.finalNote;
		const note = planner.ownPeriod(exam) ? l.OWN_PERIOD : scope?.[settings.locale];
		const pending = missing.some(({ time }) => time);
		return {
			name: exam === 'midterm' ? l.MIDTERM : l.FINAL,
			count: sittings.length > 1 ? fill(l.EXAM_COUNT, { n: sittings.length }) : sittings.length ? l.ONE_EXAM : examined.length && !pending ? l.NO_EXAM : l.EXAMS_TBA,
			when: [period, note].filter(Boolean).join(' · '),
			busy: busyExamDays(l, sittings)
		};
	});

	const capture = new Capture();
</script>

{#snippet menu()}
	<TableMenu {lectures} {other} {mobile} oncapture={(options, copy) => capture.start(options, copy, l)} />
{/snippet}

{#snippet chips(list: Lecture[], label: string)}
	<ul aria-label={label}>
		{#each list as lecture (lecture)}
			{@const none = exam && planner.examOf(lecture, exam) === null}
			{@const stands = highlight !== 'none' && !!common && standsOut(lecture, common, highlight)}
			{@const section = stands && commonSection(l, lecture, common)}
			{@const title = section ? `${lecture.title} · ${section}` : lecture.title}
			<li class:aside={highlight !== 'none' && !stands}>
				<CourseChip
					{title}
					hue={hueOf(lecture)}
					note={none ? l.NO_EXAM : undefined}
					aside={!!none}
					aria-label={exam ? fill(none ? l.CHANGE_EXAM : l.ENTER_EXAM, { title: none ? `${title}, ${l.NO_EXAM}` : title }) : undefined}
					aria-haspopup="dialog"
					onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget, exam ?? undefined)}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

<section
	bind:this={section}
	class:compact
	class:other
	id={other ? 'other-timetable' : 'timetable'}
	tabindex="-1"
	aria-label={other ? (other.shared ? other.name : `${l.COMPARED_TABLE}, ${other.name}`) : exam === 'midterm' ? l.MIDTERM_TABLE : exam ? l.FINAL_TABLE : l.TABLE}
>
	<div class="light"><Silk height="224px" fade /></div>
	<div class="head" bind:clientHeight={headHeight} bind:clientWidth={headWidth}>
		{#if other}
			<div class="title">
				<h2>{other.name}</h2>
				{@render menu()}
			</div>
		{:else}
			<div class="names">
				<Dropdown name={l.CHOOSE_SEMESTER} look="quiet" {options} label={tight ? semesterName(planner.semester, true) : undefined} value={planner.semester} onselect={(value) => onsemester?.(String(value))} />
				<div class="name" class:restored={planner.restored} inert={loading}>
					<TableSwitcher {mobile} {oncompare} />
				</div>
				<p class="short" aria-hidden="true">
					{#if summary}{summary.count}{:else}{credit}<span class="unit">{l.CREDIT}</span>{/if}
					<span>{fill(l.COURSE_COUNT, { n: courses })}</span>
				</p>
			</div>
		{/if}
		<span class="sr-only" role="status">
			{summary ? [summary.when || summary.name, summary.count, summary.busy].filter(Boolean).join(', ') : fill(l.TABLE_SUMMARY, { credits: credit, courses })}{other && diff ? `. ${diffSentence(l, diff)}` : ''}
		</span>
		<div class="figures" bind:this={figures} style:min-height={beside && `${beside.figures}px`}>
			<div bind:clientHeight={figureHeight}>
				{#if summary}
					<p class="credits exams enter" aria-hidden="true">{summary.count}</p>
					<div class="types enter" inert={compact}>
						{#if exam}
							{#key planner.semester + exam}<ExamPeriod {exam} label={summary.when} {mobile} />{/key}
						{/if}
						{#if summary.busy}<b>{summary.busy}</b>{/if}
					</div>
				{:else}
					<p class="credits" aria-hidden="true">
						{#if Number.isInteger(credit)}<RollingNumber value={credit} />{:else}{credit}{/if}<span class="unit">{l.CREDIT}</span>
						{#if more}<span class="more">{more > 0 ? '+' : '−'}{Math.abs(more)}<span class="unit">{l.CREDIT}</span></span>{/if}
					</p>
					<p class="types">
						{#each types as [type, sum] (type)}<span>{type} <b>{sum}</b></span>{/each}
						{#if au}<span>AU <b>{au}</b></span>{/if}
					</p>
				{/if}
			</div>
		</div>
		{#if !other}<div class="actions" inert={loading}>{@render menu()}</div>{/if}
	</div>
	<div class="body" class:mapped={mode === 'map'} style:--map-height="{mapHeight}px" inert={loading}>
		{#if modes.length > 1}
			<div class="modes">
				<ModeSwitch label={l.TABLE_VIEW} {modes} bind:value={() => mode, show} over={mobile && mode === 'map'} />
			</div>
		{:else if highlights.length}
			<div class="modes">
				<ModeSwitch label={l.HIGHLIGHT} modes={highlights} bind:value={highlight} />
			</div>
		{/if}
		<div class="content" class:away={mode === 'map'} inert={mode === 'map'} bind:this={content}>
			<div style:min-height={beside && `${beside.notes}px`}>
				<div bind:clientHeight={noteHeight}>
					{#if diff && (highlight === 'different' || !differs(diff))}
						<DiffSummary {diff} {hueOf} own={!other} alone={mobile} shared={other?.shared} />
					{/if}
					<!-- Kept mounted so the warning is announced when it appears. -->
					<div role="status">
						{#if hasOverlap(lectures.map((lecture) => ({ time: planner.timesOf(lecture, exam) })))}
							<p class="warning enter"><Icon icon="error" size={18} />{exam ? l.EXAM_WARN : l.DUPLICATE_WARN}</p>
						{/if}
					</div>
				</div>
			</div>
			{#key grids}
				<WeekGrid
					{lectures}
					{exam}
					{hueOf}
					{preview}
					focused={pointed}
					{common}
					{highlight}
					slots={!other && !exam}
					onselect={(lecture, block, index) => planner.showDetails(lecture, block, exam ?? undefined, index)}
					label={exam ? l.CHANGE_EXAM : l.COURSE_INFO}
					opens
				/>
			{/key}
			{#if exam && missing.length}
				{@const pending = missing.some(({ time }) => time)}
				<div class="timeless enter">
					<h3 id="exams-missing" tabindex="-1">{pending ? l.EXAMS_MISSING : l.NO_EXAMS}</h3>
					{@render chips(missing.map(({ lecture }) => lecture), pending ? l.EXAMS_MISSING : l.NO_EXAMS)}
				</div>
			{:else if !exam && timeless.length}
				<div class="timeless enter">
					<h3>{l.NO_TIME}</h3>
					{@render chips(timeless, l.NO_TIME)}
				</div>
			{/if}
		</div>
		{#if mode === 'map'}
			<div class="map" bind:clientHeight={mapHeight} out:fade={prefersReducedMotion.current ? { duration: 0 } : { delay: 50, duration: 220 }}>
				<div>
					{#await Promise.all([import('../map/CampusMap.svelte'), loadCampus(school.id)])}
						<span class="wait"><CircularProgress indeterminate aria-hidden="true" /></span>
					{:then [{ default: CampusMap }, campus]}
						<CampusMap
							{campus}
							{lectures}
							{preview}
							{pointed}
							{mobile}
							top={mobile ? 66 : Math.max(138, headHeight - 12)}
							bottom={mobile ? 92 : 14}
							ondetails={(lecture, anchor) => planner.showDetails(lecture, anchor)}
						/>
					{:catch}
						<p class="wait" role="alert">{l.MAP_FAILED}</p>
					{/await}
				</div>
			</div>
		{/if}
	</div>
</section>

{#if capture.drawing}
	<Poster {lectures} {exam} {summary} {hueOf} {credit} {types} {...capture.drawing} />
{/if}

<style>
	/* On a phone the head lies on the page's silk and the grid on a sheet below it.
	   On a wide screen both are one card with a silk of its own. */
	section {
		position: relative;
		box-sizing: border-box;
		min-width: 0;
		display: flex;
		flex-direction: column;

		&:not(.compact) {
			flex: 1;
		}
	}

	.light {
		display: none;
	}

	.head {
		position: relative;
		z-index: 1;
		padding: 4px 20px 18px;
		color: var(--ink);
		transition: padding var(--move);
	}

	.title,
	.names {
		display: flex;
		margin-top: -6px;
		font-size: 14.5px;
		font-weight: 650;
		white-space: nowrap;
	}

	.title {
		justify-content: space-between;
		gap: 8px;
		margin-right: -14px;
	}

	h2 {
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font: inherit;
		line-height: 44px;
	}

	.names {
		margin-left: -10px;

		:global(.quiet) {
			color: var(--ink);
		}
	}

	/* The server does not know which timetable it is. It takes its place without moving anything. */
	.name {
		min-width: 0;
		font-weight: 550;
		opacity: 0;
		transition: opacity var(--fade);

		&.restored {
			opacity: 1;
		}

		/* A long name is cut. */
		:global(.trigger) {
			max-width: 100%;
		}
	}

	.figures {
		display: grid;
		grid-template-rows: 1fr;
		transition: grid-template-rows var(--move), opacity var(--fade), transform var(--move);

		> div {
			min-height: 0;
			overflow: hidden;
			padding-right: 92px;
		}
	}

	p {
		margin: 0;
	}

	.credits {
		display: flex;
		align-items: baseline;
		margin-left: -0.05em;
		font-size: 38px;
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.045em;
		white-space: nowrap;
	}

	.unit {
		margin-left: 2px;

		.credits > & {
			font-size: 0.6em;
			font-weight: 700;
		}

		&:lang(en) {
			margin-left: 0.25em;
		}
	}

	.more {
		margin-left: 9px;
		font-size: 14.5px;
		font-weight: 600;
		letter-spacing: -0.02em;
		color: var(--ink-soft);
	}

	.types {
		display: flex;
		flex-wrap: wrap;
		gap: 0 10px;
		min-height: 1.25em;
		margin-top: 7px;
		font-size: 13px;
		font-weight: 550;
		line-height: 1.25;
		color: var(--ink-soft);
		font-variant-numeric: tabular-nums;

		b {
			font-weight: 750;
			color: var(--ink);
		}
	}

	.short {
		position: absolute;
		top: 0;
		right: 20px;
		flex: none;
		display: flex;
		align-items: center;
		height: 44px;
		margin-left: auto;
		padding-left: 8px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
		opacity: 0;
		transform: translateY(10px);
		transition: opacity var(--fade), transform var(--move);

		> :last-child {
			margin-left: 7px;
			font-size: 14px;
			font-weight: 550;
			color: var(--ink-soft);

			/* Rather than cutting the timetable's name. */
			@media (max-width: 379.98px) {
				display: none;
			}

			&:lang(en) {
				@media (max-width: 459.98px) {
					display: none;
				}
			}
		}
	}

	.actions {
		position: absolute;
		right: 6px;
		bottom: 12px;
		transition: opacity var(--fade), visibility 0s;
	}

	.compact {
		.figures {
			grid-template-rows: 0fr;
			opacity: 0;
			transform: translateY(-10px);
		}

		/* The names beside it leave it its room. */
		.short {
			position: static;
			opacity: 1;
			transform: none;
		}

		.actions {
			opacity: 0;
			visibility: hidden;
		}

		.head {
			padding-bottom: 10px;
		}

		.body {
			display: none;
		}
	}

	/* Clipped rather than hidden, so that focus can never scroll to the glow outside. */
	.body {
		position: relative;
		flex: 1;
		overflow: clip;
		padding: 4px 8px calc(110px + env(safe-area-inset-bottom)) 2px;
		border-radius: 26px 26px 0 0;
		background: var(--card-solid);
	}

	.modes {
		position: relative;
		z-index: 2;
		padding: 8px 8px 8px 14px;
	}

	/* On a phone the map is what is left of the screen under the head. On a wide screen it lies under
	   the card's head and follows the page, so that the whole campus is in view however long the card is. */
	.map {
		position: absolute;
		z-index: 0;
		inset: 0;

		/* It goes at the size it had: first the campus, then the ground over what it covered. */
		.body:not(.mapped) > & {
			bottom: auto;
			height: var(--map-height);

			> div {
				opacity: 0;
			}
		}

		&::before {
			content: '';
			position: absolute;
			inset: 0;
			background: var(--map-ground);
			animation: fade-in 320ms ease-out;
		}

		> div {
			position: sticky;
			top: 0;
			height: 100%;
			transition: opacity 120ms ease-out;
		}
	}

	@media (max-width: 1099.98px) {
		.mapped {
			min-height: 440px;
			padding-bottom: 0;
		}
	}

	.wait {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		padding: 0 20px;
		text-align: center;
		animation: enter 200ms 400ms backwards;
	}

	/* Nothing in it rises above the map, nor the map above the head. */
	.content {
		position: relative;
		z-index: 0;

		&:has(> :global(.many)) {
			overflow-x: auto;
			padding-bottom: 10px;
		}
	}

	/* Still laid out, or its blocks would all make their entrance again when the map goes. */
	.away {
		position: absolute;
		inset: 0 8px auto 2px;
		visibility: hidden;
	}

	.warning {
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 10px 12px 0 18px;
		font-size: 13.5px;
		font-weight: 550;
		color: var(--hot);
	}

	.timeless {
		position: relative;
		padding: 20px 6px 0 14px;

		h3 {
			display: inline-block;
			margin: 0;
			padding: 0 4px 8px;
			font-size: 14.5px;
			font-weight: 650;
			letter-spacing: -0.03em;
		}

		ul {
			display: flex;
			flex-wrap: wrap;
			gap: 6px;
			margin: 0;
			padding: 0;
			list-style: none;
		}

		/* Without colour, like the chip of a course that has no exam. */
		.aside {
			:global(.chip) {
				background: var(--fill);
				color: var(--text-muted);
			}

			:global(.noise) {
				display: none;
			}
		}
	}

	@media (min-width: 1100px) {
		section:not(.compact) {
			flex: 1 1 var(--table-basis, 440px);
			container-type: inline-size;
			overflow: clip;
			border-radius: 28px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
		}

		.light {
			display: block;
		}

		/* The switch below the figures would be over them until there is room for it. */
		.head {
			padding: 20px 24px 16px;
			transition: none;
		}

		/* In the lower right corner of the head. */
		.modes {
			--switch-track: light-dark(#ffffff7a, #ffffff14);
			--switch-thumb: light-dark(#fff, #ffffff2e);
			--switch-text: var(--ink);
			--switch-muted: var(--ink-soft);
			position: absolute;
			top: 56px;
			right: 20px;
			padding: 0;
		}

		/* Two timetables side by side have no room beside the figures: a row of its own below them, in both. */
		@container (max-width: 454px) {
			.head {
				padding-bottom: 68px;
			}

			.modes {
				--switch-width: 100%;
				top: auto;
				left: 20px;
				margin-top: -56px;
			}

			/* So that "시간표 1" is never cut. */
			.names {
				margin-left: -6px;

				:global(.quiet) {
					padding: 0 4px 0 6px;
				}
			}
		}

		/* Three choices, which are longer than the names of the modes. */
		@container (min-width: 454.02px) {
			.other .modes {
				--switch-width: 228px;
			}
		}

		/* The credits right before it say what this is a number of. */
		@container (min-width: 454.02px) and (max-width: 520px) {
			.more .unit:lang(en) {
				display: none;
			}
		}

		.map {
			/* Within the card's rim. */
			inset: 1px;
			border-radius: 27px;
			overflow: clip;

			&::before {
				mask: linear-gradient(transparent 64px, #000 142px);
			}

			> div {
				min-height: 560px;
				height: min(100%, 100dvh - 90px);
			}
		}

		/* Keeps its room, so that the card does not change its size. */
		.away {
			position: relative;
			inset: auto;
		}

		.title,
		.names {
			height: 40px;
			margin-top: -10px;
			font-size: 15.5px;
		}

		.title {
			align-items: center;
			margin-right: -12px;
		}

		/* Next to the actions. */
		.names {
			padding-right: 120px;
		}

		.figures > div {
			align-self: start;
			padding-right: 0;
		}

		.credits {
			margin-top: 2px;
			font-size: 46px;
		}

		/* The switch is next to it. */
		.exams {
			font-size: 40px;
			line-height: 46px;

			@container (max-width: 520px) {
				font-size: 32px;
			}
		}

		.types {
			margin-top: 10px;
			font-size: 14px;
		}

		.short {
			display: none;
		}

		.actions {
			top: 8px;
			right: 12px;
			bottom: auto;
		}

		.body {
			position: static;
			padding: 0 14px 20px 6px;
			overflow: visible;
			border-radius: 0;
			background: none;
		}

		.warning {
			padding: 2px 18px 0;
			font-size: 14px;
		}

		.timeless {
			padding-top: 24px;

			h3 {
				font-size: 15px;
			}
		}
	}
</style>
