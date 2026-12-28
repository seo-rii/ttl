<script lang="ts">
	import { Icon } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import { getSettings } from '../../settings.svelte.ts';

	let { page = $bindable(1), count, sheet = false }: { page?: number; count: number; sheet?: boolean } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let options = $derived(Array.from({ length: count }, (_, i) => ({ value: i + 1, label: `${i + 1} / ${count}` })));
</script>

<div class="pager">
	<button type="button" class="press" aria-label={l.PREV_PAGE} disabled={page <= 1} onclick={() => page--}>
		<Icon icon="chevron_left" size={22} />
	</button>
	<Dropdown name={l.PAGES} look="quiet" {options} bind:value={() => page, (value) => (page = Number(value))} end minWidth="112px" {sheet} />
	<button type="button" class="press" aria-label={l.NEXT_PAGE} disabled={page >= count} onclick={() => page++}>
		<Icon icon="chevron_right" size={22} />
	</button>
</div>

<style>
	.pager {
		display: flex;
		align-items: center;
		font-size: 14px;
		font-weight: 550;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;

		/* The page number opens a list of pages, but it is a number first. */
		:global(.quiet) {
			padding: 0 6px;
		}

		:global(.quiet .arrow) {
			display: none;
		}
	}

	button {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 14px;
		color: var(--text);

		&:hover:not(:disabled) {
			background: var(--fill);
		}

		&:disabled {
			opacity: 0.4;
			cursor: default;
		}
	}

	@media (min-width: 1100px) {
		button {
			width: 34px;
			height: 34px;
			border-radius: 12px;
		}

		.pager :global(.quiet) {
			height: 34px;
			padding: 0 3px;
		}
	}
</style>
