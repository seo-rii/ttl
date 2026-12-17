<script lang="ts">
	import { Button, Input, SegmentButton } from 'nunui';
	import { messages } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { DAY_KEYS, WEEKDAYS, toMinutes } from '../../core/time.ts';

	const planner = getPlanner();

	const initial = { title: '', where: '', sh: 9, sm: 0, eh: 12, em: 0, date: 0 };
	const hours = Array.from({ length: 18 }, (_, i) => i + 6);
	const minutes = Array.from({ length: 60 }, (_, i) => i);
	let entry = $state({ ...initial });

	let l = $derived(messages());
	let days = $derived(WEEKDAYS.map((date) => ({ value: date, label: l[DAY_KEYS[date]] })));
	let valid = $derived(toMinutes(entry.sh, entry.sm) < toMinutes(entry.eh, entry.em));

	function setHour(key: 'sh' | 'eh', hour: number) {
		entry[key] = hour;
		if (hour === 24) entry.em = 0;
	}

	function add() {
		if (!valid) return;
		const { title, where, sh, sm, eh, em, date } = entry;
		planner.addCustom({ title, where, time: [{ sh, sm, eh, em, date }] });
		entry = { ...initial };
	}
</script>

{#snippet clock(end: boolean)}
	{@const hour = end ? 'eh' : 'sh'}
	{@const minute = end ? 'em' : 'sm'}
	<fieldset>
		<legend>{end ? l.END_TIME : l.START_TIME}</legend>
		<div class="clock">
			<select
				aria-label={end ? l.END_HOUR : l.START_HOUR}
				bind:value={() => entry[hour], (value: number) => setHour(hour, value)}
			>
				{#each hours as h}
					<option value={h}>{String(h).padStart(2, '0')}</option>
				{/each}
				{#if end}<option value={24}>24</option>{/if}
			</select>
			<span aria-hidden="true">:</span>
			<select aria-label={end ? l.END_MINUTE : l.START_MINUTE} bind:value={entry[minute]} disabled={entry[hour] === 24}>
				{#each minutes as m}
					<option value={m}>{String(m).padStart(2, '0')}</option>
				{/each}
			</select>
		</div>
	</fieldset>
{/snippet}

<div class="entry">
	<h2>{l.CUSTOM_HEADING}</h2>
	<Input placeholder={l.CUSTOM_TITLE} bind:value={entry.title} block />
	<Input placeholder={l.CUSTOM_PLACE} bind:value={entry.where} block />
	<SegmentButton options={days} bind:value={entry.date} variant="m3" showCheck={false} full />
	<div class="range">
		{@render clock(false)}
		{@render clock(true)}
	</div>
	{#if !valid}<p role="alert">{l.INVALID_TIME_RANGE}</p>{/if}
	<Button full disabled={!valid} onclick={add}>{l.ADD}</Button>
</div>

<style>
	.entry {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		width: min(340px, 100vw - 72px);
		max-width: 100%;
		margin-inline: auto;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 500;
	}

	.entry :global(button[role='radio']) {
		padding-inline: 2px;
	}

	.range {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	legend {
		padding: 0 0 4px;
		font-size: 0.875rem;
		font-weight: 500;
	}

	.clock {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		background: var(--primary-light2);
		border-radius: 10px;
	}

	select {
		min-width: 0;
		min-height: 44px;
		border: 0;
		border-radius: 10px;
		background: transparent;
		color: var(--on-surface);
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		font-size: 1rem;
		text-align: center;
		cursor: pointer;
	}

	p {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--primary);
	}
</style>
