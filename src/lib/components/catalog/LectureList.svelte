<script lang="ts">
	import { Icon, Table } from 'nunui';
	import CourseHistory from './CourseHistory.svelte';
	import LectureFilters from './LectureFilters.svelte';
	import LectureRow from './LectureRow.svelte';
	import MobileLecture from './MobileLecture.svelte';
	import Paginator from './Paginator.svelte';
	import { emptyFilters } from './filters.ts';
	import { messages, settings, type MessageKey } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { lectureKey, uniqueLectures } from '../../core/lectures.ts';
	import { filterLectures } from '../../core/catalog.ts';

	let { mobile = false }: { mobile?: boolean } = $props();

	const PAGE_SIZE = 20;
	/** Header labels and relative column widths. */
	const COLUMNS: [label: MessageKey | 'LINKS', width: number][] = [
		['DEPT', 3.2],
		['CREDIT', 1.8],
		['CODE', 3.6],
		['PROF', 2.4],
		['NAME', 6],
		['TIME', 4.4],
		['COMPETITIVE', 4.2],
		['TYPE', 2.7],
		['LINKS', 3.8]
	];
	const TOTAL_WIDTH = COLUMNS.reduce((sum, [, width]) => sum + width, 0);

	const planner = getPlanner();

	let filters = $state(emptyFilters());
	let page = $state(1);

	let l = $derived(messages());
	let deptMap = $derived(planner.catalog?.deptMap ?? {});
	let filtered = $derived(
		filterLectures(planner.catalog?.data ?? [], {
			query: filters.search,
			dept: filters.dept,
			type: filters.type,
			sortMode: filters.sortMode,
			slot: planner.slot,
			deptMap
		})
	);
	let pageCount = $derived(Math.ceil(filtered.length / PAGE_SIZE));
	// Pinned courses should not crowd out matching results on a small screen.
	let searching = $derived(!!(filters.search || filters.type || filters.dept || planner.slot));
	let pageRows = $derived(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
	let rows = $derived(mobile && searching
		? pageRows
		: uniqueLectures([...planner.favorites, ...planner.selected, ...pageRows])
	);
	let top: HTMLDivElement;

	$effect.pre(() => {
		void [filters.search, filters.dept, filters.type, filters.sortMode, planner.slot, settings.locale];
		page = 1;
	});

	$effect(() => {
		void [page, filtered];
		if (mobile) top.scrollIntoView({ block: 'nearest' });
	});
</script>

{#snippet pagination()}
	{#if pageCount > 1}
		<div class="pages">
			<button aria-label={l.PREV_PAGE} disabled={page === 1} onclick={() => page--}>
				<Icon icon="chevron_left" size={21} />
			</button>
			<select aria-label={l.PAGES} bind:value={page}>
				{#each Array(pageCount) as _, i}
					<option value={i + 1}>{i + 1} / {pageCount}</option>
				{/each}
			</select>
			<button aria-label={l.NEXT_PAGE} disabled={page === pageCount} onclick={() => page++}>
				<Icon icon="chevron_right" size={21} />
			</button>
		</div>
	{/if}
{/snippet}

<div bind:this={top}></div>
{#if !mobile || !planner.history}
	<div class="toolbar" class:mobile>
		<LectureFilters bind:filters {mobile} />
		{#if !mobile}
			<Paginator maxPage={pageCount} bind:page maxPageShow={8} label={l.PAGES} />
		{/if}
	</div>
{/if}

{#if planner.history}
	<CourseHistory />
{:else if mobile}
	<div class="results">
		<span role="status">{l.RESULTS} <strong>{filtered.length}</strong></span>
		{@render pagination()}
	</div>
	<ul aria-label={l.LECTURE_LIST}>
		{#each rows as lecture (lectureKey(lecture))}
			<MobileLecture {lecture} {deptMap} />
		{:else}
			<li class="empty">{l.NO_LECTURES}</li>
		{/each}
	</ul>
	{@render pagination()}
{:else}
	{#snippet header()}
		<tr>
			{#each COLUMNS as [label, width]}
				<th scope="col" style:width="{(width / TOTAL_WIDTH) * 100}%">
					{label === 'LINKS' ? `${l.SYLLABUS}/OTL` : l[label]}
				</th>
			{/each}
		</tr>
	{/snippet}
	<Table {header} style="overflow-x: auto" class="lecture-table" aria-label={l.LECTURE_LIST}>
		<tbody>
			{#each rows as lecture (lectureKey(lecture))}
				<LectureRow {lecture} {deptMap} />
			{/each}
		</tbody>
	</Table>
{/if}

<style>
	.toolbar {
		container-type: inline-size;
		position: sticky;
		top: 0;
		background: var(--surface);
		z-index: 10;
		padding-top: 12px;
	}

	.toolbar.mobile {
		padding-block: 8px;
	}

	.results, .pages {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
	}

	.results {
		padding-left: 6px;
		font-size: 0.84rem;
		font-weight: 400;
		min-height: 36px;
		color: var(--primary);
	}

	.pages {
		justify-content: center;
		font-size: 0.82rem;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	.pages button, .pages select {
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--primary);
		cursor: pointer;
		min-width: 36px;
		height: 38px;
		padding: 0;
	}

	.pages button:disabled {
		opacity: 0.35;
		cursor: default;
	}

	ul {
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--primary-light3);
		list-style: none;
	}

	.empty {
		text-align: center;
		padding: 36px 8px;
		font-weight: 400;
	}

	@media (max-height: 500px) {
		.toolbar {
			position: static;
		}
	}

	/* Table forwards style to its scroll container and class to the table itself. */
	:global(table.lecture-table) {
		width: 100%;
		min-width: 900px;
		max-width: none;
		table-layout: fixed;
	}

	:global(.lecture-table) th {
		padding: 12px 4px;
		text-align: left;
		font-size: 0.875em;
		font-weight: 500;
	}
</style>
