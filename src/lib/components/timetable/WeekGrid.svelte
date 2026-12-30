<script lang="ts">
	import { fade } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import LectureBlock from './LectureBlock.svelte';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { shortDate } from '../../string/exams.ts';
	import { commonSection, duration, weekLabel } from '../../string/schedule.ts';
	import { examColumns, type Exam, type ExamColumn } from '../../core/exams.ts';
	import { standsOut, type Highlight } from '../../core/lectures.ts';
	import { courseKey, courseStyle, glowLean } from '../../core/palette.ts';
	import {
		DAY_KEYS, classMinutes, formatClock, formatRange, freeTimes, layoutBlocks, tableDays, tableEndHour, tableStartHour
	} from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		/** Show when the courses have this exam instead of their classes. */
		exam?: Exam | null;
		hueOf: (lecture: Lecture) => number;
		/** Shown among the others with a dashed outline. */
		preview?: Lecture | null;
		/** The course whose glow is at full strength. */
		focused?: Lecture | null;
		/** The courses that are in another timetable too, from `counterparts()`. */
		common?: ReadonlyMap<unknown, Lecture> | null;
		/** Only the courses that stand out have their colours, with the glow at full strength. */
		highlight?: Highlight;
		/** Pressing a free time filters the course list by it. */
		slots?: boolean;
		/** For the saved image: nothing reacts and nothing moves. */
		still?: boolean;
		/** What pressing a block does. `label` names it, `opens` when it shows a dialog. */
		onselect?: (lecture: Lecture, block: HTMLElement, index: number) => void;
		label?: string;
		opens?: boolean;
	}

	let {
		lectures, exam = null, hueOf, preview = null, focused = null, common = null, highlight = 'none', slots = false, still = false,
		onselect, label = '{title}', opens = false
	}: Props = $props();

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let visible = $derived(preview ? [...lectures, preview] : lectures);
	let timed = $derived(visible.map((lecture) => ({ time: planner.timesOf(lecture, exam) })));
	let columns: ExamColumn[] = $derived(exam
		? examColumns(planner.examDays[exam], timed.flatMap(({ time }) => time))
		: tableDays(timed).map((date) => ({ date })));
	// The layout works in column numbers. Course storage always uses actual weekdays.
	let all = $derived(!exam ? timed : timed.map(({ time }) => ({
		time: time.map((slot) => ({ ...slot, date: columns.findIndex((day) => slot.on ? day.on === slot.on : !day.on && day.date === slot.date) }))
	})));
	let shown = $derived(all.slice(0, lectures.length));
	let layout = $derived(layoutBlocks(all));
	let days = $derived(columns.map((_, i) => i));
	let start = $derived(tableStartHour(all));
	/** The usual exam hours go on into the evening. */
	let end = $derived(tableEndHour(all, exam ? 19 : 18));
	let empty = $derived.by(() => {
		if (layout.some((placements) => placements.length)) return null;
		const courses = lectures.filter((lecture) => !lecture.custom);
		if (!exam || !courses.length) return visible.length ? null : { title: l.EMPTY_TABLE, hint: l.EMPTY_TABLE_HINT };
		if (courses.every((lecture) => planner.examOf(lecture, exam) === null)) return { title: l.NO_EXAM, hint: '' };
		return { title: '', hint: school.id === 'kaist' ? fill(l.EXAMS_PENDING, { school: school.shortName }) : l.EXAM_INPUT_HINT };
	});
	/** What the time filter of the course list covers here, on each of its days. */
	let picked = $derived.by(() => {
		const range = planner.slot;
		if (!range) return [];
		const from = Math.max(range.start, start * 60), to = Math.min(range.end, end * 60);
		return from < to ? days.filter((date) => range.date === null || range.date === date).map((date) => ({ date, from, to })) : [];
	});
	/** Whether a course stands out or steps back, or neither. */
	const standing = (lecture: Lecture) => (common && highlight !== 'none' ? (standsOut(lecture, common, highlight) ? 'out' : 'aside') : null);
	let hours = $derived(Array.from({ length: end - start + 1 }, (_, i) => start + i));
	let leave = $derived({ duration: still || prefersReducedMotion.current ? 0 : 200 });

	/** Where a stretch of time goes, as CSS. Classes at the same time share the day's width. */
	function area(date: number, from: number, to: number, column = 0, columns = 1) {
		const height = (end - start) * 60;
		const percent = (value: number) => `${+value.toFixed(3)}%`;
		return `left:calc(${percent((date + column / columns) * 100 / days.length)} + 2px);`
			+ `width:calc(${percent(100 / days.length / columns)} - 4px);`
			+ `top:calc(${percent((from - start * 60) * 100 / height)} + 2px);`
			+ `height:calc(${percent((to - from) * 100 / height)} - 4px)`;
	}

	function areaOf({ slot, column, columns }: (typeof layout)[number][number]) {
		return area(slot.date, slot.sh * 60 + slot.sm, slot.eh * 60 + slot.em, column, columns);
	}

	function point(lecture: Lecture | null) {
		if (!still) planner.pointed = lecture;
	}
