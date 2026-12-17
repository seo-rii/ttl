<script lang="ts">
	import { Button, IconButton, Paper, SegmentButton } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { DAY_KEYS, formatClock, parseSlotKey, slotKey } from '../../core/time.ts';

	let { mobile = false }: { mobile?: boolean } = $props();
	const planner = getPlanner();
	const triggerId = $props.id();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let open = $state(false);
	let picker = $state<HTMLDivElement>();
	let day = $state(0);
	let days = $derived(planner.days.map((date) => ({ value: date, label: l[DAY_KEYS[date]] })));
	let slot = $derived(parseSlotKey(planner.slot));
	let segment = $derived(planner.segments.find(([start]) => start === slot?.start));
	let dayAndStart = $derived(slot && segment ? `${l[DAY_KEYS[slot.date]]} ${formatClock(segment[0])}` : '');
	let label = $derived(dayAndStart && segment ? `${dayAndStart} – ${formatClock(segment[1])}` : l.ALL_TIMES);
	let trigger = $derived(mobile ? dayAndStart || l.TIME : slot ? label : l.TIME_FILTER);

	// Paper mounts the picker after opening, outside the scrolling lecture list.
	$effect(() => {
		if (!open || !picker) return;
		const panel = picker;
		panel.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
		panel.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
		return () => {
			if (panel.contains(document.activeElement)) document.getElementById(triggerId)?.focus();
		};
	});

	function handleKey(event: KeyboardEvent) {
		if (!open || !picker) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			open = false;
		} else if (event.key === 'Tab') {
			const buttons = picker.querySelectorAll<HTMLButtonElement>('button:not([tabindex="-1"])');
			const first = buttons[0];
			const last = buttons[buttons.length - 1];
			if (document.activeElement === (event.shiftKey ? first : last)) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus();
			}
		}
	}

	function select(key: string | null) {
		if (key) planner.toggleSlot(key);
		else planner.slot = null;
		open = false;
	}
</script>

<svelte:window onkeydown={handleKey} />

{#snippet target()}
	<Button
		id={triggerId}
		class={mobile && !slot ? 'time-filter light-2' : 'time-filter'}
		data-mobile={mobile}
		small
		round={!mobile}
		outlined={!mobile && !slot}
		icon={mobile && slot ? undefined : 'schedule'}
		aria-haspopup="dialog"
		aria-expanded={open}
	>
		<span class="sr-only">{l.TIME_FILTER}: {label}</span>
		<span aria-hidden="true">{trigger}</span>
	</Button>
{/snippet}

<Paper
	{target}
	bind:show={open}
	{mobile}
	bc
	remap
	dense
	role="dialog"
	aria-label={l.PICK_TIME}
	aria-modal={mobile}
	class={mobile ? 'time-picker mobile' : 'time-picker'}
	onclick={() => (day = slot?.date ?? 0)}
>
	<div class="picker" class:mobile bind:this={picker}>
		<div class="controls">
			<header>
				<h2>{l.PICK_TIME}</h2>
				<IconButton icon="close" size={34} aria-label={l.CLOSE} onclick={() => (open = false)} />
			</header>
			<SegmentButton class="weekdays" full options={days} bind:value={day} showCheck={false} />
		</div>
		<div class="times">
			{#each planner.segments as [start, end]}
				{@const key = slotKey(day, start)}
				<Button small outlined={planner.slot !== key} aria-pressed={planner.slot === key} onclick={() => select(key)}>
					<span class="sr-only">{l[DAY_KEYS[day]]} </span>{formatClock(start)} – {formatClock(end)}
				</Button>
			{/each}
		</div>
		<footer>
			<Button class="all" transparent full onclick={() => select(null)}>{l.ALL_TIMES}</Button>
		</footer>
	</div>
</Paper>

<style>
	:global(button.time-filter) {
		min-height: 30px;
		white-space: nowrap;
		font-weight: 500;
	}

	:global(button.time-filter[data-mobile='true']) {
		min-height: 40px;
		padding-inline: 9px;
		font-size: 0.84rem;
	}

	@container (max-width: 340px) {
		:global(button.time-filter[data-mobile='true']) {
			padding-inline: 6px;
		}
	}

	:global(main.time-picker.mobile) {
		max-width: 440px;
		max-height: calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
		margin-inline: auto;
		bottom: max(12px, env(safe-area-inset-bottom));
	}

	/* Keep Paper's drag handle above the scrolling time buttons. */
	:global(main.time-picker.mobile > .line) {
		z-index: 2;
	}

	.picker {
		width: 440px;
		max-width: 100%;
		padding-inline: 12px;
		box-sizing: border-box;
		font-weight: 500;
	}

	/* Let Paper own scrolling so dragging the times doesn't dismiss a scrolled sheet. */
	.controls, footer {
		position: sticky;
		z-index: 1;
		background: var(--surface);
		padding-block: 8px;
	}

	.controls {
		top: 0;
	}

	.mobile .controls {
		top: 12px;
	}

	footer {
		bottom: 0;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 6px;
	}

	h2 {
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0;
	}

	.controls :global(button[role='radio']) {
		padding-inline: 2px;
	}

	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
		gap: 6px;
		padding-block: 4px;
		font-variant-numeric: tabular-nums;
	}

	.times :global(button) {
		min-height: 44px;
		padding-inline: 4px;
		font-size: 0.875rem;
		scroll-margin-block: 116px 56px;
	}

	@media (max-height: 440px) {
		.controls, footer {
			padding-block: 4px;
		}
	}
</style>
