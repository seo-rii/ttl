<script lang="ts">
	import { Button, Icon, Input, Ripple, Select, type SelectOption } from 'nunui';
	import DayPicker from './DayPicker.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { WEEKDAYS, toMinutes } from '../../core/time.ts';

	let { onadd }: { onadd?: () => void } = $props();

	const planner = getPlanner();

	const initial = { title: '', where: '', sh: 9, sm: 0, eh: 12, em: 0, date: 0 };
	const hours = timeOptions(6, 23);
	const endHours = [...hours, { value: 24, label: '24' }];
	const minutes = timeOptions(0, 59);
	let entry = $state({ ...initial });

	const settings = getSettings();
	let l = $derived(settings.messages);
	let valid = $derived(toMinutes(entry.sh, entry.sm) < toMinutes(entry.eh, entry.em));

	function timeOptions(first: number, last: number) {
		return Array.from({ length: last - first + 1 }, (_, i) => ({
			value: first + i,
			label: String(first + i).padStart(2, '0')
		}));
	}

	function add() {
		if (!valid) return;
		const { title, where, sh, sm, eh, em, date } = entry;
		planner.addCustom({ title, where, time: [{ sh, sm, eh, em, date }] });
		entry = { ...initial };
		onadd?.();
	}
</script>

{#snippet timePart(key: 'sh' | 'sm' | 'eh' | 'em', label: string, options: SelectOption[])}
	{@const disabled = key === 'em' && entry.eh === 24}
	<Select
		block
		remap
		{options}
		{disabled}
		placeholder={label}
		bind:value={entry[key]}
		onselect={({ value }) => {
			if (key === 'eh' && value === 24) entry.em = 0;
		}}
	>
		{#snippet triggerSnippet(option, _, open)}
			<span class="digits">
				<span class="sr-only">{label}</span>
				{option?.label}
				{#if !disabled}
					<Icon icon="arrow_drop_down" size={18} />
					<Ripple primary active={open} />
				{/if}
			</span>
		{/snippet}
	</Select>
{/snippet}

{#snippet clock(end: boolean)}
	<fieldset>
		<legend>{end ? l.END_TIME : l.START_TIME}</legend>
		<div class="clock">
			{@render timePart(end ? 'eh' : 'sh', end ? l.END_HOUR : l.START_HOUR, end ? endHours : hours)}
			<span aria-hidden="true">:</span>
			{@render timePart(end ? 'em' : 'sm', end ? l.END_MINUTE : l.START_MINUTE, minutes)}
		</div>
	</fieldset>
{/snippet}

<div class="entry">
	<h2>{l.CUSTOM_HEADING}</h2>
	<Input placeholder={l.CUSTOM_TITLE} bind:value={entry.title} block />
	<Input placeholder={l.CUSTOM_PLACE} bind:value={entry.where} block />
	<DayPicker days={WEEKDAYS} bind:value={entry.date} />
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
		width: min(340px, 100vw - 48px);
		max-width: 100%;
		box-sizing: border-box;
		margin-inline: auto;
		padding: 12px;
	}

	h2 {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	.entry > :global(button) {
		min-height: 46px;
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
		color: var(--text-muted);
	}

	.clock {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		background: var(--fill);
		border-radius: 14px;
	}

	.clock :global(.custom-trigger) {
		--select-min-width: 0;
	}

	:global(.trigger:focus-visible) .digits {
		outline: 2px solid var(--primary);
	}

	.digits {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		border-radius: 14px;
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		font-size: 1rem;
		cursor: pointer;
	}

	p {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--hot-on-glass);
	}
</style>
