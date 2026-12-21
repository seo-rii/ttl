<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { quadInOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon, IconButton, Select, Table } from 'nunui';
	import CourseHistory from './CourseHistory.svelte';
	import LectureCells from './LectureCells.svelte';
	import LectureFilters from './LectureFilters.svelte';
	import MobileLecture from './MobileLecture.svelte';
	import Paginator from './Paginator.svelte';
	import { emptyFilters } from './filters.ts';
	import { getSettings, type MessageKey } from '../../settings.svelte.ts';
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

	const settings = getSettings();
	let l = $derived(settings.messages);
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
	let pageOptions = $derived(Array.from({ length: pageCount }, (_, index) => ({
		value: index + 1,
		label: `${index + 1} / ${pageCount}`
	})));
	// Pinned courses should not crowd out matching results on a small screen.
	let searching = $derived(!!(filters.search || filters.type || filters.dept || planner.slot));
	let pageRows = $derived(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
	let rows = $derived(mobile && searching
		? pageRows
		: uniqueLectures([...planner.favorites, ...planner.selected, ...pageRows])
	);
	let reorder = $derived({ duration: prefersReducedMotion.current ? 0 : 320, easing: quadInOut });
	let top: HTMLDivElement;
	let tableBody = $state<HTMLTableSectionElement>();

	$effect.pre(() => {
		void [filters.search, filters.dept, filters.type, filters.sortMode, planner.slot, settings.locale];
		page = 1;
	});

	$effect(() => {
		void [page, filtered];
		if (mobile) top.scrollIntoView({ block: 'nearest' });
	});

	// Moving a focused row in the DOM can drop keyboard focus onto the document.
	$effect.pre(() => {
		if (mobile) return;
		void rows;
		const focused = tableBody?.querySelector<HTMLElement>(':focus-visible');
		if (focused) tick().then(() => {
			if (focused.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
		});
	});
</script>

{#snippet pagination()}
	{#if pageCount > 1}
		<div class="pages">
			<IconButton icon="chevron_left" size={36} aria-label={l.PREV_PAGE} disabled={page === 1} onclick={() => page--} />
			<Select bind:value={page} options={pageOptions} placeholder={l.PAGES} mobile remap style="--select-min-width: 0">
				{#snippet triggerSnippet(selected, _, open)}
					<Button small transparent aria-haspopup="listbox" aria-expanded={open}>
						<span class="sr-only">{l.PAGES} </span>{selected?.label}
						<Icon icon={open ? 'arrow_drop_up' : 'arrow_drop_down'} />
					</Button>
				{/snippet}
			</Select>
			<IconButton icon="chevron_right" size={36} aria-label={l.NEXT_PAGE} disabled={page === pageCount} onclick={() => page++} />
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
			<li animate:flip={reorder}>
				<MobileLecture {lecture} {deptMap} />
			</li>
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
		<tbody bind:this={tableBody}>
			{#each rows as lecture (lectureKey(lecture))}
				{@const favorite = planner.isFavorite(lecture)}
				{@const chosen = planner.isSelected(lecture)}
				<!-- The title button handles keyboard activation. Only pointer movement should
				     change the preview when other rows slide past a stationary cursor. -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<tr
					class:favorite
					class:chosen
					animate:flip={reorder}
					onmousemove={() => (planner.preview = lecture)}
					onmouseleave={() => (planner.preview = null)}
					onfocusin={() => (planner.preview = lecture)}
					onfocusout={async ({ currentTarget }) => {
						await tick();
						if (planner.preview === lecture && !currentTarget.matches(':focus-within')) planner.preview = null;
					}}
					onclick={() => planner.toggle(lecture)}
				>
					<LectureCells {lecture} {deptMap} {favorite} {chosen} />
				</tr>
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

	.pages :global(button) {
		display: grid;
		grid-auto-flow: column;
		place-content: center;
		min-width: 40px;
		min-height: 40px;
		color: var(--primary);
	}

	.pages :global(button[aria-haspopup]) {
		white-space: nowrap;
		padding-inline: 6px;
		gap: 2px;
	}

	ul {
		isolation: isolate;
		overflow-anchor: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--primary-light3);
		list-style: none;
	}

	li {
		background: var(--surface);
	}

	/* Keep the pinned row legible as it moves over its neighbours. */
	li:has(:global(button[aria-pressed='true'])) {
		position: relative;
		z-index: 1;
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
		overflow-anchor: none;
		isolation: isolate;
	}

	tbody tr {
		font-size: 0.92em;
		cursor: pointer;
		background-color: var(--surface);
	}

	tbody tr.chosen, tbody tr.favorite {
		position: relative;
		z-index: 1;
	}

	tr.chosen :global(td) {
		background-color: var(--secondary-light6);
	}

	tr.favorite :global(td) {
		background-color: var(--primary-light6);
	}

	:global(.lecture-table) th {
		padding: 12px 4px;
		text-align: left;
		font-size: 0.875em;
		font-weight: 500;
	}
</style>
