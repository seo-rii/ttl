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
	import Poster from './Poster.svelte';
	import TableMenu from './TableMenu.svelte';
	import WeekGrid from './WeekGrid.svelte';
	import { Capture } from './capture.svelte.ts';
	import { getSettings, termName } from '../../settings.svelte.ts';
	import { getPlanner, type TableMode } from '../../state/planner.svelte.ts';
	import { busyExamDays, examPeriod, examSpan } from '../../string/exams.ts';
	import { fill } from '../../string/fill.ts';
	import { commonSection } from '../../string/schedule.ts';
	import { hasExams } from '../../core/exams.ts';
	import { courseKey } from '../../core/palette.ts';
	import { parseTermKey } from '../../core/terms.ts';
	import { hasOverlap } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		/** The courses to show: the planner's selection, or a shared timetable. */
		lectures: Lecture[];
		/** A shared timetable is read-only and can be copied over the user's own. */
		shared?: boolean;
		mobile?: boolean;
		/** The courses that are both in a shared timetable and in the user's own, from `commonCourses()`. */
		common?: ReadonlyMap<unknown, Lecture> | null;
		/** They stand out from the others. */
		together?: boolean;
		/** The course list is on screen instead: keep the semester and a one-line summary. */
		compact?: boolean;
		semesters?: string[];
		onsemester?: (semester: string) => void;
		onapply?: () => void;
	}

	let {
		lectures, shared = false, mobile = false, common = null, together = $bindable(false), compact = false, semesters = [], onsemester, onapply
	}: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	/** Another semester is on its way. The courses still shown do not belong to it. */
	let loading = $derived(planner.status === 'loading');

	let sharedHues = $derived(shared ? planner.sharedHues(lectures) : null);
	const hueOf = (lecture: Lecture) => sharedHues?.get(courseKey(lecture)) ?? planner.hueOf(lecture);

	let pointed = $derived(planner.pointed ?? planner.details?.lecture ?? planner.preview);
	let preview = $derived.by(() => {
		const lecture = planner.details?.lecture ?? planner.preview;
		return shared || !lecture || planner.isSelected(lecture) ? null : lecture;
	});

	let credit = $derived(lectures.reduce((sum, lecture) => sum + (lecture.credit || 0), 0));
	let au = $derived(lectures.reduce((sum, lecture) => sum + (lecture.au || 0), 0));
	let courses = $derived(lectures.filter((lecture) => !lecture.custom).length);
	let types = $derived.by(() => {
		const sums = new Map<string, number>();
		for (const { type, credit } of lectures) if (type && credit) sums.set(type, (sums.get(type) ?? 0) + credit);
		return [...sums].sort(([, a], [, b]) => b - a);
	});
	let commonCount = $derived(lectures.filter((lecture) => commonSection(l, lecture, common)).length);
	let timeless = $derived(lectures.filter((lecture) => !lecture.time.length));

	const semesterName = (key: string) => {
		const { year, term } = parseTermKey(key);
		return `${year} ${termName(term, l)}`;
	};
	let options = $derived(semesters.map((key) => ({ value: key, label: semesterName(key) })));

	/** What can be shown here, in the order of the switch. A shared timetable has its classes only. */
	let modes = $derived.by(() => {
		const offered: { key: TableMode; label: string; name: string }[] = [{ key: 'class', label: l.CLASSES, name: l.CLASS_TABLE }];
		if (!shared && hasExams(planner.term)) {
			offered.push({ key: 'midterm', label: l.MID, name: l.MIDTERM_TABLE }, { key: 'final', label: l.FIN, name: l.FINAL_TABLE });
		}
		if (!shared) offered.push({ key: 'map', label: l.MAP, name: l.CAMPUS_MAP });
		return offered;
	});
	let mode = $derived(modes.some(({ key }) => key === planner.mode) ? planner.mode : 'class');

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
	let mapHeight = $state(0);

	let exam = $derived(shared ? null : planner.exam);
	let examined = $derived(exam ? lectures.filter((lecture) => !lecture.custom).map((lecture) => ({ lecture, time: planner.examOf(lecture, exam) })) : []);
	let sittings = $derived(examined.flatMap(({ time }) => time ?? []));
	let missing = $derived(examined.filter(({ time }) => !time?.length));
	/** What the head says about the exams, in place of the credits. */
	let summary = $derived.by(() => {
		if (!exam) return null;
		const place = [settings.locale, planner.semester, exam] as const;
		const pending = missing.some(({ time }) => time);
		return {
			name: exam === 'midterm' ? l.MIDTERM : l.FINAL,
			count: sittings.length > 1 ? fill(l.EXAM_COUNT, { n: sittings.length }) : sittings.length ? l.ONE_EXAM : examined.length && !pending ? l.NO_EXAM : l.EXAMS_TBA,
			when: sittings.length ? examSpan(l, ...place, sittings.map(({ date }) => date)) : examPeriod(l, ...place),
			busy: busyExamDays(l, sittings)
		};
	});

	const capture = new Capture();
