<script lang="ts">
	import { Icon } from 'nunui';
	import { tick } from 'svelte';
	import AddCustom from './AddCustom.svelte';
	import SaveImage from './SaveImage.svelte';
	import type { ImageOptions } from './capture.svelte.ts';
	import { getSettings } from '../../settings.svelte.ts';

	interface Props {
		shared: boolean;
		mobile: boolean;
		/** The share link of the timetable. */
		url: string;
		close: () => void;
		oncapture: (options: ImageOptions, copy: boolean) => void;
		onedit: () => void;
	}

	let { shared, mobile, url, close, oncapture, onedit }: Props = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	/** The form that has replaced the menu. */
	let form = $state<'save' | 'custom' | null>(null);
	let body: HTMLDivElement;

	async function show(next: typeof form) {
		form = next;
		await tick();
		body.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
	}
</script>

{#snippet item(icon: string, title: string, onclick: () => void)}
	<button type="button" {onclick}><Icon {icon} size={20} />{title}</button>
{/snippet}

<div bind:this={body}>
	{#if form === 'save'}
		<SaveImage {url} onsave={(options, copy) => { close(); oncapture(options, copy); }} />
	{:else if form === 'custom'}
		<AddCustom onadd={close} />
	{:else}
		<div class="menu">
			{#if mobile || shared}{@render item('image', l.SAVE_IMG, () => show('save'))}{/if}
			{#if shared}
				{@render item('edit', l.EDIT_THIS_TABLE, () => { close(); onedit(); })}
			{:else}
				{@render item('calendar_add_on', l.ADD_CUSTOM, () => show('custom'))}
			{/if}
		</div>
	{/if}
</div>

<style>
	.menu {
		display: grid;
		gap: 2px;
		min-width: 188px;
		padding: 4px;
	}

	button {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 14px 0 12px;
		border: 0;
		border-radius: 16px;
		background: transparent;
		color: inherit;
		font-size: 15px;
		font-weight: 550;
		text-align: start;
		cursor: pointer;
		transition: background-color var(--fade);

		&:hover {
			background: var(--fill-strong);
		}

		:global(.notranslate) {
			color: var(--text-muted);
		}
	}
</style>
