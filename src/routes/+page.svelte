<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, CircularProgress, IconButton } from 'nunui';
	import Card from '#lib/Card.svelte';
	import LectureList from '#lib/LectureList.svelte';
	import TimeTable from '#lib/TimeTable.svelte';
	import { messages, settings, termName, type MessageKey } from '#lib/settings.svelte.ts';
	import { Planner, setPlanner } from '#lib/state/planner.svelte.ts';
	import semesters from '#lib/core/semesters.json';
	import { parseTermKey } from '#lib/core/terms.ts';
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
						<div class="terms" role="group" aria-label={l.SEMESTER}>
							{#each semesters.selectable as value}
								{@const active = value === planner.semester}
								{@const option = parseTermKey(value)}
								<Button small outlined={!active} aria-pressed={active} onclick={() => planner.selectSemester(value)}>
									{option.year}
									{termName(option.term, l)}
								</Button>
							{/each}
						</div>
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
