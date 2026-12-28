<script lang="ts">
	interface Props {
		value: number;
		/** Digits kept in the markup, so that growing from 9 to 10 is a transition too. */
		places?: number;
	}

	let { value, places = 2 }: Props = $props();

	let digits = $derived(
		Array.from({ length: Math.max(places, String(value).length) }, (_, i, unit = 10 ** i) => ({
			digit: Math.floor(value / unit) % 10,
			shown: i === 0 || value >= unit
		})).reverse()
	);
</script>

<!-- Every digit is in the DOM, so callers say the number in a visually hidden text of their own. -->
<span class="number" aria-hidden="true">
	{#each digits as { digit, shown }, i (digits.length - i)}
		<span class="place" class:shown>
			<span class="reel" style:transform="translateY({-digit}em)">
				{#each { length: 10 }, n}<span>{n}</span>{/each}
			</span>
		</span>
	{/each}
</span>

<style>
	.number {
		display: inline-flex;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.place {
		display: inline-block;
		width: 0;
		height: 1em;
		overflow: hidden;
		transition: width var(--move);

		&.shown {
			width: 0.61em;
		}
	}

	.reel {
		display: block;
		transition: transform var(--move-slow);

		> span {
			display: block;
			height: 1em;
		}
	}
</style>
