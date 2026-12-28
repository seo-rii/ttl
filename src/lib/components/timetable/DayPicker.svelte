<script lang="ts">
	import { SegmentButton } from 'nunui';
	import { DAY_KEYS } from '../../core/time.ts';
	import { getSettings } from '../../settings.svelte.ts';

	interface Props {
		/** Weekday indexes, 0 for Monday. */
		days: readonly number[];
		value?: number;
		/** What to write under the name of each day. */
		notes?: string[];
	}

	let { days, value = $bindable(0), notes = [] }: Props = $props();

	const settings = getSettings();
	let options = $derived(days.map((day) => ({ value: day, label: [settings.messages[DAY_KEYS[day]], notes[day]].filter(Boolean).join('\n') })));
</script>

<div class:tall={notes.length}>
	<SegmentButton aria-label={settings.messages.WEEKDAY} {options} bind:value full showCheck={false} />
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

		/* The first line is the day, the second the note. */
		&.tall :global(.segment) {
			min-height: 50px;
			white-space: pre-line;
			font-size: 12.5px;
			font-weight: 450;
			line-height: 1.4;
			color: var(--text-muted);
			font-variant-numeric: tabular-nums;

			:global(.label)::first-line {
				font-size: 14.5px;
				font-weight: 600;
				color: var(--text);
			}
		}

		&.tall :global(.segment.selected .label)::first-line {
			color: var(--on-primary);
		}

		:global(.segment.selected.selected) {
			background: var(--primary);
			color: var(--on-primary);
		}
	}
</style>
