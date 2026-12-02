<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, IconButton } from 'nunui';
	import LectureList from '#lib/LectureList.svelte';
	import TimeTable from '#lib/TimeTable.svelte';
	import { messages, settings, termName } from '#lib/settings.svelte.ts';
	import { compete } from '#lib/config.ts';
	import semesters from '#lib/core/semesters.json';
	import { parseTermKey } from '#lib/core/terms.ts';
	import { resolveLectures, toggleLecture } from '#lib/core/lectures.ts';
	import { decodeShare } from '#lib/core/links.ts';
	import { visibleLectures } from '#lib/core/catalog.ts';
	import { timeSegments as computeSegments } from '#lib/core/time.ts';
	import type { Catalog, Lecture } from '#lib/core/types.ts';

	// Written by the crawler at build time from the catalogs KAIST has published.
	const { selectable } = semesters;
	const initial = parseTermKey(semesters.default);
	let year = $state(initial.year);
	let term = $state(initial.term);
	let key = $derived(`${year}_${term}`);

	let catalog = $state.raw<Catalog | null>(null);
	/** The term whose selections are currently loaded; persistence is paused while it is null. */
	let loadedKey = $state<string | null>(null);
	let selected = $state.raw<Lecture[]>([]);
	let favorites = $state.raw<Lecture[]>([]);
	let hover = $state.raw<Lecture | null>(null);
	let detail = $state.raw<Lecture | null>(null);
	let selTime = $state<string | null>(null);
	let innerWidth = $state<number>();
	let menu = $state(0);

	let l = $derived(messages());
	let timeSegments = $derived(catalog ? computeSegments(catalog.data) : []);
	let shared = $derived.by(() => {
		if (!catalog) return null;
		const decoded = decodeShare(page.url.hash);
		return decoded ? resolveLectures(decoded, catalog.data) : null;
	});
	let mobile = $derived(innerWidth !== undefined && innerWidth < (shared ? 1300 : 1100));
	let width = $derived(shared ? 520 : 620);
	let sharedMenu = 0;
	let tableMenu = $derived(shared ? 1 : 0);
	let listMenu = $derived(shared ? 2 : 1);

	function readSaved(storageKey: string): Lecture[] {
		try {
			return JSON.parse(localStorage[storageKey] || '[]');
		} catch {
			return [];
		}
	}

	$effect(() => {
		const current = key;
		const url = `/${settings.locale}/result_${current}.json`;
		let cancelled = false;
		loadedKey = null;
		fetch(url)
			.then((r) => r.json())
			.then((result: Catalog) => {
				if (cancelled) return;
				result.data = visibleLectures(result.data);
				selected = resolveLectures(readSaved(current + 'data'), result.data);
				favorites = resolveLectures(readSaved(current + 'fav'), result.data);
				catalog = result;
				loadedKey = current;
			});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (loadedKey) localStorage[loadedKey + 'data'] = JSON.stringify(selected);
	});
	$effect(() => {
		if (loadedKey) localStorage[loadedKey + 'fav'] = JSON.stringify(favorites);
	});

	// On narrow screens, picking a time slot or a course history jumps to the list.
	$effect(() => {
		if (selTime || detail) menu = listMenu;
	});

	function toggle(lecture: Lecture) {
		selTime = null;
		selected = toggleLecture(selected, lecture);
	}

	function applyShared() {
		if (!shared) return;
		selected = shared;
		goto('#');
	}

	function selectTerm(value: string) {
		({ year, term } = parseTermKey(value));
	}
</script>

