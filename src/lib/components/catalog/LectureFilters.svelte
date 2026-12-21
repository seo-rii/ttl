<script lang="ts">
	import { tick } from 'svelte';
	import { on } from 'svelte/events';
	import { Button, Icon, Input, Paper, Ripple, Select, SelectBody, type SelectOption } from 'nunui';
	import type { Filters } from './filters.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { COURSE_TYPES, SORT_MODES, sortedDepartments } from '../../core/catalog.ts';
	import TimeFilter from './TimeFilter.svelte';

	let { filters = $bindable(), mobile = false }: { filters: Filters; mobile?: boolean } = $props();

	const planner = getPlanner();
	const triggerId = $props.id();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let deptMap = $derived(planner.catalog?.deptMap ?? {});
	let deptOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL },
		...sortedDepartments(deptMap).map((id) => ({ value: id, label: deptMap[id] }))
	]);
	let typeOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL },
		...(COURSE_TYPES[settings.locale] ?? COURSE_TYPES.en).map((t) => ({ value: t, label: t }))
	]);
	let sortOptions = $derived<SelectOption[]>(
		SORT_MODES.map((mode, index) => ({
			value: index,
			label: `${mode.by === 'code' ? l.CODE : l.COMPETITIVE} · ${mode.descending ? l.DESCENDING : l.ASCENDING}`
		}))
	);

	let fields = $derived([
		{ key: 'dept', label: l.DEPT, options: deptOptions },
		{ key: 'type', label: l.TYPE, options: typeOptions },
		{ key: 'sortMode', label: l.SORT_BY, options: sortOptions }
	] as const);
	let expanded = $state(false);
	let sheet = $state<HTMLDivElement>();
	let editing = $state<(typeof fields)[number]['key'] | null>(null);
	let field = $derived(fields.find((item) => item.key === editing));
	let activeFilters = $derived(Number(!!filters.dept) + Number(!!filters.type) + Number(filters.sortMode !== 0));
	let filterActive = $derived(expanded || activeFilters > 0);
	let sort = $derived(SORT_MODES[filters.sortMode]);
	let sortName = $derived(sort.by === 'code' ? l.CODE : l.COMPETITIVE);

	// The type filter stores a translated label, so reset it when switching languages.
	$effect.pre(() => {
		if (filters.type && !typeOptions.some((option) => option.value === filters.type)) filters.type = null;
	});

	$effect(() => {
		if (!mobile) expanded = false;
	});

	$effect(() => {
		if (!expanded || !sheet) return;
		sheet.querySelector('button')?.focus();
		// When the sheet changes height, SelectBody can mistake the last tap for
		// a hover on another option. Keep arrow navigation tied to keyboard focus.
		const release = on(sheet, 'mouseenter', (event) => {
			if (event.target instanceof Element && event.target.matches('[role="option"]')) event.stopPropagation();
		}, { capture: true });
		return () => {
			release();
			document.getElementById(triggerId)?.focus({ preventScroll: true });
		};
	});

	async function back() {
		const key = editing;
		editing = null;
		await tick();
		sheet?.querySelector<HTMLButtonElement>(`[data-field="${key}"]`)?.focus();
	}

	function handleKey(event: KeyboardEvent) {
		if (!expanded || !sheet || event.defaultPrevented) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			if (editing) back();
			else expanded = false;
		} else if (event.key === 'Tab') {
			const controls = sheet.querySelectorAll<HTMLElement>('button, input, [role="option"][tabindex="0"]');
			const first = controls[0];
			const last = controls[controls.length - 1];
			if (document.activeElement === (event.shiftKey ? first : last)) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus();
			}
		}
	}
</script>

<svelte:window onkeydown={handleKey} />

