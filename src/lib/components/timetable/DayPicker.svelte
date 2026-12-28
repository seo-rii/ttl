<script lang="ts">
	import { SegmentButton } from 'nunui';
	import { DAY_KEYS } from '../../core/time.ts';
	import { getSettings } from '../../settings.svelte.ts';

	/** `days` are weekday indexes, 0 for Monday. */
	let { days, value = $bindable(0) }: { days: readonly number[]; value?: number } = $props();

	const settings = getSettings();
	let options = $derived(days.map((day) => ({ value: day, label: settings.messages[DAY_KEYS[day]] })));
</script>

<div>
	<SegmentButton {options} bind:value full showCheck={false} />
</div>

<style>
	div {
		:global(.segment) {
			min-height: 42px;
			padding: 0 2px;
			border: 0;
			font-size: 15px;
			font-weight: 600;
			letter-spacing: -0.015em;
		}

		/* Outrank nunui's corners for the first, middle and last segment. */
		:global([role='radiogroup'] .segment.segment.segment) {
			border-radius: 14px;
			box-shadow: none;
		}

		:global(.segment.selected.selected) {
			background: var(--primary);
			color: var(--on-primary);
		}
	}
</style>
