<script lang="ts">
	import { Button, Icon, IconButton, Input, List, OneLine, Paper, Select, Table, type SelectOption } from 'nunui';
	import Paginator from './Paginator.svelte';
	import TableTd from './TableTd.svelte';
	import Scrolling from './Scrolling.svelte';
	import Other from './Other.svelte';
	import { messages, settings } from './settings.svelte.ts';
	import { getPlanner } from './state/planner.svelte.ts';
	import { lectureKey, uniqueLectures } from './core/lectures.ts';
	import { otlUrl, syllabusUrl } from './core/links.ts';
	import { COURSE_TYPES, SORT_MODES, filterLectures, sortedDepartments } from './core/catalog.ts';
	import { competitionColor, competitionRatio, formatCompetition } from './core/compete.ts';
	import { DAY_KEYS, WEEKDAYS, formatClock, formatRange, parseSlotKey, slotKey } from './core/time.ts';
	import type { Lecture } from './core/types.ts';

	let { mobile = false }: { mobile?: boolean } = $props();

	const planner = getPlanner();
	let list = $derived(planner.catalog?.data ?? []);
	let deptMap = $derived(planner.catalog?.deptMap ?? {});

	const itemPerPage = 20;
	const columns: [key: 'DEPT' | 'CREDIT' | 'CODE' | 'PROF' | 'NAME' | 'TIME' | 'COMPETITIVE' | 'TYPE', width: number][] = [
		['DEPT', 3.2],
		['CREDIT', 1.8],
		['CODE', 3.6],
		['PROF', 2.4],
		['NAME', 6],
		['TIME', 4.4],
		['COMPETITIVE', 4.2],
		['TYPE', 2.7]
	];
	const totalWidth = columns.reduce((sum, [, width]) => sum + width, 0) + 3.8;

	let page = $state(1);
	let search = $state('');
	let dept = $state<string | null>(null);
	let type = $state<string | null>(null);
	let sortMode = $state(0);

	let l = $derived(messages());
	let types = $derived(COURSE_TYPES[settings.locale] ?? COURSE_TYPES.en);
	let deptOptions = $derived<SelectOption[]>([
		{ value: null, label: l.ALL },
		...sortedDepartments(deptMap).map((id) => ({ value: id, label: deptMap[id] }))
	]);
	let typeOptions = $derived<SelectOption[]>([{ value: null, label: l.ALL }, ...types.map((t) => ({ value: t, label: t }))]);

	let filtered = $derived(filterLectures(list, { query: search, dept, type, slot: planner.slot, deptMap, sortMode }));
	let displayedList = $derived(
		uniqueLectures([...planner.favorites, ...planner.selected, ...filtered.slice((page - 1) * itemPerPage, page * itemPerPage)])
	);
	let maxPage = $derived(Math.ceil(filtered.length / itemPerPage));

	let slot = $derived(parseSlotKey(planner.slot));
	let segment = $derived(planner.segments.find(([start]) => start === slot?.start));
	let slotLabel = $derived(
		slot && segment ? `${l[DAY_KEYS[slot.date]]} ${formatClock(segment[0])} - ${formatClock(segment[1])}` : l.ALL
	);
	let sort = $derived(SORT_MODES[sortMode]);
	let sortLabel = $derived(
		`${l.SORT_BY}: ${sort.by === 'code' ? l.CODE : l.COMPETITIVE}, ${sort.descending ? l.DESCENDING : l.ASCENDING}`
	);

	// Changing any filter starts again from the first page.
	$effect.pre(() => {
		void [search, dept, type, planner.slot];
		page = 1;
	});

	function toggleFavorite(e: Event, lecture: Lecture) {
		e.stopPropagation();
		planner.toggleFavorite(lecture);
	}

	function openHistory(e: Event, lecture: Lecture) {
		e.stopPropagation();
		planner.history = lecture;
	}
</script>

<div class="toolbar">
	<header>
		<div class="search">
			<Input bind:value={search} placeholder={l.SEARCH} block />
		</div>
		<div class="item">
			<Select bind:value={dept} options={deptOptions} placeholder={l.DEPT} {mobile} search block maxHeight="80vh" />
		</div>
		<div class="item narrow">
			<Select bind:value={type} options={typeOptions} placeholder={l.TYPE} {mobile} block maxHeight="80vh" />
		</div>
	</header>

	<Paginator {maxPage} bind:page maxPageShow={mobile ? 3 : 8} label={l.PAGES}>
		<div class="filters">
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
				onclick={() => (sortMode = (sortMode + 1) % SORT_MODES.length)}
			>
				{sort.by === 'code' ? l.CODE : l.COMPETITIVE}
			</Button>
		</div>
	</Paginator>
