<script lang="ts">
	import { Icon } from 'nunui';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { getSettings } from '../settings.svelte.ts';

	interface Props extends Omit<HTMLInputAttributes, 'value'> {
		value?: string;
		label: string;
		/** The input, e.g. to focus it again after adding a course. */
		input?: HTMLInputElement;
	}

	let { value = $bindable(''), label, input = $bindable(), ...rest }: Props = $props();

	const settings = getSettings();

	function clear() {
		value = '';
		input?.focus();
	}
</script>

<label>
	<Icon icon="search" size={21} />
	<input type="search" autocomplete="off" enterkeyhint="search" aria-label={label} bind:value bind:this={input} {...rest} />
	{#if value}
		<button type="button" class="icon-button" aria-label={settings.messages.CLEAR_SEARCH} onclick={clear}>
			<Icon icon="close" size={18} />
		</button>
	{/if}
</label>

<style>
	label {
		box-sizing: border-box;
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 9px;
		height: 46px;
		padding: 0 6px 0 16px;
		border-radius: 23px;
		background: var(--fill);
		color: var(--text-muted);

		&:focus-within {
			outline: 2px solid var(--primary);
			outline-offset: 2px;
		}
	}

	input {
		flex: 1;
		min-width: 0;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--text);
		/* Below 16px, iOS zooms the page when the field is focused. */
		font-size: 16px;
		font-weight: 500;

		&::placeholder {
			color: var(--text-muted);
		}

		&::-webkit-search-cancel-button {
			display: none;
		}
	}

	button {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		padding: 0;
		border-radius: 50%;
	}

	@media (min-width: 1100px) {
		label {
			height: 44px;
		}

		input {
			font-size: 15.5px;
		}

		button {
			width: 32px;
			height: 32px;
		}
	}
</style>