</script>

{#snippet glow(sand: boolean)}
	<div class="glow" class:sand aria-hidden="true">
		<div>
			{#each visible as lecture, i (lecture)}
				{@const stands = standing(lecture)}
				{#each layout[i] ?? [] as placement}
					<div
						class="course"
						class:focused={focused === lecture || stands === 'out'}
						class:aside={stands === 'aside'}
						style="{courseStyle(hueOf(lecture))};{areaOf(placement)}"
						style:transform={sand ? glowLean(courseKey(lecture), placement.slot.date) : undefined}
						out:fade={leave}
					></div>
				{/each}
			{/each}
		</div>
	</div>
{/snippet}

<div class="week" class:still class:exam class:many={days.length > 7} style:--days={days.length} style:--hours={end - start}>
	<div class="days">
		<span></span>
		{#each days as date}
			{@const minutes = classMinutes(shown, date)}
			<span class:quiet={exam && !minutes}>
				{l[DAY_KEYS[columns[date].date]]}<span class="total">{exam ? (columns[date].on ? shortDate(columns[date].on!) : '') : minutes ? fill(l.HOURS, { n: +(minutes / 60).toFixed(1) }) : l.NO_CLASS}</span>
			</span>
		{/each}
	</div>
	<div class="hours" aria-hidden="true">
		{#each hours as hour (hour)}<span style:top="{(hour - start) * 100 / (end - start)}%">{hour}</span>{/each}
	</div>
	<div class="grid">
		{@render glow(false)}
		{@render glow(true)}
		{#each hours as hour (hour)}
			<span class="line" aria-hidden="true" style:top="{(hour - start) * 100 / (end - start)}%"></span>
		{/each}
		{#each days as date}
			{#each freeTimes(shown, date) as [from, to]}
				<span class="free" style={area(date, from, to)}>{fill(exam ? l.EXAM_GAP : l.FREE_TIME, { time: duration(l, to - from) })}</span>
			{/each}
		{/each}
		{#if slots}
			{#each picked as { date, from, to }}
				<span class="picked" aria-hidden="true" style={area(date, from, to)}></span>
			{/each}
			{#each days as date}
				{#each planner.periods as [from, to]}
					{#if from >= start * 60 && from < end * 60}
						<!-- A mouse shortcut for the time filter of the course list, which works with a keyboard. -->
						<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
						<div
							class="slot"
							title="{l[DAY_KEYS[date]]} {formatClock(from)}–{formatClock(to)}"
							aria-hidden="true"
							onclick={() => planner.toggleSlot({ date, start: from, end: to })}
							style={area(date, from, Math.min(to, end * 60))}
						></div>
					{/if}
				{/each}
			{/each}
		{/if}
		{#each visible as lecture, i (lecture)}
			{@const section = commonSection(l, lecture, common)}
			{@const stands = standing(lecture)}
			{#each layout[i] ?? [] as placement, index}
				{@const { slot } = placement}
				{@const week = weekLabel(l, slot)}
				<LectureBlock
					{lecture}
					{slot}
					exam={!!exam}
					hue={hueOf(lecture)}
					area={areaOf(placement)}
					preview={lecture === preview}
					note={week ?? (stands === 'out' ? section : undefined)}
					aside={stands === 'aside' && lecture !== preview}
					tabindex={still ? -1 : undefined}
					aria-label={fill(label, { title: [lecture.title, slot.on, `${l[DAY_KEYS[columns[slot.date].date]]} ${formatRange(slot)}`, week, slot.room, section].filter(Boolean).join(', ') })}
					aria-haspopup={opens ? 'dialog' : undefined}
					onclick={({ currentTarget }) => onselect?.(lecture, currentTarget, index)}
					onpointerenter={({ pointerType }) => pointerType === 'mouse' && point(lecture)}
					onpointerleave={() => point(null)}
					onfocus={() => point(lecture)}
					onblur={() => point(null)}
				/>
			{/each}
		{/each}
		{#if empty}
			<div class="empty enter" class:single={!empty.title || !empty.hint}>
				{#if empty.title}<strong>{empty.title}</strong>{/if}
				{#if empty.hint}<span>{empty.hint}</span>{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.many:not(.still) {
		min-width: calc(var(--hour-width) + 55px * var(--days));
	}

	.exam .total {
		display: block;
		margin: 3px 0 0;
	}

	.week {
		--hour-width: 28px;
		--block-radius: 10px;
		--block-border: 1px;
		display: grid;
		grid-template-columns: var(--hour-width) minmax(0, 1fr);
		grid-template-rows: auto calc(var(--hours) * var(--hour-height, 57px));
	}

	.days {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: var(--hour-width) repeat(var(--days), minmax(0, 1fr));
		padding: 12px 0 10px;
		text-align: center;
		font-size: 14px;
		font-weight: 650;
		line-height: 1.2;
		white-space: nowrap;
	}

	.quiet {
		color: var(--text-muted);
	}

	.total {
		margin-left: 3px;
		font-size: 11.5px;
		font-weight: 500;
		color: var(--text-muted);
	}

	.hours,
	.grid {
		position: relative;
	}

	.hours {
		font-size: 12px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		color: var(--text-muted);

		span {
			position: absolute;
			right: 7px;
			transform: translateY(-50%);
		}
	}

	.line {
		position: absolute;
		left: 0;
		right: 0;
		height: 1px;
		background: var(--line);
	}

	.free {
		position: absolute;
		display: grid;
		place-items: center;
		text-align: center;
		font-size: 11.5px;
		font-weight: 500;
		letter-spacing: -0.05em;
		white-space: nowrap;
		color: var(--text-muted);
	}

	.slot,
	.picked {
		position: absolute;
		border-radius: var(--block-radius);
	}

	.slot {
		cursor: pointer;
		transition: background-color var(--fade);

		@media (hover: hover) {
			&:hover {
				background: var(--fill);
			}
		}
	}

	.picked {
		background: color-mix(in srgb, var(--primary-bright) 15%, transparent);
		box-shadow: inset 0 0 0 1.25px color-mix(in srgb, var(--primary-bright) 70%, transparent);
	}

	.empty {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 6px;
		padding-right: var(--hour-width);
		text-align: center;
		font-size: 15px;
		color: var(--text-muted);
		pointer-events: none;

		strong {
			font-size: 19px;
			font-weight: 700;
			color: var(--text);
		}
	}

	/* A single line, only among exams, whose ten hours have one of their lines in the middle. It goes above that. */
	.single {
		translate: 0 calc(var(--hour-height) / -2);
	}

	.exam {
		--hour-height: 40px;
	}

	.still {
		--hour-height: calc(var(--hours-height) / var(--hours));
		:global(*) {
			animation: none !important;
			transition: none !important;
		}
	}

	@media (min-width: 1100px) {
		.week:not(.still) {
			--hour-width: 38px;
			--hour-height: 74px;
			--block-radius: 12px;
			--block-border: 1.25px;

			&.exam {
				--hour-height: 56px;
			}

			.days {
				padding: 18px 0 14px;
				font-size: 15px;
			}

			&:not(.exam) .total {
				margin-left: 5px;
				font-size: 12.5px;
			}

			.hours span {
				right: 10px;
			}

			.free {
				font-size: 12.5px;
				letter-spacing: -0.015em;
			}
		}
	}
</style>
