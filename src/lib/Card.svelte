<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	interface Props extends HTMLAttributes<HTMLDivElement> {
		children: Snippet;
		tone?: 'primary' | 'secondary' | 'outlined';
	}

	let { children, tone = 'outlined', class: className = '', ...rest }: Props = $props();
</script>

<div class="card {tone} {className}" {...rest}>
	{@render children()}
</div>

<style>
	.card {
		border-radius: 12px;
		padding: 12px 16px;
		margin: 6px 0;
		color: var(--on-surface);
	}

	.primary {
		background: var(--primary-light2);
	}

	.secondary {
		background: var(--secondary-light2);
	}

	.outlined {
		border: 1px solid var(--primary-light5);
	}
</style>
