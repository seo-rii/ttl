<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Input } from 'nunui';
	import { canCopyImages } from './share.ts';
	import { getSettings } from '../../settings.svelte.ts';

	/** Saves the image, or copies it, with the optional name in its title. */
	let { onsave }: { onsave: (name: string, copy: boolean) => void } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let name = $state('');
	let naming = $state(false);
	let body: HTMLDivElement;

	async function askName() {
		naming = true;
		await tick();
		body.querySelector('input')?.focus({ preventScroll: true });
	}
</script>

<div class="save" bind:this={body}>
	<h2>{l.SAVE_IMG}</h2>
	{#if naming}
		<Input bind:value={name} placeholder={l.NAME} block onsubmit={() => onsave(name, false)} />
	{:else}
		<button type="button" class="press name" onclick={askName}><Icon icon="edit" size={18} />{l.SET_NAME}</button>
	{/if}
	<div class="actions">
		{#if canCopyImages()}
			<button type="button" class="press copy" onclick={() => onsave(name, true)}><Icon icon="content_copy" size={18} />{l.COPY}</button>
		{/if}
		<Button full onclick={() => onsave(name, false)}>{l.SAVE}</Button>
	</div>
</div>

<style>
	.save {
		box-sizing: border-box;
		display: grid;
		width: 264px;
		min-width: 100%;
		padding: 12px;
	}

	h2 {
		margin: 0 0 6px;
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	.press {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 15px;
	}

	.name {
		justify-self: start;
		min-height: 40px;
		padding: 0 8px 0 0;
		font-weight: 550;
		color: var(--text-soft);
	}

	.actions {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 8px;
		margin-top: 8px;

		> :global(button) {
			min-height: 44px;
			font-size: 15px;
			font-weight: 600;
		}
	}

	.copy {
		justify-content: center;
		border-radius: var(--button-radius);
		background: var(--fill);
		color: var(--text);
	}
</style>
