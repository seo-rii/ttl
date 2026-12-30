<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Dropdown from '#lib/components/Dropdown.svelte';
	import Silk from '#lib/components/Silk.svelte';
	import LectureList from '#lib/components/catalog/LectureList.svelte';
	import ExamTime from '#lib/components/timetable/ExamTime.svelte';
	import LectureDetails from '#lib/components/timetable/LectureDetails.svelte';
	import TimeTable, { type Heights, type OtherTable } from '#lib/components/timetable/TimeTable.svelte';
	import { getSchool } from '#lib/school.ts';
	import { getSettings, termName, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import { counterparts, diffCourses, differs, type Highlight } from '#lib/core/lectures.ts';
	import { decodeShare, semesterUrl } from '#lib/core/links.ts';
	import type { TableInfo } from '#lib/core/tables.ts';
	import type { Lecture } from '#lib/core/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type View = 'other' | 'table' | 'list';
	const VIEW_TABS: Record<View | 'shared', { icon: string; label: MessageKey; name: MessageKey }> = {
		shared: { icon: 'share', label: 'SHARED', name: 'SHARED_TABLE' },
		other: { icon: 'compare_arrows', label: 'COMPARE', name: 'COMPARED_TABLE' },
		table: { icon: 'view_week', label: 'TABLE', name: 'TABLE' },
		list: { icon: 'format_list_bulleted', label: 'COURSES', name: 'LECTURE_LIST' }
	};

	const school = getSchool();
	const { semesters } = school;
	const settings = getSettings();
	// Seeded with the catalog the load function fetched on the server (or at prerender time).
	// svelte-ignore state_referenced_locally
	const planner = setPlanner(new Planner(settings, school, { ...data, locale: data.preferences.locale }));

	let innerWidth = $state<number>();
	let chosenView = $state<View | null>(null);
	let address = $derived(page.shallow?.url ?? page.url);
	/** The share link's hash never reaches the server, so it is read after hydration. */
	let hash = $state('');

	let l = $derived(settings.messages);
	let shared = $derived.by(() => {
		const share = decodeShare(hash);
		const lectures = share && planner.status === 'ready' && planner.resolve(share.lectures);
		return lectures && lectures.length ? lectures : null;
	});
	/** The timetable beside the user's current one: the shared one or, without one, another of the user's to compare. */
	let other = $derived.by<{ lectures: Lecture[]; key: string; table: OtherTable } | null>(() => {
		if (shared) {
			return { lectures: shared, key: hash, table: { name: l.SHARED_TABLE, shared: true, onuse: editShared, onclose: closeShared } };
		}
		const compared = planner.tables.find(({ id }) => id === planner.compared);
		return compared ? {
			lectures: planner.lecturesOf(compared.id), key: compared.id,
			table: {
				name: planner.nameOf(compared), shared: false,
				onuse: () => {
					planner.openTable(compared.id);
					returnToOwn();
				},
				onclose: () => {
					planner.compared = null;
					returnToOwn();
				}
			}
		} : null;
	});
	/** How it differs from the current one, unless there is nothing to compare a shared one with. */
	let diff = $derived(other && (!shared || planner.selected.some(({ custom }) => !custom)) ? diffCourses(planner.selected, other.lectures) : null);
	let common = $derived(diff && counterparts(diff));
	let otherKey = $derived(other?.key);
	/** The link that the current timetable was made from. */
	let origin = $derived(planner.tables.find(({ id }) => id === planner.table)?.from);
	/**
	 * Which courses are to stand out. Starts over with another timetable: with the differences, if it is one of the
	 * user's or the one that the current one was made from.
	 */
	let chosenHighlight = $derived.by<Highlight>(() => (otherKey === undefined || (shared && otherKey !== `#${origin}`) ? 'none' : 'different'));
	let highlight = $derived(diff && (chosenHighlight === 'different' ? differs(diff) : common?.size) ? chosenHighlight : 'none');
	/** What is above each week, so that the rows and the hours of both are level. */
	let ownHeights = $state.raw<Heights>();
	let otherHeights = $state.raw<Heights>();
	/** On narrow screens only one pane is shown at a time. */
	let mobile = $derived(innerWidth !== undefined && innerWidth < 1100);
	let views = $derived<View[]>(other ? ['other', 'table', 'list'] : ['table', 'list']);
	let view = $derived(chosenView && views.includes(chosenView) ? chosenView : views[0]);
	/** Every view keeps its own place on the page. */
	const scrolled: Partial<Record<View, number>> = {};

	// Read the semester and its share together, including shallow and history navigation.
	$effect(() => {
		const named = address.searchParams.get('semester');
		const requested = decodeShare(address.hash, named)?.semester ?? named ?? semesters.default;
		const valid = semesters.selectable.includes(requested);
		planner.selectSemester(valid ? requested : semesters.default);
		hash = valid ? address.hash : '';
	});

	/** SvelteKit misses the way back from a link that was pasted over this one, as only the hash differs. */
	function readAddress() {
		if (location.pathname === address.pathname) address = new URL(location.href);
	}

	// A share link ends a comparison, which does not come back with the link closed.
	$effect(() => {
		if (shared) planner.compared = null;
	});

	function selectSemester(semester: string) {
		if (semester === planner.semester) return;
		goto(semesterUrl(location.href, semester, semesters.default), { state: page.state, shallow: true, replace: true, reset: false });
	}

	async function show(next: View) {
		if (next === view) return;
		scrolled[view] = scrollY;
		chosenView = next;
		await tick();
		scrollTo({ top: scrolled[next] ?? 0, behavior: 'instant' });
	}

	// Picking a time slot or opening a course history jumps to the list.
	$effect(() => {
		if (planner.slot || planner.history) {
			chosenView = 'list';
			if (mobile) scrollTo({ top: 0, behavior: 'instant' });
		}
	});

	/** The keyboard was in the timetable that is gone. It goes on in the user's own. */
	async function returnToOwn() {
		await tick();
		if (document.activeElement === document.body) document.getElementById('timetable')?.focus({ preventScroll: true });
	}

	async function closeShared() {
		await goto(semesterUrl(location.href, planner.semester, semesters.default), { shallow: true, reset: false });
		returnToOwn();
	}

	/** Shares stay as they are: whoever edits one goes on with a timetable of their own. */
	function editShared() {
		const share = decodeShare(hash);
		if (!share) return;
		const { href } = location;
		planner.adopt(share.lectures, hash.replace(/^#/, ''), () => goto(href, { shallow: true, reset: false }));
		closeShared();
	}

	/** Puts another of the user's timetables beside the current one or, for this one itself, the shared one that it was made from. */
	async function compare({ id, from }: TableInfo) {
		const url = semesterUrl(location.href, planner.semester, semesters.default);
		if (id !== planner.table) planner.compared = id;
		else if (from) url.hash = from;
		if (url.href !== location.href) await goto(url, { shallow: true, reset: false });
		await tick();
		await show('other');
		document.getElementById('other-timetable')?.focus({ preventScroll: true });
	}
</script>

<svelte:head>
	<title>{school.title[settings.locale]}</title>
</svelte:head>

<svelte:window bind:innerWidth onhashchange={readAddress} />

<div class="page" data-view={view}>
	<div class="light"><Silk /></div>
	<AppHeader page="timetable" version={planner.catalog?.version} />
	{#if planner.catalog && planner.status !== 'error'}
		{@const refreshing = planner.status === 'loading'}
		{#if refreshing}<span class="sr-only" role="status">{l.LOADING}</span>{/if}
		<main class:paired={other} aria-busy={refreshing}>
			{#if other}
				<div class="pane other-table">
					<TimeTable
						lectures={other.lectures}
						other={other.table}
						{mobile}
						{diff}
						{common}
						bind:highlight={() => highlight, (chosen) => (chosenHighlight = chosen)}
						bind:heights={otherHeights}
						beside={mobile ? null : ownHeights}
					/>
				</div>
			{/if}
			<div class="pane table">
				<TimeTable
					lectures={planner.selected}
					{mobile}
					diff={mobile ? null : diff}
					common={mobile ? null : common}
					highlight={mobile ? 'none' : highlight}
					bind:heights={ownHeights}
					beside={other && !mobile ? otherHeights : null}
					compact={mobile && view === 'list'}
					semesters={semesters.selectable}
					onsemester={selectSemester}
					oncompare={compare}
				/>
			</div>
			<!-- Keep the user's search and page when switching views. -->
			<section class="pane list" aria-label={l.LECTURE_LIST} inert={refreshing}>
				{#key planner.catalog.semester}
					<LectureList {mobile} />
				{/key}
			</section>
		</main>
		{#if mobile || innerWidth === undefined}
			<nav class="glass views" aria-label={l.VIEWS} style:--count={views.length} style:--index={views.indexOf(view)}>
				{#each views as tab (tab)}
					{@const { icon, label, name } = VIEW_TABS[tab === 'other' && shared ? 'shared' : tab]}
					<button type="button" aria-label={l[name]} aria-pressed={view === tab} onclick={() => show(tab)}>
						<Icon {icon} size={21} />
						{l[label]}
					</button>
				{/each}
			</nav>
		{/if}
		{#if planner.details}
			{@const details = planner.details}
			{#key details}
			{@const { lecture, anchor, exam, index = 0 } = details}
				{@const onclose = () => planner.details === details && (planner.details = null)}
				{#if exam}
				<ExamTime {lecture} {exam} {index} {anchor} {mobile} {onclose} />
				{:else}
					<LectureDetails {lecture} {anchor} {mobile} {common} both={shared ? l.COMMON : l.BOTH_TABLES} {onclose} />
				{/if}
			{/key}
		{/if}
	{:else}
		<main class="notice" aria-busy={planner.status === 'loading'}>
			{#if planner.status === 'error'}
				<p role="alert">{l.LOAD_FAILED}</p>
				<Dropdown
					name={l.CHOOSE_SEMESTER}
					options={semesters.selectable.map((value) => {
						const [year, term] = value.split('_');
						return { value, label: `${year} ${termName(Number(term), l)}` };
					})}
					value={planner.semester}
					onselect={(value) => selectSemester(String(value))}
				/>
				<Button onclick={() => planner.retry()}>{l.RETRY}</Button>
			{:else}
				<CircularProgress indeterminate aria-hidden="true" />
				<span class="sr-only" role="status">{l.LOADING}</span>
			{/if}
		</main>
	{/if}
</div>

<style>
	/* Phones first: one pane at a time on a sheet over the silk. The server has no viewport width,
	   so CSS alone chooses what is visible before hydration, although both panes are in the HTML. */
	.page {
		position: relative;
		box-sizing: border-box;
		min-height: 100dvh;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
		display: flex;
		flex-direction: column;
		align-items: center;
		letter-spacing: -0.015em;
		/* The head changes its height between views, which must not move a remembered place. */
		overflow-anchor: none;
	}

	.light {
		position: absolute;
		inset: 0 0 auto;
		height: calc(250px + env(safe-area-inset-top));
		overflow: hidden;
	}

	main {
		position: relative;
		flex: 1;
		width: 100%;
		display: flex;
		flex-direction: column;
	}

	.table {
		display: contents;
	}

	[data-view='other'] .table,
	[data-view='other'] .list,
	[data-view='table'] .other-table,
	[data-view='table'] .list,
	[data-view='list'] .other-table {
		display: none;
	}

	.list {
		container-type: inline-size;
		position: relative;
		flex: 1;
		box-sizing: border-box;
		padding: 0 12px calc(104px + env(safe-area-inset-bottom));
		border-radius: 26px 26px 0 0;
		background: var(--list-page);
		/* The search field that stays on top has a background of its own, which must keep these corners. */
		overflow: clip;
	}

	main[aria-busy='true'] > * {
		opacity: 0.6;
		transition: opacity var(--fade);
	}

	.views {
		--shadow: 0 8px 28px #1a1c2b26;
		position: fixed;
		z-index: 5;
		bottom: calc(22px + env(safe-area-inset-bottom));
		left: 50%;
		translate: -50%;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: repeat(var(--count), 1fr);
		width: min(var(--tab, 104px) * var(--count), 100vw - 24px);
		height: 58px;
		padding: 4px;
		border-radius: 29px;
		box-shadow: inset 0 0 0 1px var(--glass-rim), 0 0 0 1px var(--line), var(--shadow);

		&:lang(en) {
			--tab: 122px;
		}

		&::before {
			content: '';
			position: absolute;
			inset: 4px auto 4px 4px;
			width: calc((100% - 8px) / var(--count));
			border-radius: 25px;
			background: var(--primary-soft);
			transform: translateX(calc(100% * var(--index)));
			transition: transform var(--move);
		}

		button {
			position: relative;
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 6px;
			padding: 0;
			border: 0;
			border-radius: 25px;
			background: transparent;
			color: var(--text-muted);
			font-size: 14.5px;
			font-weight: 650;
			white-space: nowrap;
			cursor: pointer;
			transition: color var(--fade);

			&[aria-pressed='true'] {
				color: var(--primary);
			}
		}
	}

	/* Notices rise from above the tabs. */
	@media (max-width: 1099.98px) {
		:global(html:root:has(nav.views)) {
			--snackbar-offset: calc(92px + env(safe-area-inset-bottom));
		}
	}

	.notice {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 14px;
		text-align: center;
		min-height: 50dvh;

		p {
			margin: 0;
			font-size: 17px;
			font-weight: 600;
		}
	}

	@media (min-width: 1100px) {
		.light,
		.views {
			display: none;
		}

		main:not(.notice) {
			box-sizing: border-box;
			max-width: var(--page-width);
			flex: none;
			flex-flow: row wrap;
			align-items: stretch;
			gap: 16px;
			padding: 6px 32px 32px;
		}

		.page .table,
		.page .other-table {
			display: contents;
		}

		.page .list {
			display: block;
			flex: 1.7 1 var(--list-basis, 540px);
			min-width: 0;
			padding: 14px 12px 8px;
			border-radius: 28px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);
			overflow: visible;
		}

		/* Two timetables fit side by side; the list goes below them if it has to. */
		.paired {
			--table-basis: 380px;
			--list-basis: 580px;
		}
	}
</style>
