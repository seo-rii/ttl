<script lang="ts">
	import { Button, Icon, Input, Select, type SelectOption } from 'nunui';
	import type { Filters } from './filters.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { COURSE_TYPES, SORT_MODES, sortedDepartments } from '../../core/catalog.ts';
	import TimeFilter from './TimeFilter.svelte';

	let { filters = $bindable(), mobile = false }: { filters: Filters; mobile?: boolean } = $props();

	const planner = getPlanner();
	const optionsId = $props.id();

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

	let expanded = $state(false);
	let activeFilters = $derived(Number(!!filters.dept) + Number(!!filters.type) + Number(filters.sortMode !== 0));
	let filterActive = $derived(expanded || activeFilters > 0);
	let sort = $derived(SORT_MODES[filters.sortMode]);
	let sortName = $derived(sort.by === 'code' ? l.CODE : l.COMPETITIVE);

	// The type filter stores a translated label, so reset it when switching languages.
	$effect.pre(() => {
		if (filters.type && !typeOptions.some((option) => option.value === filters.type)) filters.type = null;
	});
</script>

{#snippet field(key: 'dept' | 'type' | 'sortMode', label: string, options: SelectOption[])}
	<Select
		bind:value={filters[key]}
		{options}
		placeholder={label}
		search={key === 'dept'}
		searchPlaceholder={l.SEARCH}
		style="--select-min-width: 0"
		mobile
		remap
		block
	>
		{#snippet triggerSnippet(selected, _, open)}
			<Button full small light-2 aria-haspopup="listbox" aria-expanded={open}>
				<span class="choice">
					<span class="label">{label}</span>
					<span class="value">{selected?.label}</span>
					<Icon class="arrow" icon={open ? 'arrow_drop_up' : 'arrow_drop_down'} size={20} />
				</span>
			</Button>
		{/snippet}
	</Select>
{/snippet}

{#if mobile}
	<div class="quick">
		<div class="searchbox">
			<Input type="search" leading="search" aria-label={l.SEARCH} placeholder={l.SEARCH} bind:value={filters.search} block plain />
		</div>
		<TimeFilter mobile />
		<Button
			class={filterActive ? 'filters' : 'filters light-2'}
			icon="tune"
			small
			aria-expanded={expanded}
			aria-controls={expanded ? optionsId : undefined}
			onclick={() => (expanded = !expanded)}
		>
			{l.FILTERS}{activeFilters ? ` ${activeFilters}` : ''}
		</Button>
	</div>
	{#if expanded}
		<div class="options" id={optionsId}>
			{@render field('dept', l.DEPT, deptOptions)}
			{@render field('type', l.TYPE, typeOptions)}
			<div class="sort">{@render field('sortMode', l.SORT_BY, sortOptions)}</div>
			<Button small transparent onclick={() => (filters = { ...filters, dept: null, type: null, sortMode: 0 })}>{l.RESET}</Button>
			<Button small onclick={() => (expanded = false)}>{l.DONE}</Button>
		</div>
	{/if}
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

	.options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		padding: 12px 0 4px;
		font-weight: 500;
	}

	.options > :global(button) {
		min-height: 40px;
	}

	.sort {
		grid-column: 1 / -1;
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
		margin: 10px 0 0;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 4px;
	}
</style>
