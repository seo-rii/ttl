<script lang="ts">
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { courseStyle } from '../../core/palette.ts';
	import { DAY_KEYS, layoutBlocks, tableDays, tableEndHour, tableStartHour, toMinutes } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	/** The user's week at a glance, and where this course would go. */
	let { preview = null }: { preview?: Lecture | null } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let lectures = $derived(preview ? [...planner.selected, preview] : planner.selected);
	let timed = $derived(lectures.map((lecture) => ({ time: planner.timesOf(lecture, planner.exam) })));
	let days = $derived(tableDays(timed));
	let start = $derived(tableStartHour(timed) * 60);
	let length = $derived(tableEndHour(timed) * 60 - start);
	let layout = $derived(layoutBlocks(timed));
</script>

<div class="mini" style:--days={days.length} aria-hidden="true">
	{#each days as date}<span>{settings.messages[DAY_KEYS[date]]}</span>{/each}
	<div>
		{#each lectures as lecture, i (lecture)}
			{#each layout[i] ?? [] as { slot, column, columns }}
				{@const top = toMinutes(slot.sh, slot.sm) - start}
				<span
					class="course"
					class:preview={lecture === preview}
					style={courseStyle(planner.hueOf(lecture))}
					style:left="calc({(slot.date + column / columns) * 100 / days.length}% + 2px)"
					style:width="calc({100 / columns / days.length}% - 4px)"
					style:top="calc({top * 100 / length}% + 2px)"
					style:height="calc({(toMinutes(slot.eh, slot.em) - start - top) * 100 / length}% - 4px)"
				></span>
			{/each}
		{/each}
	</div>
</div>

<style>
	.mini {
		display: grid;
		grid-template-columns: repeat(var(--days), 1fr);
		gap: 5px 0;
		padding: 9px 8px 8px;
		border-radius: 20px;
		background: var(--fill);
		text-align: center;
		font-size: 12.5px;
		font-weight: 600;
		color: var(--text-muted);
	}

	div > div {
		position: relative;
		grid-column: 1 / -1;
		height: 148px;
	}

	.course {
		position: absolute;
		border-radius: 6px;
		background: var(--course-tint);
	}

	.preview {
		opacity: 0.8;
		outline: 1.5px dashed var(--course-line);
		outline-offset: -1.5px;
	}
</style>
