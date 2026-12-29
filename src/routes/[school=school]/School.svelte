<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setSchool } from '#lib/school.ts';
	import { writeSchool } from '#lib/state/storage.ts';
	import Light from '../Light.svelte';
	import { iconOf } from '#schools/icon.ts';
	import type { School } from '#schools/school.ts';

	let { school, children }: { school: School; children: Snippet } = $props();

	// svelte-ignore state_referenced_locally
	setSchool(school);

	// The next visit starts here.
	$effect(() => writeSchool(school.id));
</script>

<Light colours={school.colours} icon={school.icon ?? iconOf(school.colours)} />
{@render children()}
