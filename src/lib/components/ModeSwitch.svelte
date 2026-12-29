<script lang="ts" generics="Mode extends string">
	interface Props {
		label: string;
		/** `name` says in full what the short label stands for. */
		modes: { key: Mode; label: string; name: string; disabled?: boolean }[];
		value: Mode;
		/** Lies over the map, where it needs a surface of its own under the track. */
		over?: boolean;
	}

	let { label, modes, value = $bindable(), over = false }: Props = $props();

	let position = $derived(modes.findIndex(({ key }) => key === value));
</script>

<div class="switch" class:over role="group" aria-label={label} style:--count={modes.length} style:--position={position}>
	<span aria-hidden="true"></span>
	{#each modes as { key, label, name, disabled } (key)}
		<button type="button" aria-label={name} aria-pressed={key === value} {disabled} onclick={() => (value = key)}>{label}</button>
	{/each}
</div>

<style>
	.switch {
		position: relative;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
		height: 42px;
		padding: 3px;
		border-radius: 21px;
		background: linear-gradient(var(--switch-track, var(--fill)) 0 0);
		transition: background-color var(--fade);

		&.over {
			background-color: var(--glass);
			backdrop-filter: var(--glass-blur);
		}
	}

	span {
		position: absolute;
		inset-block: 3px;
		left: 3px;
		width: calc((100% - 6px) / var(--count));
		border-radius: 18px;
		background: var(--switch-thumb, var(--thumb));
		transform: translateX(calc(var(--position) * 100%));
		transition: transform var(--move);
	}

	button {
		position: relative;
		padding: 0;
		border: 0;
		border-radius: 18px;
		background: transparent;
		color: var(--switch-muted, var(--text-muted));
		font-size: 14.5px;
		font-weight: 600;
		letter-spacing: -0.03em;
		cursor: pointer;
		transition: color var(--fade);

		&[aria-pressed='true'] {
			color: var(--switch-text, var(--text));
		}

		&:disabled {
			font-weight: 450;
			cursor: default;
		}
	}

	@media (min-width: 1100px) {
		.switch {
			width: var(--switch-width, calc(var(--count) * 65px + 6px));
			height: 40px;
		}
	}
</style>
