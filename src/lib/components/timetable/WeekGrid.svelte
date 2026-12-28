<script lang="ts">
	import { fade } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import LectureBlock from './LectureBlock.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { duration } from '../../string/schedule.ts';
	import { courseKey, courseStyle, glowLean } from '../../core/palette.ts';
	import {
		DAY_KEYS, classMinutes, formatClock, formatRange, freeTimes, layoutBlocks, slotKey, tableDays, tableEndHour, tableStartHour
	} from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		lectures: Lecture[];
		hueOf: (lecture: Lecture) => number;
		/** Shown among the others with a dashed outline. */
		preview?: Lecture | null;
		/** The course whose glow is at full strength. */
		focused?: Lecture | null;
		/** Pressing a free time filters the course list by it. */
		slots?: boolean;
		/** For the saved image: nothing reacts and nothing moves. */
		still?: boolean;
		/** What pressing a block does. `label` names it, `opens` when it shows a dialog. */
		onselect?: (lecture: Lecture, block: HTMLElement) => void;
		label?: string;
		opens?: boolean;
	}

	let {
		lectures, hueOf, preview = null, focused = null, slots = false, still = false, onselect, label = '{title}', opens = false
	}: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let visible = $derived(preview ? [...lectures, preview] : lectures);
	let layout = $derived(layoutBlocks(visible));
	let days = $derived(tableDays(visible));
	let start = $derived(tableStartHour(visible));
	let end = $derived(tableEndHour(visible));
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
				{#each layout[i] ?? [] as placement}
					<div
						class="course"
						class:focused={focused === lecture}
						style="{courseStyle(hueOf(lecture))};{areaOf(placement)}"
						style:transform={sand ? glowLean(courseKey(lecture), placement.slot.date) : undefined}
						out:fade={leave}
					></div>
				{/each}
			{/each}
		</div>
	</div>
{/snippet}

<div class="week" class:still style:--days={days.length} style:--hours={end - start}>
	<div class="days">
		<span></span>
		{#each days as date}
			{@const minutes = classMinutes(lectures, date)}
			<span>
				{l[DAY_KEYS[date]]}<span class="total">{minutes ? fill(l.HOURS, { n: +(minutes / 60).toFixed(1) }) : l.NO_CLASS}</span>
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
			{#each freeTimes(lectures, date) as [from, to]}
				<span class="free" style={area(date, from, to)}>{fill(l.FREE_TIME, { time: duration(l, to - from) })}</span>
			{/each}
		{/each}
		{#if slots}
			{#each days as date}
				{#each planner.segments as [from, to]}
					{@const key = slotKey(date, from)}
					{#if from >= start * 60 && to <= end * 60}
						<!-- A mouse shortcut for the time filter of the course list, which works with a keyboard. -->
						<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
						<div
							class="slot"
							class:active={planner.slot === key}
							title="{l[DAY_KEYS[date]]} {formatClock(from)}–{formatClock(to)}"
							aria-hidden="true"
							onclick={() => planner.toggleSlot(key)}
							style={area(date, from, to)}
						></div>
					{/if}
				{/each}
			{/each}
		{/if}
		{#each visible as lecture, i (lecture)}
			{#each layout[i] ?? [] as placement}
				{@const { slot } = placement}
				<LectureBlock
					{lecture}
					{slot}
					hue={hueOf(lecture)}
					area={areaOf(placement)}
					preview={lecture === preview}
					tabindex={still ? -1 : undefined}
					aria-label={fill(label, { title: `${lecture.title}, ${l[DAY_KEYS[slot.date]]} ${formatRange(slot)}` })}
					aria-haspopup={opens ? 'dialog' : undefined}
					onclick={({ currentTarget }) => onselect?.(lecture, currentTarget)}
					onpointerenter={({ pointerType }) => pointerType === 'mouse' && point(lecture)}
					onpointerleave={() => point(null)}
					onfocus={() => point(lecture)}
					onblur={() => point(null)}
				/>
			{/each}
		{/each}
		{#if !visible.length}
			<div class="empty enter">
				<strong>{l.EMPTY_TABLE}</strong>
				<span>{l.EMPTY_TABLE_HINT}</span>
			</div>
		{/if}
	</div>
</div>

<style>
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

	.slot {
		position: absolute;
		border-radius: 10px;
		cursor: pointer;
		transition: background-color var(--fade), box-shadow var(--fade);

		&.active {
			background: color-mix(in srgb, var(--primary) 13%, transparent);
			box-shadow: inset 0 0 0 1.25px var(--primary);
		}

		@media (hover: hover) {
			&:hover:not(.active) {
				background: var(--fill);
			}
		}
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

			.days {
				padding: 18px 0 14px;
				font-size: 15px;
			}

			.total {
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
