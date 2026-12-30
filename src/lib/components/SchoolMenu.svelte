<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Icon } from 'nunui';
	import Dropdown from './Dropdown.svelte';
	import { getSchool } from '../school.ts';
	import { getSettings } from '../settings.svelte.ts';

	interface Props {
		/** The planner leads to that of the other university, if it has one. */
		planner?: boolean;
	}

	let { planner = false }: Props = $props();

	/** Leads to the page that shows all of them; see `core/start.ts`. */
	const ALL = '?all';

	const school = getSchool();
	const settings = getSettings();
	const wide = new MediaQuery('(min-width: 1100px)', true);
	let l = $derived(settings.messages);
	let name = $derived(school.name[settings.locale]);
	// Keep compact Korean names intact. Some schools only supply a Korean abbreviation.
	let short = $derived(settings.locale === 'ko'
		? (name.length <= 6 ? name : school.shortName)
		: (/[가-힣]/.test(school.shortName) ? name : school.shortName));
	let schools = $derived(page.data.schools);
	let options = $derived([...schools.map(({ id, name }) => ({ value: id, label: name[settings.locale] })), { value: ALL, label: l.ALL_SCHOOLS }]);

	function open(id: string) {
		if (id === school.id) return;
		const other = schools.find((entry) => entry.id === id);
		goto(other ? `/${id}${planner && other.graduation ? '/plan' : ''}` : `/${ALL}`);
	}
</script>

<Dropdown
	name={l.CHOOSE_SCHOOL}
	look="quiet"
	{options}
	value={school.id}
	sheet={!wide.current}
	minWidth="248px"
	maxHeight="min(78dvh, 640px)"
	onselect={(id) => open(String(id))}
>
	{#snippet face()}
		<span class="current" title={name}>
			<span class="ttl">TTL</span><span class="slash">/</span>
			<span class="name full">{name}</span>
			<span class="name short">{short}</span>
		</span>
	{/snippet}
	{#snippet option({ value, label }, { selected })}
		{@const entry = schools.find(({ id }) => id === value)}
		<span class="option" class:all={!entry}>
			{#if entry}
				<img src={entry.logo} alt="" width="26" height="26" />
			{:else}
				<Icon icon="apps" size={22} />
			{/if}
			<span class="name">{label}</span>
			{#if selected}<Icon icon="check" size={20} />{/if}
		</span>
	{/snippet}
</Dropdown>

<style>
	img {
		display: block;
		flex: none;
		box-sizing: border-box;
		padding: 2px;
		object-fit: contain;
		border-radius: 20%;
		background: #fff;
	}

	.current {
		display: flex;
		align-items: baseline;
	}

	.slash {
		margin-inline: 0.08em;
		font-weight: 350;
		color: var(--ink-soft);
	}

	.short {
		display: none;
	}

	@media (max-width: 439.98px) {
		.full {
			display: none;
		}

		.short {
			display: block;
		}
	}

	.option {
		display: grid;
		grid-template-columns: 26px minmax(0, 1fr) auto;
		align-items: center;
		gap: 11px;
		/* As high with the mark of the chosen one as without. */
		min-height: 26px;
		white-space: nowrap;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.all {
		font-weight: 500;
		color: var(--text-muted);
	}
</style>
