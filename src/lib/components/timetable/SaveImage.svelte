<script lang="ts">
	import { Button, Input } from 'nunui';
	import { getSettings } from '../../settings.svelte.ts';

	let { onsave }: { onsave: (name: string) => void } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let name = $state('');
</script>

<div class="save">
	<h2>{l.SAVE_IMG}</h2>
	<p>{l.ASK_NAME_OPT}</p>
	<Input bind:value={name} placeholder={l.NAME} block onsubmit={() => onsave(name)} />
	<Button full onclick={() => onsave(name)}>{l.SAVE}</Button>
</div>

<style>
	.save {
		box-sizing: border-box;
		display: grid;
		width: 264px;
		min-width: 100%;
		padding: 12px;
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.03em;
	}

	p {
		padding: 3px 0 12px;
		font-size: 14px;
		color: var(--text-muted);
	}

	.save > :global(button) {
		min-height: 44px;
		margin-top: 10px;
	}
</style>
