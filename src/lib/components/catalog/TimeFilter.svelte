<script lang="ts">
	import { Checkbox } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import DayPicker from '../timetable/DayPicker.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { DAY_KEYS, formatClock, parseSlotKey, slotKey } from '../../core/time.ts';

	/** `fits` leaves out what overlaps with the timetable. */
	let { fits = $bindable(), mobile = false }: { fits: boolean; mobile?: boolean } = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let slot = $derived(parseSlotKey(planner.slot));
	/** Follows the chosen time until another day is picked. */
	let day = $derived(slot?.date ?? 0);
	let label = $derived(
		[slot && `${l[DAY_KEYS[slot.date]]} ${formatClock(slot.start)}`, fits && l.NO_OVERLAP].filter(Boolean).join(' · ')
			|| (mobile ? l.TIME : l.ALL_TIMES)
	);

	function choose(key: string | null, close: () => void) {
		if (key) planner.toggleSlot(key);
		else planner.slot = null;
		close();
	}
</script>

<Dropdown
	name={l.TIME_FILTER}
	{label}
	active={!!slot || fits}
	end
	sheet={mobile}
>
	{#snippet children(close)}
		<div class="picker">
			<h2>{l.PICK_TIME}</h2>
			<div class="fits"><Checkbox id="fits" label={l.ONLY_FITTING} bind:checked={fits} /></div>
			<DayPicker days={planner.days} bind:value={day} />
			<div class="times">
				<button type="button" class="all" aria-pressed={!slot} onclick={() => choose(null, close)}>{l.ALL_TIMES}</button>
				{#each planner.segments as [start, end]}
					{@const key = slotKey(day, start)}
					<button type="button" aria-pressed={planner.slot === key} onclick={() => choose(key, close)}>
						<span class="sr-only">{l[DAY_KEYS[day]]} </span>{formatClock(start)}–{formatClock(end)}
					</button>
				{/each}
			</div>
		</div>
	{/snippet}
</Dropdown>

<style>
	.picker {
		box-sizing: border-box;
		width: 330px;
		min-width: 100%;
		max-width: 100%;
		padding: 12px;
	}

	h2 {
		margin: 0 0 10px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	.fits {
		margin: 0 0 10px -4px;
		font-size: 15px;
		font-weight: 500;
	}

	.times {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 2px;
		padding-top: 10px;
	}

	button {
		min-height: 42px;
		padding: 0;
		border: 0;
		border-radius: 14px;
		background: transparent;
		color: inherit;
		font-size: 14px;
		font-weight: 500;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		&[aria-pressed='true'] {
			background: var(--primary-soft);
			color: var(--primary);
			font-weight: 600;
		}
	}

	.all {
		grid-column: 1 / -1;
	}
</style>
