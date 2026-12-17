<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import { messages } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { DAY_KEYS, formatClock, parseSlotKey, slotKey } from '../../core/time.ts';

	let { mobile = false }: { mobile?: boolean } = $props();
	const planner = getPlanner();
	let l = $derived(messages());
	let dialog: HTMLDialogElement;
	let day = $state(0);
	let slot = $derived(parseSlotKey(planner.slot));
	let segment = $derived(planner.segments.find(([start]) => start === slot?.start));
	let dayAndStart = $derived(slot && segment ? `${l[DAY_KEYS[slot.date]]} ${formatClock(segment[0])}` : '');
	let label = $derived(dayAndStart && segment ? `${dayAndStart} – ${formatClock(segment[1])}` : l.ALL_TIMES);
	let trigger = $derived(mobile ? dayAndStart || l.TIME : slot ? label : l.TIME_FILTER);

	async function open() {
		day = slot?.date ?? 0;
		await tick();
		dialog.showModal();
		dialog.querySelector<HTMLInputElement>('input:checked')?.focus();
		const active = dialog.querySelector('button[aria-pressed="true"]');
		if (active) active.scrollIntoView({ block: 'nearest' });
		else dialog.querySelector('.times')?.scrollTo(0, 0);
	}

	function select(key: string | null) {
		if (key) planner.toggleSlot(key);
		else planner.slot = null;
		dialog.close();
	}
</script>

<button
	type="button"
	class="time-filter"
	class:mobile
	class:active={!!slot}
	aria-label="{l.TIME_FILTER}: {label}"
	aria-haspopup="dialog"
	onclick={open}
>
	<Icon icon="schedule" size={18} />
	{trigger}
</button>

<dialog
	bind:this={dialog}
	aria-label={l.PICK_TIME}
	onclick={(e) => { if (e.target === dialog) dialog.close(); }}
>
	<div class="picker">
		<header>
			<h2>{l.PICK_TIME}</h2>
			<button type="button" aria-label={l.CLOSE} onclick={() => dialog.close()}><Icon icon="close" size={22} /></button>
		</header>
		<div class="weekdays">
			{#each planner.days as date}
				<label>
					<input type="radio" name="weekday" value={date} bind:group={day} />
					{l[DAY_KEYS[date]]}
				</label>
			{/each}
		</div>
		<div class="times">
			{#each planner.segments as [start, end]}
				{@const key = slotKey(day, start)}
				<button
					type="button"
					aria-pressed={planner.slot === key}
					aria-label="{l[DAY_KEYS[day]]} {formatClock(start)} – {formatClock(end)}"
					onclick={() => select(key)}
				>
					{formatClock(start)} – {formatClock(end)}
				</button>
			{/each}
		</div>
		<button type="button" class="all" onclick={() => select(null)}>{l.ALL_TIMES}</button>
	</div>
</dialog>

<style>
	button, label {
		display: flex;
		align-items: center;
		justify-content: center;
		color: inherit;
		background: transparent;
		border: 0;
		border-radius: 10px;
		font-weight: 500;
		cursor: pointer;
		min-height: 40px;
	}

	.time-filter {
		color: var(--primary);
		gap: 5px;
		font-size: 0.84rem;
		border: 1px solid var(--primary-light6);
		border-radius: 18px;
		padding: 0 10px;
		min-height: 30px;
		white-space: nowrap;
	}

	.time-filter.mobile {
		min-height: 40px;
		padding-inline: 9px;
		border: 0;
		border-radius: 11px;
		background: var(--primary-light2);
	}

	dialog {
		box-sizing: border-box;
		padding: 0;
		border: none;
		border-radius: 20px;
		width: min(440px, 96vw);
		max-width: none;
		max-height: none;
		background: var(--surface);
		color: var(--on-surface);
		box-shadow: 0 12px 56px #0003;
	}

	dialog::backdrop {
		background: rgb(12 15 36 / 38%);
	}

	.picker {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		max-height: 88dvh;
		padding: 12px 16px 16px;
		gap: 12px;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	header button {
		width: 40px;
	}

	h2 {
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0;
	}

	.weekdays {
		display: flex;
		background: var(--primary-light2);
		border-radius: 12px;
		padding: 3px;
	}

	label {
		position: relative;
		flex: 1;
		font-size: 0.9rem;
	}

	input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	label:has(:focus-visible) {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}

	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 6px;
		padding: 4px;
		margin: -4px;
		overflow-y: auto;
		overscroll-behavior: contain;
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
	}

	.times button {
		border: 1px solid var(--primary-light4);
		min-height: 44px;
	}

	.all, button:hover {
		background: var(--primary-light3);
	}

	label:has(:checked), .time-filter.active, .times button[aria-pressed='true'] {
		background: var(--primary);
		color: var(--on-primary);
	}

	@media (max-width: 540px) {
		dialog {
			width: 100%;
			margin: auto 0 0;
			border-radius: 20px 20px 0 0;
		}

		.picker {
			padding-bottom: max(16px, env(safe-area-inset-bottom));
		}
	}

	@media (max-height: 440px) {
		.picker {
			gap: 6px;
			max-height: 96dvh;
			padding-block: 6px;
		}
	}
</style>
