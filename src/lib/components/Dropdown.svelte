<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Icon, Paper, SelectBody, type SelectOption } from 'nunui';
	import { getSettings } from '../settings.svelte.ts';
	import { fill } from '../string/fill.ts';

	interface Props {
		/** What is being chosen, for assistive technology. */
		name: string;
		options?: SelectOption[];
		value?: SelectOption['value'];
		/** Text on the button, when it is not the chosen option's own label. */
		label?: string;
		/** `pill` for filters, `quiet` for a heading that opens a menu and takes its parent's font. */
		look?: 'pill' | 'quiet';
		/** Show only this icon on the button. `name` then says what it opens. */
		icon?: string;
		/** The filter is in use. */
		active?: boolean;
		/** Line the menu up with the button's right edge. */
		end?: boolean;
		/** Open as a bottom sheet, for long lists on phones. */
		sheet?: boolean;
		search?: boolean;
		searchPlaceholder?: string;
		noResultText?: string;
		minWidth?: string;
		onselect?: (value: SelectOption['value']) => void;
		/** Replaces the option list. Call `close` when something was chosen. */
		children?: Snippet<[close: () => void]>;
	}

	let {
		name,
		options = [],
		value = $bindable(null),
		label,
		look = 'pill',
		icon,
		active = false,
		end = false,
		sheet = false,
		search = false,
		searchPlaceholder,
		noResultText,
		minWidth = '196px',
		onselect,
		children
	}: Props = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let open = $state(false);
	let button = $state<HTMLButtonElement>();
	let body = $state<HTMLDivElement>();
	let text = $derived(label ?? String(options.find((option) => option.value === value)?.label ?? ''));

	const close = () => (open = false);

	// The menu is moved to the end of the body, so focus has to be led in and back by hand.
	$effect(() => {
		if (!open || !body) return;
		const content = body;
		if (children) {
			(content.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"]')
				?? content.querySelector<HTMLElement>('button:not(:disabled), input, a'))?.focus({ preventScroll: true });
		}
		return () => {
			const focused = document.activeElement;
			if (focused === document.body || content.contains(focused)) button?.focus({ preventScroll: true });
		};
	});

	function openWithArrow(event: KeyboardEvent) {
		if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
		event.preventDefault();
		open = true;
	}

	function leave(event: KeyboardEvent) {
		if (event.defaultPrevented) return;
		if (event.key === 'Tab') {
			const stops = body?.querySelectorAll<HTMLElement>('button:not(:disabled, [tabindex="-1"]), input, a, [tabindex="0"]') ?? [];
			// Only the ends of the menu lead out of it.
			if (stops.length && document.activeElement !== stops[event.shiftKey ? 0 : stops.length - 1]) return;
		} else if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		close();
	}
</script>

<Paper bl={!end} br={end} remap dense mobile={sheet} bind:show={open} automove={{ threshold: { vertical: 220, horizontal: 230 }, ratio: 1 }}>
	{#snippet target()}
		<button
			type="button"
			class={look === 'pill' ? 'press pill' : 'quiet-button quiet'}
			class:active
			class:round={icon}
			title={icon && name}
			aria-label={text ? fill(l.CURRENT_CHOICE, { name, value: text }) : name}
			aria-haspopup={children ? 'dialog' : 'listbox'}
			aria-expanded={open}
			onkeydown={openWithArrow}
			bind:this={button}
		>
			{#if icon}
				<Icon {icon} size={look === 'pill' ? 20 : 23} />
			{:else}
				<span class="text">{text}</span>
				<span class="arrow"><Icon icon="keyboard_arrow_down" size={look === 'pill' ? 18 : 20} /></span>
			{/if}
		</button>
	{/snippet}

	<div class="body" class:sheet class:search role="presentation" bind:this={body} onkeydown={leave}>
		{#if children}
			{@render children(close)}
		{:else}
			<SelectBody
				bind:value
				{options}
				{search}
				searchPlaceholder={searchPlaceholder ?? l.SEARCH}
				{noResultText}
				ariaLabel={name}
				minWidth={sheet ? '0' : minWidth}
				maxHeight="min(60dvh, 400px)"
				{open}
				onselect={(option) => {
					onselect?.(option.value);
					close();
				}}
				onclose={close}
			/>
		{/if}
	</div>
</Paper>

<style>
	button {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 3px;
		max-width: 100%;
		white-space: nowrap;
	}

	.pill {
		height: 40px;
		padding: 0 9px 0 13px;
		border-radius: 20px;
		background: var(--fill);
		font-size: 14px;
		font-weight: 500;

		&:hover {
			background: var(--fill-strong);
		}

		&.active {
			background: var(--primary-soft);
			color: var(--primary);
		}
	}

	.quiet {
		height: 44px;
		padding: 0 8px 0 10px;
		border-radius: 13px;
	}

	.round {
		display: grid;
		place-items: center;
		width: 40px;
		padding: 0;

		&.quiet {
			width: 44px;
			border-radius: 50%;
		}
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.arrow {
		display: grid;
		transition: transform var(--move-fast);

		[aria-expanded='true'] > & {
			transform: rotate(180deg);
		}
	}

	.pill .arrow {
		opacity: 0.6;
	}

	.body {
		font-size: 15px;
		letter-spacing: -0.015em;
	}

	.sheet {
		padding: 0 12px 14px;
		font-size: 16px;
	}

	/* The search has one line: its label works like a placeholder instead of moving up. */
	.body.search {
		:global(main input) {
			padding: 0.8em 1em;
		}

		:global(main label),
		:global(main input:focus ~ label) {
			transform: translate(0.8em, 0.72em);
		}

		:global(main input:not(:placeholder-shown) ~ label) {
			opacity: 0;
		}
	}

	@media (min-width: 1100px) {
		.pill {
			height: 32px;
			border-radius: 16px;
		}

		.quiet:not(.round) {
			height: 40px;
		}

		.pill.round {
			width: 32px;
		}
	}
</style>
