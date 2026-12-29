<script lang="ts">
	import { Checkbox } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import TimeGrid from './TimeGrid.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { DAY_KEYS, WHOLE_DAY, formatClock } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		/** Leave out what overlaps with the timetable. */
		fits: boolean;
		/** Leave out what has no class time. */
		timed: boolean;
		/** What there is to choose from by time. */
		courses: Lecture[];
		mobile?: boolean;
	}

	let { fits = $bindable(), timed = $bindable(), courses, mobile = false }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let slot = $derived(planner.slot);
	let time = $derived.by(() => {
		if (!slot) return '';
		const day = slot.date === null ? '' : l[DAY_KEYS[slot.date]];
		return slot.end === WHOLE_DAY[1] ? fill(l.WHOLE_DAY, { day }) : `${day} ${formatClock(slot.start)}`.trim();
	});
	// A chosen time already leaves out the courses without one.
	let label = $derived([time || (timed && l.TIME_KNOWN), fits && l.NO_OVERLAP].filter(Boolean).join(' · ') || (mobile ? l.TIME : l.ALL_TIMES));
</script>

<Dropdown
	name={l.TIME_FILTER}
	{label}
	active={!!slot || fits || timed}
	end
	sheet={mobile}
>
	{#snippet children(close)}
		<div class="picker">
			<header>
				<h2>{l.PICK_TIME}</h2>
				{#if slot}
					<button type="button" class="press" onclick={() => { planner.toggleSlot(null); close(); }}>{l.CLEAR_TIME}</button>
				{/if}
			</header>
			<p>{l.TIME_COUNTS}</p>
			<TimeGrid {courses} onpick={(range) => { planner.toggleSlot(range); close(); }} />
			<div class="options">
				<Checkbox id="timed" label={l.ONLY_TIMED} bind:checked={timed} />
				<Checkbox id="fits" label={l.ONLY_FITTING} bind:checked={fits} />
			</div>
		</div>
	{/snippet}
</Dropdown>

<style>
	.picker {
		box-sizing: border-box;
		width: 352px;
		min-width: 100%;
		max-width: 100%;
		padding: 12px;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	button {
		position: relative;
		height: 30px;
		margin: -5px 0;
		padding: 0 12px;
		border-radius: 15px;
		background: var(--primary-soft);
		color: var(--primary);
		font-size: 13.5px;
		font-weight: 600;
		letter-spacing: -0.02em;
		white-space: nowrap;

		/* Room for a finger around a button this low. */
		&::after {
			content: '';
			position: absolute;
			inset: -8px -6px;
		}
	}

	h2 {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	p {
		margin: 3px 0 10px;
		font-size: 13px;
		line-height: 1.4;
		letter-spacing: -0.02em;
		color: var(--text-muted);
	}

	.options {
		display: grid;
		justify-items: start;
		margin: 8px 0 -4px -4px;
		font-size: 15px;
		font-weight: 500;
	}
</style>
