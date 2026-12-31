<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Paper } from 'nunui';

	interface Props {
		label: string;
		/** The button that opened this. A popover sits next to it, and it gets the focus back. */
		anchor: HTMLElement;
		/** Gets the focus when the button is gone. */
		next?: () => HTMLElement | null;
		/** Show a bottom sheet instead of a popover. */
		mobile?: boolean;
		onclose: () => void;
		children: Snippet<[close: () => void]>;
	}

	let { label, anchor, next, mobile = false, onclose, children }: Props = $props();

	let open = $state(true);
	let body = $state<HTMLDivElement>();
	// The popover belongs to a place on the page, which stays right while the page scrolls.
	// svelte-ignore state_referenced_locally
	const box = anchor.getBoundingClientRect();
	const place = `left:${box.left + scrollX}px;top:${box.top + scrollY}px;width:${box.width}px;height:${box.height}px`;

	const close = () => (open = false);

	$effect(() => {
		if (open) return;
		// After the closing animation.
		const timer = setTimeout(onclose, 200);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		if (!body) return;
		const content = body;
		content.focus({ preventScroll: true });
		return () => {
			const focused = document.activeElement;
			if (focused !== document.body && !content.contains(focused)) return;
			const opener = anchor;
			const fallback = next;
			opener.focus({ preventScroll: true });
			// A course can take its button with it when it is added, changed or removed. A block is inert while it fades out.
			setTimeout(() => {
				if (!opener.isConnected || opener.inert) fallback?.()?.focus({ preventScroll: true });
			});
		};
	});

	function handleKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
		} else if (event.key === 'Tab') {
			const stops = [...(body?.querySelectorAll<HTMLElement>('a, button:not([tabindex="-1"], :disabled), input, [tabindex="0"]') ?? [])];
			const last = stops.length - 1;
			const at = stops.indexOf(document.activeElement as HTMLElement);
			if (event.shiftKey ? at > 0 : at < last) return;
			event.preventDefault();
			stops[event.shiftKey ? last : 0]?.focus();
		}
	}
</script>

<!-- Paper opens next to its parent. It moves what it shows to the end of the body, so nothing but
     an empty box is ever inert here. -->
<div class="anchor" style={place} inert>
	<Paper
		bl
		remap
		block
		dense
		{mobile}
		bind:show={open}
		automove={{ threshold: { vertical: 400, horizontal: 290 }, ratio: 1 }}
		role="dialog"
		aria-modal={mobile}
		aria-label={label}
		class={mobile ? 'course-sheet' : undefined}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="body" tabindex="-1" bind:this={body} onkeydown={handleKey}>
			{@render children(close)}
		</div>
	</Paper>
</div>

<style>
	.anchor {
		position: absolute;
		pointer-events: none;
	}

	/* The page behind an open sheet stays where it is. */
	:global(html:has(> body > .course-sheet:not(.hide))) {
		overflow: hidden;
	}

	.body {
		outline: 0;
	}
</style>
