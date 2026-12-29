<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import CourseChip from '../CourseChip.svelte';
	import SearchField from '../SearchField.svelte';
	import CourseHistory from './CourseHistory.svelte';
	import LectureFilters from './LectureFilters.svelte';
	import LectureRow from './LectureRow.svelte';
	import MobileLecture from './MobileLecture.svelte';
	import Pager from './Pager.svelte';
	import { emptyFilters } from './filters.ts';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { lectureKey, uniqueLectures } from '../../core/lectures.ts';
	import { filterLectures } from '../../core/catalog.ts';
	import { inRange } from '../../core/time.ts';
	import type { Lecture } from '../../core/types.ts';

	let { mobile = false }: { mobile?: boolean } = $props();

	/** About as many rows as the timetable next to the list is high. */
	const PAGE_SIZE = 15;

	const school = getSchool();
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let filters = $state(emptyFilters());
	let page = $state(1);

	let filtering = $derived(!!(filters.search || filters.type || filters.dept || filters.fits || filters.timed || planner.slot));
	// Courses on the timetable are chips above the list.
	let matching = $derived(
		filterLectures(planner.catalog?.data ?? [], {
			query: filters.search,
			dept: filters.dept,
			type: filters.type,
			sortMode: filters.sortMode,
			around: filters.fits ? planner.selected : [],
			timed: filters.timed,
			deptMap: planner.catalog?.deptMap ?? {}
		}, school).filter((lecture) => !planner.isSelected(lecture))
	);
	let others = $derived(matching.filter((lecture) => inRange(lecture, planner.slot)));
	let pageCount = $derived(Math.max(1, Math.ceil(others.length / PAGE_SIZE)));
	let pageRows = $derived(others.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
	// Favourites lead every page, but never crowd out the results of a search.
	let rows = $derived(
		filtering
			? pageRows
			: uniqueLectures([...planner.favorites.filter((lecture) => !planner.isSelected(lecture)), ...pageRows])
	);
	/** Some universities do not say who teaches, so the column would be empty. */
	let taught = $derived(!planner.catalog || planner.catalog.data.some(({ prof }) => prof?.length));
	let reorder = $derived({ duration: prefersReducedMotion.current ? 0 : 320, easing: cubicOut });
	let list = $state<HTMLUListElement>();
	let top = $state<HTMLDivElement>();

	$effect.pre(() => {
		void [filters.search, filters.dept, filters.type, filters.fits, filters.timed, filters.sortMode, planner.slot, settings.locale];
		page = 1;
	});

	// The search field stays on top, so a new search can start from far down the old results.
	$effect(() => {
		void [filters.search, filters.dept, filters.type, filters.fits, filters.timed, filters.sortMode, planner.slot];
		if (untrack(() => mobile)) top?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
	});

	// Adding the last course of the last page.
	$effect.pre(() => {
		if (page > pageCount) page = pageCount;
	});

	function turnPage(to: number) {
		page = to;
		if (mobile) tick().then(() => top?.scrollIntoView({ block: 'start' }));
	}

	async function add(lecture: Lecture, event: MouseEvent) {
		const index = rows.indexOf(lecture);
		planner.preview = null;
		planner.toggle(lecture);
		// The row is gone now. With a keyboard, go on from the one that took its place.
		if (event.detail) return;
		await tick();
		const next = list?.children[Math.min(index, rows.length - 1)];
		next?.querySelector('button')?.focus();
	}
</script>

{#if planner.history}
	<CourseHistory />
{:else}
	<div class="top" bind:this={top}></div>
	<div class="search">
		<SearchField bind:value={filters.search} label={l.SEARCH_COURSES} placeholder={l.SEARCH_HINT} />
	</div>
	{#if planner.selected.length}
		<h2 class="mine">{l.MY_COURSES}</h2>
		<ul class="chips" aria-label={l.MY_COURSES}>
			{#each planner.selected as lecture (lecture)}
				<li animate:flip={reorder}>
					<CourseChip
						title={lecture.title}
						hue={planner.hueOf(lecture)}
						aria-label={fill(l.COURSE_INFO, { title: lecture.title })}
						aria-haspopup="dialog"
						onclick={({ currentTarget }) => planner.showDetails(lecture, currentTarget)}
						onpointerenter={({ pointerType }) => pointerType === 'mouse' && (planner.pointed = lecture)}
						onpointerleave={() => (planner.pointed = null)}
						onfocus={() => (planner.pointed = lecture)}
						onblur={() => (planner.pointed = null)}
					/>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="toolbar">
		<h2 id="all-courses" tabindex="-1">{l.ALL_COURSES}</h2>
		<span class="sr-only" role="status">{fill(l.COURSE_COUNT, { n: others.length })}</span>
		<div class="filters"><LectureFilters bind:filters courses={matching} {mobile} /></div>
		{#if !mobile}<div class="wide"><Pager bind:page={() => page, turnPage} count={pageCount} /></div>{/if}
	</div>
	{#if !rows.length}
		<p class="none">{l.NO_LECTURES}</p>
	{:else if mobile}
		<ul class="cards striped" aria-label={l.LECTURE_LIST} bind:this={list}>
			{#each rows as lecture (lectureKey(lecture))}
				<li animate:flip={reorder}><MobileLecture {lecture} /></li>
			{/each}
		</ul>
	{:else}
		<div class="courses" class:exam={planner.exam} class:plain={!school.competition} class:untaught={!taught}>
			<div class="columns" aria-hidden="true">
				<span>{l.COURSES}</span>
				<span>{l.CODE_COLUMN}</span>
				<span class="prof">{l.PROF}</span>
				<span>{planner.exam ? l.EXAM : l.TIME}</span>
				<span class="place">{l.PLACE}</span>
				<span class="type">{l.TYPE}</span>
				{#if school.competition}
					<span class="number">{l.APPLIED_SEATS}</span>
					<span class="number ratio">{l.COMPETITIVE}</span>
				{/if}
			</div>
			<ul class="rows striped" aria-label={l.LECTURE_LIST} bind:this={list}>
				{#each rows as lecture (lectureKey(lecture))}
					<!-- Only a moving pointer changes the preview, not a row that slides under a resting one. -->
					<li
						animate:flip={reorder}
						onmousemove={() => (planner.preview = lecture)}
						onmouseleave={() => (planner.preview = null)}
						onfocusin={() => (planner.preview = lecture)}
						onfocusout={() => (planner.preview = null)}
					>
						<LectureRow {lecture} onselect={(event) => add(lecture, event)} />
					</li>
				{/each}
			</ul>
		</div>
	{/if}
	{#if mobile && pageCount > 1}
		<div class="more"><Pager bind:page={() => page, turnPage} count={pageCount} sheet /></div>
	{/if}
{/if}

<style>
	.search {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		margin: 0 -12px;
		padding: 14px 12px 0;
		--fill: var(--card-raised);

		/* The list scrolls away under the field. */
		&::before {
			content: '';
			position: absolute;
			inset: 0 0 50%;
			background: var(--list-page);
		}

		> :global(label) {
			position: relative;
			background: var(--card-solid);
		}
	}

	h2 {
		margin: 0;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.2;
		white-space: nowrap;
		outline-offset: 4px;
		border-radius: 4px;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.mine {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.chips {
		display: flex;
		gap: 6px;
		margin: 0 -12px;
		padding: 12px 12px 0;
		overflow-x: auto;
		scrollbar-width: none;

		li {
			flex: none;
			display: flex;
			max-width: 100%;
		}
	}

	/* With long labels the filters get a line of their own. */
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 6px;
		padding: 14px 0 8px;
	}

	.toolbar h2 {
		margin-left: 8px;
	}

	.filters {
		--fill: var(--card-raised);
		min-width: 0;
		display: flex;
		gap: 6px;

		> :global(*) {
			flex: none;
		}

		> :global(:has(> * > .active .text)) {
			flex: 0 1 auto;
			min-width: 0;
		}
	}

	.cards {
		overflow: hidden;
		border-radius: 22px;
		background: var(--card-solid);
		overflow-anchor: none;

		li {
			border-radius: 0;
		}
	}

	.none {
		margin: 0;
		padding: 60px 12px;
		text-align: center;
		font-size: 15px;
		color: var(--text-muted);
	}

	.more {
		display: flex;
		justify-content: center;
		padding-top: 14px;
	}

	@media (max-width: 1099.98px) {
		.wide {
			display: none;
		}
	}

	@media (min-width: 1100px) {
		.search {
			position: relative;
			margin: 0;
			padding: 0;
			--fill: inherit;

			&::before {
				display: none;
			}

			> :global(label) {
				background: var(--fill);
			}
		}

		.mine {
			position: static;
			width: auto;
			height: auto;
			padding: 18px 8px 9px;
			clip-path: none;
		}

		.chips {
			flex-wrap: wrap;
			gap: 6px 5px;
			margin: 0;
			padding: 0 2px;
			overflow: visible;
		}

		.toolbar {
			justify-content: flex-end;
			padding-top: 20px;

			h2 {
				margin-right: auto;
			}
		}

		.filters {
			--fill: inherit;
		}

		/* The code takes as much as the longest one on the page, and a time never loses its mark. */
		.courses {
			--prof: 50px;
			--time: 131px;
			--place: ;
			--type: 47px;
			--seats: 55px;
			--ratio: 41px;
			display: grid;
			grid-template-columns:
				minmax(0, 1fr) max-content var(--prof) minmax(var(--time), max-content)
				var(--place) var(--type) var(--seats) var(--ratio) 34px;
			column-gap: 10px;

			&:lang(en) {
				--prof: 90px;
				--time: 183px;
				--type: 180px;
				--ratio: 66px;
			}

			/* A university that does not tell how many have applied. */
			&.plain {
				--seats: ;
				--ratio: ;
			}
		}

		.courses :global(.place) {
			display: none;
		}

		.columns,
		.rows,
		.rows li {
			grid-column: 1 / -1;
			display: grid;
			grid-template-columns: subgrid;
			align-items: center;
		}

		.columns {
			position: relative;
			height: 28px;
			padding-left: 8px;
			font-size: 12.5px;
			font-weight: 450;
			white-space: nowrap;
			color: var(--text-muted);

			&::after {
				content: '';
				position: absolute;
				inset: auto 8px 0;
				height: 1px;
				background: var(--separator);
			}
		}

		.number {
			justify-self: end;
		}

		.rows {
			overflow-anchor: none;

			li {
				height: 44px;
				padding: 0 4px 0 8px;
			}
		}

		.none {
			padding-block: 70px;
		}
	}

	/* Without room for all columns the least important ones go, head and cells together. */
	@container (max-width: 739.98px) {
		.courses {
			--ratio: ;

			:global(.ratio) {
				display: none;
			}

			:global(.seats.hot) {
				color: var(--hot);
			}
		}
	}

	@container (max-width: 699.98px) {
		.courses {
			--type: ;

			:global(.type) {
				display: none;
			}
		}
	}

	@container (max-width: 579.98px) {
		.courses {
			--prof: ;

			:global(.prof) {
				display: none;
			}
		}
	}

	/* English titles, types and times are longer. */
	@container (max-width: 999.98px) {
		.courses:lang(en) {
			--type: ;
			--ratio: ;

			:global(:is(.type, .ratio)) {
				display: none;
			}

			:global(.seats.hot) {
				color: var(--hot);
			}
		}
	}

	@container (max-width: 739.98px) {
		.courses:lang(en) {
			--prof: ;

			:global(.prof) {
				display: none;
			}
		}
	}

	/* On a window wider than the page once was, the columns get more air and cut fewer names. */
	@media (width > 1440px) {
		@container (min-width: 756px) {
			.courses {
				--room: calc(100cqi - 756px);
				--prof: calc(50px + var(--room) * 0.14);
				column-gap: calc(10px + var(--room) * 0.04);

				&:lang(en) {
					--prof: calc(90px + var(--room) * 0.08);
				}
			}
		}

		/* The English catalogs do not have the rooms, and nobody knows them for the exams. */
		@container (min-width: 930px) {
			.courses:lang(ko) {
				&:not(.exam) {
					--place: 90px;

					:global(.place) {
						display: block;
					}
				}

				&.exam {
					column-gap: calc(10px + var(--room) * 0.07);
				}
			}

			.courses:lang(en) {
				--type: calc(104px + (100cqi - 930px) * 0.1);

				:global(.type) {
					display: flex;
					gap: 4px;
				}

				/* The credits stay in view behind a long type. */
				:global(.type > span) {
					overflow: hidden;
					text-overflow: ellipsis;
				}
			}
		}
	}

	/* The title gets the room of the professors, however wide the window is. */
	.courses.untaught {
		--prof: ;

		:global(.prof) {
			display: none;
		}
	}
</style>
