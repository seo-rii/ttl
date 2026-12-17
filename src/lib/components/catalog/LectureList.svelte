<script lang="ts">
	import { Table } from 'nunui';
	import CourseHistory from './CourseHistory.svelte';
	import LectureFilters from './LectureFilters.svelte';
	import LectureRow from './LectureRow.svelte';
	import Paginator from './Paginator.svelte';
	import { emptyFilters } from './filters.ts';
	import { messages, type MessageKey } from '../../settings.svelte.ts';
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
	// Favourites and selected courses stay on top of every page.
	let rows = $derived(
		uniqueLectures([...planner.favorites, ...planner.selected, ...filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)])
	);

	// Changing any filter starts again from the first page.
	$effect.pre(() => {
		void [filters.search, filters.dept, filters.type, planner.slot];
		page = 1;
	});
</script>

<div class="toolbar">
	<LectureFilters bind:filters {mobile} />
	<Paginator maxPage={pageCount} bind:page maxPageShow={mobile ? 3 : 8} label={l.PAGES} />
</div>

{#if planner.history}
	<CourseHistory />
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
