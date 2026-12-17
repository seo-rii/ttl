<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, IconButton } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Card from '#lib/components/Card.svelte';
	import SemesterPicker from '#lib/components/SemesterPicker.svelte';
	import LectureList from '#lib/components/catalog/LectureList.svelte';
	import TimeTable from '#lib/components/timetable/TimeTable.svelte';
	import { messages, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import semesters from '#lib/core/semesters.json';
	import { decodeShare } from '#lib/core/links.ts';

	type View = 'shared' | 'table' | 'list';
	const VIEW_TABS: Record<View, { icon: string; label: MessageKey }> = {
		shared: { icon: 'share', label: 'SHARED_TABLE' },
		table: { icon: 'table', label: 'TABLE' },
		list: { icon: 'list', label: 'LECTURE_LIST' }
	};

	// The semesters are written by the crawler at build time from the catalogs KAIST has published.
	const planner = setPlanner(new Planner(semesters.default));

	let innerWidth = $state<number>();
	let chosenView = $state<View | null>(null);

	let l = $derived(messages());
	let shared = $derived.by(() => {
		const identities = decodeShare(page.url.hash);
		return identities && planner.resolve(identities);
	});
	let mobile = $derived(innerWidth !== undefined && innerWidth < (shared ? 1300 : 1100));
	let width = $derived(shared ? 520 : 620);
	/** On narrow screens only one pane is shown at a time. */
	let views = $derived<View[]>(shared ? ['shared', 'table', 'list'] : ['table', 'list']);
	let view = $derived(chosenView && views.includes(chosenView) ? chosenView : views[0]);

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
{#if planner.catalog}
	{@const catalog = planner.catalog}
	<main>
		<AppHeader version={catalog.version} compact={mobile} />
		{#if planner.status === 'error'}
			{@render loadError()}
		{/if}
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
						<!-- A new semester starts with fresh search and filters. -->
						{#key planner.semester}
							<LectureList {mobile} />
						{/key}
					</section>
				</div>
			{/if}
			{#if mobile}
				<nav aria-label={l.VIEWS}>
					{#each views as tab}
						<IconButton
							icon={VIEW_TABS[tab].icon}
							size={34}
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
{:else if planner.status === 'error'}
	<main>{@render loadError()}</main>
{:else}
	<main aria-busy="true">
		<CircularProgress indeterminate aria-hidden="true" />
		<span class="sr-only" role="status">{l.LOADING}</span>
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
			min-height: 0;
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
			min-height: 0;
			background: var(--surface);
		}

		section {
			position: relative;
			padding: 0 12px 12px 12px;
		}
	}

	article:not(.mobile) .pane.list {
		min-width: 360px;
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
		gap: 12px;
		padding: 12px 0;
		width: 100vw;
		background: var(--primary-light5);
	}
</style>
