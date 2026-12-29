<script lang="ts">
	import School from './School.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<!-- Nothing of a page is kept for the next university. -->
{#key data.school}
	<School school={data.school}>{@render children()}</School>
{/key}
