<script lang="ts">
	import { untrack } from 'svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { courseStyle } from '../../core/palette.ts';
	import { DAY_KEYS, WHOLE_DAY, formatClock, inRange, sameRange } from '../../core/time.ts';
	import type { Lecture, Segment, TimeRange } from '../../core/types.ts';

	/** A small week to pick a time in: a cell, a day or a time of every day. The cells count the `courses`. */
	let { courses, onpick }: { courses: Lecture[]; onpick: (range: TimeRange | null) => void } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let grid: HTMLDivElement;
	/** The one button that Tab reaches. The arrow keys move on from there. */
	let current = $state.raw(untrack(() => planner.slot));

	/** The first row and column, without a period or a day, stand for all of them. */
	function rangeOf(date: number | null, period: Segment | null): TimeRange | null {
		if (date === null && !period) return null;
		const [start, end] = period ?? WHOLE_DAY;
		return { date, start, end };
	}

	function nameOf(date: number | null, period: Segment | null) {
		const day = date === null ? '' : l[DAY_KEYS[date]];
		if (!period) return day ? fill(l.WHOLE_DAY, { day }) : l.ALL_TIMES;
		return `${day} ${formatClock(period[0])}–${formatClock(period[1])}`.trim();
	}

	/** The chosen day or time covers this cell. */
	function covered(range: TimeRange | null) {
		const { slot } = planner;
		return !!slot && !!range && (slot.date === null || slot.date === range.date) && slot.start <= range.start && slot.end >= range.end;
	}

	function move(event: KeyboardEvent) {
		const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
		if (!step) return;
		event.preventDefault();
		const columns = planner.days.length + 1;
		const at = [...grid.children].indexOf(event.target as Element);
		const column = (at % columns) + step[1];
		if (column < 0 || column >= columns) return;
		(grid.children[at + step[0] * columns + step[1]] as HTMLElement | undefined)?.focus();
	}
</script>

<!-- The keys only move between its buttons. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="grid" role="group" aria-label={l.PICK_TIME} style:--days={planner.days.length} bind:this={grid} onkeydown={move}>
	{#each [null, ...planner.periods] as period}
		{#each [null, ...planner.days] as date}
			{@const range = rangeOf(date, period)}
			{@const cell = date !== null && !!period}
			{@const count = courses.filter((lecture) => inRange(lecture, range)).length}
			{@const own = cell ? planner.selected.filter((lecture) => inRange(lecture, range)) : []}
			{@const pressed = sameRange(range, planner.slot)}
			{@const empty = !count && !pressed && !!range}
			<button
				type="button"
				class:cell
				class:course={own.length}
				class:covered={covered(range)}
				class:empty
				style={own.length ? courseStyle(planner.hueOf(own[0])) : undefined}
				tabindex={sameRange(range, current) ? 0 : -1}
				aria-pressed={pressed}
				aria-disabled={empty}
				aria-label={[nameOf(date, period), fill(l.COURSE_COUNT, { n: count }), ...own.map(({ title }) => title)].join(', ')}
				title={own.map(({ title }) => title).join(', ') || undefined}
				onfocus={() => (current = range)}
				onclick={() => !empty && onpick(range)}
			>
				{#if own.length}<span class="noise" aria-hidden="true"></span>{/if}
				{#if cell}{count || ''}{:else if period}{formatClock(period[0])}{:else}{date === null ? l.ALL : l[DAY_KEYS[date]]}{/if}
			</button>
		{/each}
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template: 34px / auto repeat(var(--days), minmax(0, 1fr));
		grid-auto-rows: 42px;
		gap: 4px;

		@media (min-width: 1100px) {
			grid-template-rows: 30px;
			grid-auto-rows: 35px;
		}
	}

	button {
		position: relative;
		isolation: isolate;
		min-width: 0;
		padding: 0 6px;
		border: 1px solid transparent;
		border-radius: 11px;
		background: transparent;
		color: var(--text-soft);
		font-size: 14px;
		font-weight: 500;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		transition: background-color var(--fade), filter var(--fade);

		&.cell {
			padding: 0;
			background: var(--fill);
		}

		@media (hover: hover) {
			&:hover:not(.empty) {
				background: var(--fill-strong);
			}
		}

		&.covered,
		&[aria-pressed='true'] {
			background: var(--primary-soft);
			color: var(--primary);
		}

		&.empty {
			cursor: default;
			color: var(--text-muted);

			&.cell:not(.course) {
				background: color-mix(in srgb, var(--fill) 45%, transparent);
			}

			&.course {
				opacity: 0.5;
			}
		}

		/* After the other backgrounds, which it replaces. */
		&.course {
			background: var(--course-chip) padding-box, var(--course-chip-rim) border-box;
			color: var(--course-text);

			&:hover:not(.empty) {
				filter: brightness(1.04) saturate(1.12);
			}
		}

		&[aria-pressed='true'] {
			font-weight: 600;

			&.cell {
				box-shadow: 0 0 0 1.5px var(--primary);
			}
		}
	}

	.noise {
		position: absolute;
		inset: -1px;
		z-index: -1;
		border-radius: inherit;
		pointer-events: none;
		background: var(--course-noise);
		opacity: var(--chip-noise-opacity);
		mask: var(--texture-sand) 0 0 / 320px, linear-gradient(105deg, #0006 0%, #000 78%);
		mask-composite: intersect;
	}
</style>