{#if mobile}
	<div class="quick">
		<div class="searchbox">
			<Input type="search" leading="search" aria-label={l.SEARCH} placeholder={l.SEARCH} bind:value={filters.search} block plain />
		</div>
		<TimeFilter mobile />
		<Paper mobile remap dense bind:show={expanded} role="dialog" aria-modal="true"
			aria-label={field?.label ?? l.FILTERS} class="catalog-filters" onclick={() => (editing = null)}>
			{#snippet target()}
				<Button
					id={triggerId}
					class={filterActive ? 'filters' : 'filters light-2'}
					icon="tune"
					small
					aria-haspopup="dialog"
					aria-expanded={expanded}
				>
					{l.FILTERS}{activeFilters ? ` ${activeFilters}` : ''}
				</Button>
			{/snippet}
			<div class="sheet" bind:this={sheet}>
				<div class="sheet-heading">
					{#if field}
						<button type="button" aria-label={l.FILTERS} onclick={back}>
							<Icon icon="arrow_back" size={22} /><Ripple center primary />
						</button>
					{/if}
					<h2>{field?.label ?? l.FILTERS}</h2>
					<button type="button" aria-label={l.CLOSE} onclick={() => (expanded = false)}>
						<Icon icon="close" size={22} /><Ripple center primary />
					</button>
				</div>
				{#if field}
					<!-- Reuse the sheet for choices so Escape only returns one level. -->
					{@const current = field}
					<SelectBody
						bind:value={filters[current.key]}
						options={current.options}
						ariaLabel={current.label}
						search={current.key === 'dept'}
						searchPlaceholder={l.SEARCH}
						noResultText={l.NO_DEPARTMENTS}
						minWidth="0"
						maxHeight="min(60dvh, 440px)"
						onselect={back}
						onclose={back}
					/>
				{:else}
					<div class="options">
						{#each fields as { key, label, options }}
							<Button full small light-2 data-field={key} aria-haspopup="listbox" onclick={() => (editing = key)}>
								<span class="choice">
									<span class="label">{label}</span>
									<span class="value">{options.find((o) => o.value === filters[key])?.label}</span>
									<Icon class="arrow" icon="chevron_right" size={20} />
								</span>
							</Button>
						{/each}
					</div>
					<footer>
						<Button transparent onclick={() => (filters = { ...filters, dept: null, type: null, sortMode: 0 })}>{l.RESET}</Button>
						<Button onclick={() => (expanded = false)}>{l.DONE}</Button>
					</footer>
				{/if}
			</div>
		</Paper>
	</div>
{:else}
	<header>
		<div class="search">
			<Input bind:value={filters.search} placeholder={l.SEARCH} block />
		</div>
		<div class="item">
			<Select bind:value={filters.dept} options={deptOptions} placeholder={l.DEPT} {mobile} search block maxHeight="80vh" />
		</div>
		<div class="item narrow">
			<Select bind:value={filters.type} options={typeOptions} placeholder={l.TYPE} {mobile} block maxHeight="80vh" />
		</div>
	</header>

	<div class="chips">
		<TimeFilter />
		<Button
			outlined
			round
			small
			icon={sort.descending ? 'arrow_downward' : 'arrow_upward'}
			onclick={() => (filters.sortMode = (filters.sortMode + 1) % SORT_MODES.length)}
		>
			<span class="sr-only">{l.SORT_BY}: </span>{sortName}<span class="sr-only">, {sort.descending ? l.DESCENDING : l.ASCENDING}</span>
		</Button>
	</div>
{/if}

<style>
	.quick {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.searchbox {
		flex: 1;
		min-width: 0;
		font-weight: 400;
	}

	.searchbox :global(main.plain),
	.searchbox :global(main.plain > .background) {
		border-radius: 12px;
	}

	.searchbox :global(main.plain > div) {
		min-width: 0;
	}

	.searchbox:focus-within {
		border-radius: 12px;
		outline: 2px solid var(--primary);
	}

	.searchbox :global(input) {
		box-sizing: border-box;
		width: 100%;
		height: 40px;
		padding: 0.95em 0.7em 0.05em;
	}

	.quick :global(button.filters) {
		min-height: 40px;
		padding-inline: 9px;
		font-size: 0.84rem;
		font-weight: 500;
		white-space: nowrap;
	}

	:global(main.catalog-filters) {
		max-width: 440px;
		max-height: calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
		margin-inline: auto;
		bottom: max(12px, env(safe-area-inset-bottom));
	}

	.sheet {
		padding: 0 14px 14px;
		font-weight: 500;
	}

	.sheet-heading {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-bottom: 8px;
	}

	h2 {
		flex: 1;
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0;
	}

	.sheet-heading button {
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		width: 40px;
		height: 40px;
		cursor: pointer;
	}

	.options, footer {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
	}

	.options > :global(button) {
		min-height: 56px;
	}

	footer {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin-top: 14px;
	}

	footer :global(button) {
		min-height: 44px;
	}

	@media (max-height: 420px) {
		.options {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.options > :global(button:last-child) {
			grid-column: 1 / -1;
		}

		.options > :global(button) {
			min-height: 46px;
		}
	}

	.choice {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		text-align: start;
		align-items: center;
		gap: 2px;
		line-height: 1.3;
	}

	.label {
		color: var(--primary);
		font-size: 0.75rem;
	}

	.value {
		grid-column: 1;
		overflow: hidden;
		font-size: 0.9rem;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.choice :global(.arrow) {
		grid-column: 2;
		grid-row: 1 / 3;
	}

	header {
		display: grid;
		grid-template-columns: 1fr 1fr 0.65fr;
		gap: 6px 10px;

		> * {
			min-width: 0;
		}
	}

	@container (max-width: 440px) {
		header {
			grid-template-columns: 1fr 1fr;
		}

		.search {
			grid-column: 1 / -1;
		}
	}

	@container (max-width: 340px) {
		.quick :global(button.filters) {
			padding-inline: 6px;
		}

		.searchbox :global(main > span) {
			display: none;
		}
	}

	.chips {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		width: fit-content;
		margin: 10px auto 0;
		gap: 6px;
	}

	.chips :global(button) {
		display: flex;
		justify-content: center;
		align-items: center;
		width: 100%;
		min-height: 32px;
		font-weight: 500;
		white-space: nowrap;
	}
</style>