<svelte:window bind:innerWidth />
{#if catalog}
	<main>
		<header>
			<div class="brand">
				<h1><span class="prefix">kaist/</span>TTL</h1>
				{#if !mobile}
					<span class="version">{l.DB_VER} : {new Date(catalog.version).toLocaleString()}</span>
				{/if}
			</div>
			<div class="credits">
				made by <a href="https://seorii.page">@seo-rii</a>
				<IconButton
					icon={settings.dark ? 'dark_mode' : 'light_mode'}
					aria-label={l.DARK_MODE}
					aria-pressed={settings.dark}
					onclick={() => (settings.dark = !settings.dark)}
				/>
				<IconButton
					icon="translate"
					aria-label={l.SWITCH_LANGUAGE}
					lang={settings.locale === 'ko' ? 'en' : 'ko'}
					onclick={() => (settings.locale = settings.locale === 'ko' ? 'en' : 'ko')}
				/>
			</div>
		</header>
		<article class:mobile>
			{#if shared && (!mobile || menu === sharedMenu)}
				<div class="pane" style:width="{width}px">
					<TimeTable shared selected={shared} {mobile} timeSegments={[]} onapply={applyShared} {year} {term} {compete} />
				</div>
			{/if}
			{#if !mobile || menu === tableMenu}
				<div class="pane" style:width="{width}px">
					<TimeTable {hover} bind:selected {mobile} {timeSegments} bind:selTime bind:detail {year} {term} {compete} />
				</div>
			{/if}
			{#if !mobile || menu === listMenu}
				<div class="pane list">
					<section>
						<div class="terms" role="group" aria-label={l.SEMESTER}>
							{#each selectable as value}
								{@const active = value === key}
								{@const option = parseTermKey(value)}
								<Button small outlined={!active} aria-pressed={active} onclick={() => selectTerm(value)}>
									{option.year}
									{termName(option.term, l)}
								</Button>
							{/each}
						</div>
						{#key key}
							<LectureList
								list={catalog.data}
								deptMap={catalog.deptMap}
								onchoose={toggle}
								bind:hover
								{selected}
								{mobile}
								{timeSegments}
								bind:selTime
								bind:favorites
								bind:detail
								{year}
								{term}
							/>
						{/key}
					</section>
				</div>
			{/if}
			{#if mobile}
				<nav aria-label={l.VIEWS}>
					{#if shared}
						<IconButton
							icon="share"
							flat
							onclick={() => (menu = sharedMenu)}
							active={menu === sharedMenu}
							aria-pressed={menu === sharedMenu}
							label={l.SHARED_TABLE}
						/>
					{/if}
					<IconButton
						icon="table"
						flat
						onclick={() => (menu = tableMenu)}
						active={menu === tableMenu}
						aria-pressed={menu === tableMenu}
						label={l.TABLE}
					/>
					<IconButton
						icon="list"
						flat
						onclick={() => (menu = listMenu)}
						active={menu === listMenu}
						aria-pressed={menu === listMenu}
						label={l.LECTURE_LIST}
					/>
				</nav>
			{/if}
		</article>
	</main>
{:else}
	<main aria-busy="true">
		<CircularProgress indeterminate aria-hidden="true" />
		<span class="sr-only" role="status">{l.LOADING}</span>
	</main>
{/if}

<style>
	main {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
	}

	header {
		width: 90%;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 12px 0;
		height: 46px;

		a {
			color: var(--on-surface);
		}
	}

	.brand {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	h1 {
		margin: 0;
		font-size: 2.4em;
		font-weight: inherit;
	}

	.prefix {
		font-size: 0.7em;
	}

	.version {
		font-size: 1rem;
	}

	.credits {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	article {
		width: 90%;
		height: calc(90% - 40px);
		position: relative;
		display: flex;
		flex-direction: row;
		justify-content: center;
		align-items: center;

		&.mobile {
			flex-direction: column;
			flex: 1;
		}
	}

	.pane {
		height: 100%;
		position: relative;
		margin: 12px;
		overflow-y: auto;
		max-width: 100%;
		border-radius: 12px;

		&.list {
			flex: 1;
			min-height: 400px;
			background: var(--surface);
		}

		section {
			position: relative;
			padding: 0 12px 12px 12px;
		}
	}

	.terms {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 10px 0 -2px 0;
	}

	nav {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 12px 0;
		width: 100vw;
		background: var(--primary-light5);
	}
</style>
