<script lang="ts">
	import { Button, Input, List, OneLine, Paper, Select, type SelectOption } from 'nunui';
	import type { Filters } from './filters.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { COURSE_TYPES, SORT_MODES, sortedDepartments } from '../../core/catalog.ts';
	import { DAY_KEYS, WEEKDAYS, formatClock, parseSlotKey, slotKey } from '../../core/time.ts';

	let { filters = $bindable(), mobile = false }: { filters: Filters; mobile?: boolean } = $props();

	const planner = getPlanner();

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

	let slot = $derived(parseSlotKey(planner.slot));
	let segment = $derived(planner.segments.find(([start]) => start === slot?.start));
	let slotLabel = $derived(
		slot && segment ? `${l[DAY_KEYS[slot.date]]} ${formatClock(segment[0])} - ${formatClock(segment[1])}` : l.ALL
	);
	let sort = $derived(SORT_MODES[filters.sortMode]);
	let sortName = $derived(sort.by === 'code' ? l.CODE : l.COMPETITIVE);
	let sortLabel = $derived(`${l.SORT_BY}: ${sortName}, ${sort.descending ? l.DESCENDING : l.ASCENDING}`);
</script>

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
	{#snippet slotButton()}
		<Button small outlined icon="timer" round aria-label="{l.TIME_FILTER}: {slotLabel}">{slotLabel}</Button>
	{/snippet}
	<Paper bl remap target={slotButton}>
		<List>
			{#each WEEKDAYS as date}
				{#each planner.segments as [s, e]}
					{@const key = slotKey(date, s)}
					<OneLine
						title="{l[DAY_KEYS[date]]} {formatClock(s)} - {formatClock(e)}"
						onclick={() => planner.toggleSlot(key)}
						active={planner.slot === key}
					/>
				{/each}
			{/each}
		</List>
	</Paper>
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

<style>
	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;

		> * {
			width: 240px;
			margin: 0 12px 4px 0 !important;
		}
	}

	.search {
		flex: 1;
		min-width: 160px;
	}

	.item {
		min-width: 100px;
		flex: 1;

		&.narrow {
			flex: 0.6;
		}
	}

	.chips {
		margin: 4px 0 0 0;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 4px;
	}
</style>
