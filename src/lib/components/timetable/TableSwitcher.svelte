<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from 'nunui';
	import Dropdown from '../Dropdown.svelte';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { diffFigures, diffSentence } from '../../string/diff.ts';
	import { fill } from '../../string/fill.ts';
	import { diffCourses } from '../../core/lectures.ts';
	import { MAX_NAME, type TableInfo } from '../../core/tables.ts';

	interface Props {
		/** Open as a bottom sheet. */
		mobile?: boolean;
		/** Puts a timetable beside the current one. For the current one itself, that is the shared one it was made from. */
		oncompare?: (table: TableInfo) => void;
	}

	let { mobile = false, oncompare }: Props = $props();

	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let current = $derived(planner.tables.find(({ id }) => id === planner.table));
	/** Only worked out while the menu is open. */
	let rows = $derived(planner.tables.map((table) => {
		const lectures = planner.lecturesOf(table.id);
		return {
			table,
			name: planner.nameOf(table),
			summary: fill(l.TABLE_SUMMARY, {
				credits: lectures.reduce((sum, { credit }) => sum + (credit || 0), 0),
				courses: lectures.filter(({ custom }) => !custom).length
			}),
			/** What choosing it would change. The current one has none. */
			diff: table.id === planner.table ? null : diffCourses(planner.selected, lectures)
		};
	}));

	let naming = $state(false);
	let field = $state<HTMLInputElement>();
	let renamer = $state<HTMLButtonElement>();

	async function rename() {
		naming = true;
		await tick();
		field?.focus({ preventScroll: true });
		field?.select();
	}

	/** Leaves the field, going back to the button that opened it if a key did this. */
	async function stopNaming(byKey: boolean) {
		naming = false;
		if (!byKey) return;
		await tick();
		renamer?.focus({ preventScroll: true });
	}

	function handleKey(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.isComposing) return;
		// The menu itself stays open.
		event.preventDefault();
		stopNaming(true);
	}
</script>

<Dropdown name={l.CHOOSE_TABLE} look="quiet" label={current && planner.nameOf(current)} sheet={mobile}>
	{#snippet children(close)}
		<div class="tables" class:sheet={mobile}>
			<ul aria-label={l.MY_TABLES}>
				{#each rows as { table, name, summary, diff } (table.id)}
					<li class:current={!diff}>
						{#if naming && !diff}
							<!-- A form, because only the browser knows which Enter ends the name and not just a syllable. -->
							<form class="row" onsubmit={(event) => { event.preventDefault(); stopNaming(true); }}>
								<input
									bind:this={field}
									aria-label={l.TABLE_NAME}
									value={name}
									placeholder={planner.nameOf({ id: table.id })}
									maxlength={MAX_NAME}
									autocomplete="off"
									enterkeyhint="done"
									onchange={({ currentTarget }) => naming && planner.renameTable(currentTarget.value)}
									onkeydown={handleKey}
									onblur={() => naming && stopNaming(false)}
								/>
								<span class="summary">{summary}</span>
							</form>
						{:else}
							<button type="button" class="row" aria-current={!diff || undefined} onclick={() => { close(); planner.openTable(table.id); }}>
								<span class="name">{name}</span>
								<span class="summary">{summary}</span>
							</button>
						{/if}
						{#if diff}
							<button
								type="button"
								class="press compare"
								aria-label="{l.COMPARE} {diffFigures(l, diff)}, {name}. {diffSentence(l, diff)}"
								onclick={() => { close(); oncompare?.(table); }}
							>
								{l.COMPARE} <b>{diffFigures(l, diff)}</b>
							</button>
						{:else}
							<Icon icon="check" size={20} />
							<div class="actions">
								<button type="button" bind:this={renamer} onclick={rename}>{l.RENAME}</button>
								<button type="button" onclick={() => { close(); planner.copyTable(); }}>{l.COPY_TABLE}</button>
								<button type="button" onclick={() => { close(); planner.deleteTable(); }}>{l.DELETE}</button>
								{#if table.from}
									<button type="button" onclick={() => { close(); oncompare?.(table); }}>{l.COMPARE_RECEIVED}</button>
								{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
			<button type="button" class="new" onclick={() => { close(); planner.addTable(); }}><Icon icon="add" size={20} />{l.NEW_TABLE}</button>
		</div>
	{/snippet}
</Dropdown>

<style>
	.tables {
		box-sizing: border-box;
		width: 316px;
		padding: 4px;
		font-weight: 400;
		white-space: nowrap;

		&:lang(en) {
			width: 372px;
		}
	}

	ul {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		max-height: min(60dvh, 420px);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		border-radius: 16px;
		transition: background-color var(--fade);

		&:not(.current):hover {
			background: var(--fill);
		}

		> :global(.notranslate) {
			margin-right: 14px;
		}
	}

	.current {
		background: var(--primary-soft);
		color: var(--primary);
	}

	button {
		border: 0;
		background: transparent;
		color: inherit;
		text-align: start;
		cursor: pointer;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1px;
		min-width: 0;
		padding: 9px 8px 10px 14px;
		border-radius: inherit;
		line-height: 1.3;
	}

	.name,
	input {
		overflow: hidden;
		font-size: 15px;
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: -0.02em;
		text-overflow: ellipsis;
	}

	/* Exactly where the name is. */
	input {
		box-sizing: content-box;
		width: 100%;
		height: 1.3em;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 1px;
		outline: 0;
		background: none;
		box-shadow: 0 2px 0 currentColor;
		color: inherit;

		&::placeholder {
			color: inherit;
			opacity: 0.75;
		}
	}

	.summary {
		overflow: hidden;
		font-size: 13px;
		text-overflow: ellipsis;
		color: var(--text-muted);
	}

	.compare {
		height: 32px;
		margin-right: 8px;
		padding: 0 11px;
		border-radius: 16px;
		background: var(--fill);
		font-size: 13px;
		color: var(--text-muted);

		&:hover {
			background: var(--fill-strong);
		}

		b {
			font-weight: 600;
			font-variant-numeric: tabular-nums;
			color: var(--text);
		}
	}

	.actions {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		padding: 0 5px 5px;

		button {
			height: 32px;
			padding: 0 9px;
			border-radius: 11px;
			font-size: 13.5px;
			font-weight: 500;
			transition: background-color var(--fade);

			&:hover {
				background: var(--fill-strong);
			}
		}
	}

	/* Not a timetable, unlike the rows above. */
	.new {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 42px;
		margin-top: 2px;
		padding: 0 14px 0 11px;
		border-radius: 16px;
		font-size: 15px;
		font-weight: 550;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		:global(.notranslate) {
			color: var(--text-muted);
		}
	}

	.sheet {
		&,
		&:lang(en) {
			width: 100%;
		}

		max-width: 560px;
		margin-inline: auto;
		padding: 0;

		ul {
			max-height: none;
		}

		.row {
			padding-block: 11px;
		}

		.name,
		input {
			font-size: 16.5px;
		}

		.summary,
		.compare {
			font-size: 14px;
		}

		.compare {
			height: 38px;
			padding: 0 13px;
			border-radius: 19px;
		}

		.actions button {
			height: 42px;
			font-size: 14.5px;
		}

		.new {
			min-height: 50px;
			font-size: 16.5px;
		}

		/* English has no room for a name beside the difference. */
		@media (max-width: 439.98px) {
			.compare:lang(en) {
				grid-column: 1 / -1;
				justify-self: start;
				margin: 0 0 10px 12px;
			}
		}
	}
</style>
