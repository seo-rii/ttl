<script lang="ts">
	import { Icon } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import { getSettings } from '../../settings.svelte.ts';

	let { page = $bindable(1), count, sheet = false }: { page?: number; count: number; sheet?: boolean } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let columns = $derived(Math.min(count, sheet ? 5 : 10));

	function walk(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
		if (!by) return;
		event.preventDefault();
		const cells = [...event.currentTarget.children] as HTMLElement[];
		cells[cells.indexOf(event.target as HTMLElement) + by]?.focus();
	}

	/** The menu is moved into place after it is created, so wait for that before scrolling. */
	function reveal(grid: HTMLElement) {
		requestAnimationFrame(() => {
			const cell = grid.children[page - 1] as HTMLElement | undefined;
			if (cell) grid.scrollTop = cell.offsetTop - grid.clientHeight / 2;
		});
	}
</script>

<div class="pager">
	<button type="button" class="press" aria-label={l.PREV_PAGE} disabled={page <= 1} onclick={() => page--}>
		<Icon icon="chevron_left" size={22} />
	</button>
	{#if count > 1}
		<Dropdown name={l.PAGES} look="quiet" label="{page} / {count}" end {sheet}>
			{#snippet children(close)}
				<!-- The keys only move between its buttons. -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<div class="pages" class:sheet role="group" aria-label={l.PAGES} style:--columns={columns} onkeydown={walk} {@attach reveal}>
					{#each { length: count }, i}
						<button type="button" tabindex={page === i + 1 ? 0 : -1} aria-pressed={page === i + 1} onclick={() => { page = i + 1; close(); }}>{i + 1}</button>
					{/each}
				</div>
			{/snippet}
		</Dropdown>
	{:else}
		1 / 1
	{/if}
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

	.pages {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--columns), 34px);
		gap: 2px;
		max-height: min(56dvh, 420px);
		padding: 6px;
		overflow-y: auto;
		scrollbar-width: none;
		font-size: 14px;
		font-variant-numeric: tabular-nums;

		button {
			height: 34px;
			padding: 0;
			border: 0;
			border-radius: 12px;
			background: transparent;
			color: var(--text-soft);
			font-weight: 500;
			cursor: pointer;
			transition: background-color var(--fade);

			&:hover {
				background: var(--fill-strong);
			}

			&:focus-visible {
				outline-offset: -2px;
			}

			&[aria-pressed='true'] {
				--ripple: currentColor;
				background: var(--primary);
				color: var(--on-primary);
				font-weight: 650;
			}
		}

		&.sheet {
			grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
			gap: 4px;
			padding: 0;
			font-size: 16px;

			button {
				height: 46px;
				border-radius: 14px;
			}
		}
	}

	.press {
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
		.press {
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
