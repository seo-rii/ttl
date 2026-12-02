<script lang="ts">
	import { Button, IconButton, Input, List, OneLine, Paper, Select, Table, type SelectOption } from 'nunui';
	import Paginator from './Paginator.svelte';
	import TableTd from './TableTd.svelte';
	import Scrolling from './Scrolling.svelte';
	import Other from './Other.svelte';
	import { messages, settings } from './settings.svelte.ts';
	import { lectureKey, sameLecture, toggleLecture, uniqueLectures } from './lectures.js';
	import { otlUrl, syllabusUrl } from './links.js';
	import { COURSE_TYPES, SORT_MODES, filterLectures, sortedDepartments } from './catalog.js';
	import { competitionColor, competitionRatio, formatCompetition } from './compete.js';
	import { DAY_KEYS, WEEKDAYS, formatClock, formatRange, parseSlotKey, slotKey } from './time.js';
	import type { Lecture, Segment } from './types.ts';

	interface Props {
		list?: Lecture[];
		favorites?: Lecture[];
		deptMap?: Record<string, string>;
		hover?: Lecture | null;
		selected: Lecture[];
		mobile?: boolean;
		year: number;
		term: number;
		timeSegments: Segment[];
		selTime?: string | null;
		detail?: Lecture | null;
		onchoose?: (lecture: Lecture) => void;
	}

	let {
		list = [],
		favorites = $bindable([]),
		deptMap = {},
		hover = $bindable(null),
		selected,
		mobile = false,
		year,
		term,
		timeSegments,
		selTime = $bindable(null),
		detail = $bindable(null),
		onchoose
	}: Props = $props();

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

	let filtered = $derived(filterLectures(list, { query: search, dept, type, slot: selTime, deptMap, sortMode }));
	let displayedList = $derived(
		uniqueLectures([...favorites, ...selected, ...filtered.slice((page - 1) * itemPerPage, page * itemPerPage)])
	);
	let maxPage = $derived(Math.ceil(filtered.length / itemPerPage));

	let slot = $derived(parseSlotKey(selTime));
	let segment = $derived(timeSegments.find(([start]) => start === slot?.start));
	let slotLabel = $derived(
		slot && segment ? `${l[DAY_KEYS[slot.date]]} ${formatClock(segment[0])} - ${formatClock(segment[1])}` : l.ALL
	);

	// Changing any filter starts again from the first page.
	$effect.pre(() => {
		void [search, dept, type, selTime];
		page = 1;
	});

	function toggleFavorite(e: Event, lecture: Lecture) {
		e.stopPropagation();
		favorites = toggleLecture(favorites, lecture);
	}

	function openHistory(e: Event, lecture: Lecture) {
		e.stopPropagation();
		detail = lecture;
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

	<Paginator {maxPage} bind:page maxPageShow={mobile ? 3 : 8}>
		<div class="filters">
			{#snippet slotButton()}
				<Button small outlined icon="timer" round>{slotLabel}</Button>
			{/snippet}
			<Paper bl remap target={slotButton}>
				<List>
					{#each WEEKDAYS as date}
						{#each timeSegments as [s, e]}
							{@const key = slotKey(date, s)}
							<OneLine
								title="{l[DAY_KEYS[date]]} {formatClock(s)} - {formatClock(e)}"
								onclick={() => (selTime = selTime === key ? null : key)}
								active={selTime === key}
							/>
						{/each}
					{/each}
				</List>
			</Paper>
			<Button
				outlined
				round
				small
				icon={SORT_MODES[sortMode].descending ? 'arrow_downward' : 'arrow_upward'}
				onclick={() => (sortMode = (sortMode + 1) % SORT_MODES.length)}
			>
				{SORT_MODES[sortMode].by === 'code' ? l.CODE : l.COMPETITIVE}
			</Button>
		</div>
	</Paginator>
</div>

{#if detail}
	<Other bind:detail />
{:else}
	{#snippet header()}
		<tr>
			{#each columns as [key, width]}
				<th style:width="{(width / totalWidth) * 100}%">{l[key]}</th>
			{/each}
			<th style:width="{(3.8 / totalWidth) * 100}%">{l.SYLLABUS}/OTL</th>
		</tr>
	{/snippet}
	<Table {header} style="min-width: 900px">
		{#each displayedList as lect (lectureKey(lect))}
			{@const favorite = favorites.some((item) => sameLecture(item, lect))}
			{@const chosen = selected.some((item) => sameLecture(item, lect))}
			{@const background = favorite ? 'var(--primary-light6)' : chosen ? 'var(--secondary-light6)' : ''}
			{@const color = competitionColor(competitionRatio(lect), { base: 'var(--on-surface)', weight: 20 })}
			{@const otl = otlUrl(lect)}
			<tr>
				<TableTd data={lect} bind:hover {onchoose} {background}>
					<IconButton icon="favorite" size="18" onclick={(e) => toggleFavorite(e, lect)} active={favorite} />
					{lect.dept !== undefined ? deptMap[lect.dept] : ''}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					{lect.credit}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					<IconButton icon="list" size="18" onclick={(e) => openHistory(e, lect)} />
					<span class="inline">{lect.code}</span>
					{#if lect.group}
						<span class="inline group">{lect.group}</span>
					{/if}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					{lect.prof?.join(', ')}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					{lect.title}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					{#each lect.time as time}
						<p>{l[DAY_KEYS[time.date]]} {formatRange(time)}</p>
					{/each}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					<Scrolling>
						<div style="color: {color} !important">{formatCompetition(lect)} ({lect.reg}/{lect.cap})</div>
					</Scrolling>
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					{lect.type || ''}
				</TableTd>

				<TableTd data={lect} bind:hover {onchoose} {background}>
					<div class="links">
						{#if lect.kcode}
							<a
								href={syllabusUrl({ year, term, kcode: lect.kcode, dept: lect.dept, group: lect.group })}
								target="_blank"
								onclick={(e) => e.stopPropagation()}
							>
								<IconButton icon="description" size="18" tooltip={l.SYLLABUS} />
							</a>
						{/if}
						{#if otl}
							<a href={otl} target="_blank" onclick={(e) => e.stopPropagation()}>
								<IconButton icon="open_in_new" size="18" tooltip="OTL" />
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
	}
</style>
