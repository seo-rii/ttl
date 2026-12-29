<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Icon } from 'nunui';
	import { lightStyle } from '#schools/colours.ts';
	import Dropdown from './Dropdown.svelte';
	import { getSchool } from '../school.ts';
	import { getSettings } from '../settings.svelte.ts';

	interface Props {
		/** The planner leads to that of the other university, if it has one. */
		planner?: boolean;
		/** The name on the button. */
		children: Snippet;
	}

	let { planner = false, children }: Props = $props();

	/** Leads to the page that shows all of them; see `core/start.ts`. */
	const ALL = '?all';

	const school = getSchool();
	const settings = getSettings();
	const wide = new MediaQuery('(min-width: 1100px)', true);
	let l = $derived(settings.messages);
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
	face={children}
	{options}
	value={school.id}
	sheet={!wide.current}
	minWidth="248px"
	maxHeight="min(78dvh, 640px)"
	onselect={(id) => open(String(id))}
>
	{#snippet option({ value, label }, { selected })}
		{@const entry = schools.find(({ id }) => id === value)}
		<span class="option" class:all={!entry}>
			{#if entry}<i class="tinted" style={lightStyle(entry.colours)}></i>{:else}<Icon icon="apps" size={18} />{/if}
			<span class="name">{label}</span>
			{#if selected}<Icon icon="check" size={20} />{:else if entry}<span class="id">{entry.id}</span>{/if}
		</span>
	{/snippet}
</Dropdown>

<style>
	.option {
		display: grid;
		grid-template-columns: 18px minmax(0, 1fr) auto;
		align-items: center;
		gap: 11px;
		/* As high with the mark of the chosen one as without. */
		min-height: 22px;
		white-space: nowrap;
	}

	i {
		justify-self: center;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--mark);
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.id {
		font-size: 13px;
		font-weight: 450;
		color: var(--text-muted);
	}

	.all {
		font-weight: 500;
		color: var(--text-muted);
	}
</style>