</div>

{#if planner.history}
	<Other />
{:else}
	{#snippet header()}
		<tr>
			{#each columns as [key, width]}
				<th scope="col" style:width="{(width / totalWidth) * 100}%">{l[key]}</th>
			{/each}
			<th scope="col" style:width="{(3.8 / totalWidth) * 100}%">{l.SYLLABUS}/OTL</th>
		</tr>
	{/snippet}
	<Table {header} style="min-width: 900px" aria-label={l.LECTURE_LIST}>
		{#each displayedList as lect (lectureKey(lect))}
			{@const favorite = planner.isFavorite(lect)}
			{@const chosen = planner.isSelected(lect)}
			{@const background = favorite ? 'var(--primary-light6)' : chosen ? 'var(--secondary-light6)' : ''}
			{@const ratio = competitionRatio(lect)}
			{@const badge = ratio ? competitionColor(ratio, { base: 'var(--surface)', weight: 50 }) : undefined}
			{@const otl = otlUrl(lect)}
			<tr>
				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					<IconButton
						icon="favorite"
						size="18"
						aria-label="{l.FAVORITE}: {lect.title}"
						aria-pressed={favorite}
						onclick={(e) => toggleFavorite(e, lect)}
						active={favorite}
					/>
					{lect.dept !== undefined ? deptMap[lect.dept] : ''}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					{lect.credit}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					<IconButton icon="list" size="18" aria-label="{l.HISTORY}: {lect.title}" onclick={(e) => openHistory(e, lect)} />
					<span class="inline">{lect.code}</span>
					{#if lect.group}
						<span class="inline group">{lect.group}</span>
					{/if}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					{lect.prof?.join(', ')}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					<!-- The click bubbles to the cell, which toggles the course. -->
					<button type="button" class="choose" aria-pressed={chosen}>{lect.title}</button>
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					{#each lect.time as time}
						<p>{l[DAY_KEYS[time.date]]} {formatRange(time)}</p>
					{/each}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					<Scrolling>
						<span class="badge" style:background={badge}>{formatCompetition(lect)}</span>
						({lect.reg}/{lect.cap})
					</Scrolling>
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					{lect.type || ''}
				</TableTd>

				<TableTd data={lect} bind:hover={planner.preview} onchoose={(lecture) => planner.toggle(lecture)} {background}>
					<div class="links">
						{#if lect.kcode}
							<a
								class="icon-link"
								href={syllabusUrl({ year: planner.year, term: planner.term, kcode: lect.kcode, dept: lect.dept, group: lect.group })}
								target="_blank"
								rel="noopener noreferrer"
								title={l.SYLLABUS}
								aria-label="{l.SYLLABUS}: {lect.title} ({l.NEW_TAB})"
								onclick={(e) => e.stopPropagation()}
							>
								<Icon icon="description" size={18} />
							</a>
						{/if}
						{#if otl}
							<a
								class="icon-link"
								href={otl}
								target="_blank"
								rel="noopener noreferrer"
								title="OTL"
								aria-label="OTL: {lect.title} ({l.NEW_TAB})"
								onclick={(e) => e.stopPropagation()}
							>
								<Icon icon="open_in_new" size={18} />
							</a>
						{/if}
					</div>
				</TableTd>
			</tr>
		{/each}
	</Table>
{/if}

<style>
	.toolbar {
		position: sticky;
		top: 0;
		background: var(--surface);
		z-index: 10;
		padding-top: 12px;
	}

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

	.filters {
		margin: -8px 0 6px 0;
		display: flex;
		align-items: center;
		gap: 4px;
	}

	tr {
		font-size: 0.92em;

		:global(td) {
			padding: 10px 4px !important;
		}
	}

	th {
		text-align: left;
		font-weight: 500;
	}

	p {
		margin: 0;
	}

	.inline {
		display: inline-block;
	}

	.group {
		font-size: 0.8em;
	}

	.links {
		display: flex;
		gap: 4px;
	}

	.icon-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		color: var(--on-surface);

		&:hover {
			background: var(--primary-light2);
		}
	}

	.choose {
		all: unset;
		cursor: pointer;
		border-radius: 4px;

		&:focus-visible {
			outline: 2px solid var(--primary);
			outline-offset: 2px;
		}
	}

	.badge {
		display: inline-block;
		padding: 0 4px;
		border-radius: 4px;
		font-weight: 500;
	}
</style>
