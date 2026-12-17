<script lang="ts">
	import { Button, Icon, Input, Select, type SelectOption } from 'nunui';
	import type { Filters } from './filters.ts';
	import { messages, settings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { COURSE_TYPES, SORT_MODES, sortedDepartments } from '../../core/catalog.ts';
	import TimeFilter from './TimeFilter.svelte';

	let { filters = $bindable(), mobile = false }: { filters: Filters; mobile?: boolean } = $props();

	const planner = getPlanner();

	let l = $derived(messages());
	let deptMap = $derived(planner.catalog?.deptMap ?? {});
	let deptOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL },
		...sortedDepartments(deptMap).map((id) => ({ value: id, label: deptMap[id] }))
	]);
	let typeOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL },
		...(COURSE_TYPES[settings.locale] ?? COURSE_TYPES.en).map((t) => ({ value: t, label: t }))
	]);

	let expanded = $state(false);
	let activeFilters = $derived(Number(!!filters.dept) + Number(!!filters.type) + Number(filters.sortMode !== 0));
	let sort = $derived(SORT_MODES[filters.sortMode]);
	let sortName = $derived(sort.by === 'code' ? l.CODE : l.COMPETITIVE);
	let sortLabel = $derived(`${l.SORT_BY}: ${sortName}, ${sort.descending ? l.DESCENDING : l.ASCENDING}`);

	// The type filter stores a translated label, so reset it when switching languages.
	$effect.pre(() => {
		if (filters.type && !typeOptions.some((option) => option.value === filters.type)) filters.type = null;
	});
</script>

{#if mobile}
	<div class="quick">
		<label class="searchbox">
			<Icon icon="search" size={20} />
			<input type="search" aria-label={l.SEARCH} placeholder={l.SEARCH} bind:value={filters.search} />
		</label>
		<TimeFilter mobile />
		<button class="filters" class:active={expanded || activeFilters > 0} aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
			<Icon icon="tune" size={18} />
			{l.FILTERS}{activeFilters ? ` ${activeFilters}` : ''}
		</button>
	</div>
	{#if expanded}
		<div class="options">
			<label>
				{l.DEPT}
				<select bind:value={filters.dept}>
					{#each deptOptions as option}<option value={option.value}>{option.label}</option>{/each}
				</select>
			</label>
			<label>
				{l.TYPE}
				<select bind:value={filters.type}>
					{#each typeOptions as option}<option value={option.value}>{option.label}</option>{/each}
				</select>
			</label>
			<label class="sort">
				{l.SORT_BY}
				<select bind:value={filters.sortMode}>
					{#each SORT_MODES as mode, index}
						<option value={index}>{mode.by === 'code' ? l.CODE : l.COMPETITIVE} · {mode.descending ? l.DESCENDING : l.ASCENDING}</option>
					{/each}
				</select>
			</label>
			<button onclick={() => (filters = { ...filters, dept: null, type: null, sortMode: 0 })}>{l.RESET}</button>
			<button class="active" onclick={() => (expanded = false)}>{l.DONE}</button>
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
			aria-label={sortLabel}
			onclick={() => (filters.sortMode = (filters.sortMode + 1) % SORT_MODES.length)}
		>
			{sortName}
		</Button>
	</div>
{/if}

<style>
	.quick, .searchbox, button {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.searchbox, select, button {
		border-radius: 11px;
		border: 0;
		padding: 0 10px;
		min-height: 40px;
		min-width: 0;
		background: var(--primary-light2);
		color: var(--primary);
	}

	.searchbox {
		flex: 1;
	}

	.searchbox:focus-within {
		outline: 2px solid var(--primary);
	}

	input {
		width: 100%;
		min-width: 0;
		height: 40px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--on-surface);
		font-weight: 400;
		outline: none;
	}

	button {
		font-size: 0.84rem;
		font-weight: 500;
		justify-content: center;
		cursor: pointer;
		white-space: nowrap;
	}

	.active {
		background: var(--primary);
		color: var(--on-primary);
	}

	.options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		padding: 12px 0 4px;
		font-size: 0.82rem;
		font-weight: 500;
	}

	.sort {
		grid-column: 1 / -1;
	}

	select {
		display: block;
		width: 100%;
		margin-top: 4px;
		font-size: 1rem;
		font-weight: 400;
		color: var(--on-surface);
		text-overflow: ellipsis;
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
		.filters {
			padding-inline: 7px;
			gap: 3px;
		}

		.searchbox {
			padding-inline: 6px;
			gap: 3px;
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