</script>

{#snippet chips(list: Lecture[], label: string)}
	<ul aria-label={label}>
		{#each list as lecture (lecture)}
			{@const none = exam && planner.examOf(lecture, exam) === null}
			{@const section = together && commonSection(l, lecture, common)}
			{@const title = section ? `${lecture.title} · ${section}` : lecture.title}
			<li class:aside={together && !section}>
				<CourseChip
					{title}
					hue={hueOf(lecture)}
					note={none ? l.NO_EXAM : undefined}
					aria-label={exam ? fill(none ? l.CHANGE_EXAM : l.ENTER_EXAM, { title: none ? `${title}, ${l.NO_EXAM}` : title }) : undefined}
					aria-haspopup="dialog"
					onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget, exam ?? undefined)}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

<section bind:this={section} class:compact id={shared ? undefined : 'timetable'} tabindex="-1" aria-label={shared ? l.SHARED_TABLE : exam === 'midterm' ? l.MIDTERM_TABLE : exam ? l.FINAL_TABLE : l.TABLE}>
	<div class="light"><Silk height="224px" fade /></div>
	<div class="head" bind:clientHeight={headHeight}>
		{#if shared}
			<h2>{l.SHARED_TABLE}</h2>
		{:else}
			<div class="semester">
				<Dropdown name={l.CHOOSE_SEMESTER} look="quiet" {options} value={planner.semester} onselect={(value) => onsemester?.(String(value))} />
			</div>
		{/if}
		<span class="sr-only" role="status">
			{summary ? [summary.name, summary.count, summary.busy].filter(Boolean).join(', ') : fill(l.TABLE_SUMMARY, { credits: credit, courses })}
		</span>
		<div class="figures" bind:this={figures}>
			<div>
				{#if summary}
					<p class="credits exams enter" aria-hidden="true">{summary.count}</p>
					<p class="types enter"><span>{summary.when}</span> {#if summary.busy}<b>{summary.busy}</b>{/if}</p>
				{:else}
					<p class="credits" aria-hidden="true">
						{#if Number.isInteger(credit)}<RollingNumber value={credit} />{:else}{credit}{/if}<span class="unit">{l.CREDIT}</span>
					</p>
					<p class="types">
						{#each types as [type, sum] (type)}<span>{type} <b>{sum}</b></span>{/each}
						{#if au}<span>AU <b>{au}</b></span>{/if}
					</p>
				{/if}
			</div>
		</div>
		<p class="short" aria-hidden="true">
			{#if summary}{summary.count}{:else}{credit}<span class="unit">{l.CREDIT}</span>{/if}
			<span>{fill(l.COURSE_COUNT, { n: courses })}</span>
		</p>
		<div class="actions" inert={loading}>
			<TableMenu {lectures} {shared} {mobile} oncapture={(options, copy) => capture.start(options, copy, l)} {onapply} />
		</div>
	</div>
	<div class="body" class:mapped={mode === 'map'} style:--map-height="{mapHeight}px" inert={loading}>
		{#if modes.length > 1}
			<div class="modes">
				<ModeSwitch label={l.TABLE_VIEW} {modes} bind:value={() => mode, show} over={mobile && mode === 'map'} />
			</div>
		{:else if common}
			<div class="modes">
				{#if commonCount}
					<button type="button" class="press common" aria-pressed={together} onclick={() => (together = !together)}>
						{fill(l.COMMON_COUNT, { n: commonCount })}
					</button>
				{:else}
					<p class="common">{l.NO_COMMON}</p>
				{/if}
			</div>
		{/if}
		<div class="content" class:away={mode === 'map'} inert={mode === 'map'} bind:this={content}>
			<!-- Kept mounted so the warning is announced when it appears. -->
			<div role="status">
				{#if hasOverlap(lectures.map((lecture) => ({ time: planner.timesOf(lecture, exam) })))}
					<p class="warning enter"><Icon icon="error" size={18} />{exam ? l.EXAM_WARN : l.DUPLICATE_WARN}</p>
				{/if}
			</div>
			{#key grids}
				<WeekGrid
					{lectures}
					{exam}
					{hueOf}
					{preview}
					focused={pointed}
					{common}
					{together}
					slots={!shared && !exam}
					onselect={(lecture, block) => planner.showDetails(lecture, block, exam ?? undefined)}
					label={exam ? l.CHANGE_EXAM : l.COURSE_INFO}
					opens
				/>
			{/key}
			{#if exam && missing.length}
				{@const pending = missing.some(({ time }) => time)}
				<div class="timeless enter">
					<h3 id="exams-missing" tabindex="-1">{pending ? l.EXAMS_MISSING : l.NO_EXAMS}</h3>
					{#if pending}<span>{l.EXAMS_MISSING_HINT}</span>{/if}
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
					{#await import('../map/CampusMap.svelte')}
						<span class="wait"><CircularProgress indeterminate aria-hidden="true" /></span>
					{:then { default: CampusMap }}
						<CampusMap
							{lectures}
							{preview}
							{pointed}
							{mobile}
							top={mobile ? 66 : Math.max(138, headHeight - 12)}
							bottom={mobile ? 92 : 14}
							ondetails={(lecture, anchor) => planner.showDetails(lecture, anchor)}
						/>
					{:catch}
						<p class="wait" role="alert">{l.LOAD_FAILED}</p>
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

	h2 {
		margin: -6px 0 0;
		font-size: 14.5px;
		font-weight: 650;
		line-height: 44px;
	}

	.semester {
		margin: -6px 0 0 -10px;
		font-size: 14.5px;
		font-weight: 650;

		:global(.quiet) {
			color: var(--ink);
		}
	}

	h2,
	.semester {
		width: fit-content;
		max-width: calc(100% - 100px);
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
		display: flex;
		align-items: center;
		height: 38px;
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

		.short {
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

	/* As tall as the switch that the user's own timetable has here, so that both weeks start at the same height. */
	.common {
		display: flex;
		align-items: center;
		width: fit-content;
		height: 42px;
		font-size: 14px;
		font-weight: 500;
	}

	p.common {
		padding: 0 4px;
		color: var(--switch-muted, var(--text-muted));
	}

	button.common {
		padding: 0 15px;
		border-radius: 21px;
		background: var(--fill);

		&:hover {
			background: var(--fill-strong);
		}

		&[aria-pressed='true'] {
			--ripple: currentColor;
			background: var(--primary);
			color: var(--on-primary);
		}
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

		> span {
			font-size: 13px;
			color: var(--text-muted);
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

		.head {
			padding: 20px 24px 16px;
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

		/* Next to a shared timetable there is no room beside the figures: a row of its own below them.
		   The shared one has the courses in common there, or nothing, so that both weeks are level. */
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

		h2 {
			margin: -8px 0 2px;
			font-size: 15.5px;
			line-height: 36px;
		}

		.semester {
			margin: -10px 0 0 -10px;
			font-size: 15.5px;
		}

		.figures > div {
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

		.common {
			height: 40px;
		}

		.short {
			display: none;
		}

		.actions {
			top: 10px;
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
