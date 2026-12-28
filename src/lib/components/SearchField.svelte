<script lang="ts">
	import { Icon } from 'nunui';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { getSettings } from '../settings.svelte.ts';

	interface Props extends Omit<HTMLInputAttributes, 'value'> {
		value?: string;
		label: string;
		/** Moves up above the text once there is any, like the label of the other fields. */
		placeholder?: string;
		/** The input, e.g. to focus it again after adding a course. */
		input?: HTMLInputElement;
	}

	let { value = $bindable(''), label, placeholder, input = $bindable(), ...rest }: Props = $props();

	const settings = getSettings();

	function clear() {
		value = '';
		input?.focus();
	}
</script>

<label>
	<Icon icon="search" size={21} />
	<div>
		<input
			type="search"
			autocomplete="off"
			enterkeyhint="search"
			aria-label={label}
			aria-placeholder={placeholder}
			placeholder="&nbsp;"
			bind:value
			bind:this={input}
			{...rest}
		/>
		<span aria-hidden="true">{placeholder}</span>
	</div>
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
		height: 50px;
		padding: 0 7px 0 17px;
		border-radius: 25px;
		background: var(--fill);
		color: var(--text-muted);

		&:focus-within {
			outline: 2px solid var(--primary);
			outline-offset: 2px;
		}
	}

	div {
		position: relative;
		flex: 1;
		min-width: 0;
		height: 100%;
		font-size: 16px;
	}

	span {
		position: absolute;
		top: calc(50% - 0.6em);
		left: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
		line-height: 1.2;
		pointer-events: none;
		transform-origin: 0 0;
		transition: transform 200ms ease;

		input:is(:focus, :not(:placeholder-shown)) ~ & {
			transform: translateY(-0.54em) scale(0.72);
		}
	}

	input {
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: 15px 0 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--text);
		/* Below 16px, iOS zooms the page when the field is focused. */
		font-size: inherit;
		font-weight: 500;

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
			height: 48px;
		}

		div {
			font-size: 15.5px;
		}

		button {
			width: 32px;
			height: 32px;
		}
	}
</style>
