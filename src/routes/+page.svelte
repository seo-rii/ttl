<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, IconButton } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Card from '#lib/components/Card.svelte';
	import SemesterPicker from '#lib/components/SemesterPicker.svelte';
	import LectureList from '#lib/components/catalog/LectureList.svelte';
	import TimeTable from '#lib/components/timetable/TimeTable.svelte';
	import { getSettings, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import semesters from '#lib/core/semesters.json';
	import { decodeShare } from '#lib/core/links.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type View = 'shared' | 'table' | 'list';
	const VIEW_TABS: Record<View, { icon: string; label: MessageKey }> = {
		shared: { icon: 'share', label: 'SHARED_TABLE' },
		table: { icon: 'table', label: 'TABLE' },
		list: { icon: 'list', label: 'LECTURE_LIST' }
	};

	const settings = getSettings();
	// Seeded with the catalog the load function fetched on the server (or at prerender time).
	// svelte-ignore state_referenced_locally
	const planner = setPlanner(new Planner(settings, data));

	let innerWidth = $state<number>();
	let chosenView = $state<View | null>(null);
	/** The share link's hash never reaches the server, so it is read after hydration. */
	let hash = $state('');

	let l = $derived(settings.messages);
	let shared = $derived.by(() => {
		const identities = decodeShare(hash);
		return identities && planner.resolve(identities);
	});
	let mobile = $derived(innerWidth !== undefined && innerWidth < (shared ? 1300 : 1100));
	let width = $derived(shared ? 520 : 620);
	/** On narrow screens only one pane is shown at a time. */
	let views = $derived<View[]>(shared ? ['shared', 'table', 'list'] : ['table', 'list']);
	let view = $derived(chosenView && views.includes(chosenView) ? chosenView : views[0]);

	$effect(() => {
		hash = page.url.hash;
	});

	// A prerendered page always shows the default semester; honour `?semester=` once after hydration.
	onMount(() => {
		const requested = new URL(location.href).searchParams.get('semester');
		if (requested && semesters.selectable.includes(requested)) planner.selectSemester(requested);
	});

	// Keep the semester in the URL so reloading or sharing the address renders it on the server.
	$effect(() => {
		const url = new URL(location.href);
		const current = url.searchParams.get('semester');
		const wanted = planner.semester === semesters.default ? null : planner.semester;
		if (current === wanted) return;
		if (wanted) url.searchParams.set('semester', wanted);
		else url.searchParams.delete('semester');
		goto(url, { state: page.state, shallow: true, replace: true, reset: false });
	});

	// Picking a time slot or opening a course history jumps to the list.
	$effect(() => {
		if (planner.slot || planner.history) chosenView = 'list';
	});

	function applyShared() {
		if (!shared) return;
		planner.replace(shared);
		goto('#');
	}
</script>

<svelte:window bind:innerWidth />
{#if planner.catalog && planner.status === 'ready'}
	{@const catalog = planner.catalog}
	<main>
		<AppHeader version={catalog.version} compact={mobile} />
		<article class:mobile>
			{#if shared && (!mobile || view === 'shared')}
				<div class="pane" style:width="{width}px">
					<TimeTable shared lectures={shared} {mobile} onapply={applyShared} />
				</div>
			{/if}
			{#if !mobile || view === 'table'}
				<div class="pane" style:width="{width}px">
					<TimeTable lectures={planner.selected} {mobile} />
				</div>
			{/if}
			{#if !mobile || view === 'list'}
				<div class="pane list">
					<section>
						<SemesterPicker semesters={semesters.selectable} />
						<LectureList {mobile} />
					</section>
				</div>
			{/if}
			{#if mobile}
				<nav aria-label={l.VIEWS}>
					{#each views as tab}
						<IconButton
							icon={VIEW_TABS[tab].icon}
							flat
							onclick={() => (chosenView = tab)}
							active={view === tab}
							aria-pressed={view === tab}
							label={l[VIEW_TABS[tab].label]}
						/>
					{/each}
				</nav>
			{/if}
		</article>
	</main>
{:else}
	<main aria-busy={planner.status === 'loading'}>
		{#if planner.catalog}
			<AppHeader version={planner.catalog.version} compact={mobile} />
		{/if}
		<SemesterPicker semesters={semesters.selectable} />
		{#if planner.status === 'error'}
			{@render loadError()}
		{:else}
			<CircularProgress indeterminate aria-hidden="true" />
			<span class="sr-only" role="status">{l.LOADING}</span>
		{/if}
	</main>
{/if}

{#snippet loadError()}
	<div role="alert">
		<Card tone="secondary" class="load-error">
			<span>{l.LOAD_FAILED}</span>
			<Button small onclick={() => planner.retry()}>{l.RETRY}</Button>
		</Card>
	</div>
{/snippet}

<style>
	main {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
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

	:global(.load-error) {
		display: flex;
		align-items: center;
		gap: 12px;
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
