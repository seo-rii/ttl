<script lang="ts">
    import {onMount} from "svelte";
    import {browser} from "$app/environment";
    import LectureList from "$lib/LectureList.svelte";
    import TimeTable from "$lib/TimeTable.svelte";
    import {Button, CircularProgress, IconButton} from "nunui";
    import {darkMode, locale, str} from "$lib";
    import {page} from "$app/stores";
    import {goto} from "$app/navigation";
    import {year as _year, term as _term, compete as _compete, selectable} from "$lib/config";
    import {resolveLectures, toggleLecture} from "$lib/lectures.js";
    import {decodeShare} from "$lib/links.js";
    import {visibleLectures} from "$lib/catalog.js";
    import {timeSegments as computeSegments} from "$lib/time.js";


    let year = _year, term = _term, compete = _compete;
    $: key = `${year}_${term}`
    let data: any = {}, selected = [], hover, innerWidth, loaded = false, timeSegments = [], selTime, favorites = [],
        shared = null, detail = null;

    $: filter = (li) => resolveLectures(li, data.data);
    $: {
        const decoded = data.data ? decodeShare($page.url.hash) : null;
        shared = decoded ? filter(decoded) : null;
    }

    async function update(key: string) {
        loaded = false;
        data = await fetch(`/${$locale}/result_${key}.json`).then(r => r.json());
        data.data = visibleLectures(data.data)
        selected = JSON.parse(localStorage[key + 'data'] || '[]')
        favorites = JSON.parse(localStorage[key + 'fav'] || '[]')
        selected = filter(selected)
        favorites = filter(favorites)

        timeSegments = computeSegments(data.data);

        loaded = true
    }

    let mounted = false;
    if (browser) onMount(async () => {
        mounted = true
    })

    $: if (mounted) update(key);

    function toggle(e) {
        selTime = null;
        selected = toggleLecture(selected, e.detail);
    }

    $: mobile = innerWidth < (shared ? 1300 : 1100);
    $: if (loaded) localStorage[key + 'data'] = JSON.stringify(selected);
    $: if (loaded) localStorage[key + 'fav'] = JSON.stringify(favorites);
    $: if (selTime) menu = (shared ? 2 : 1);
    $: if (detail) menu = (shared ? 2 : 1);

    let menu = 0;

    $: width = shared ? 520 : 620;

    $: l = str[$locale]
</script>

<svelte:window bind:innerWidth></svelte:window>
{#if data?.version}
    <main>
        <header>
            <span style="font-size: 2.4em">
                <span style="font-size: 0.7em;">kaist/</span>TTL
                {#if !mobile}
                    <span style="font-size: 1rem">
                        {l['DB_VER']} : {new Date(data.version).toLocaleString()}
                    </span>
                {/if}
            </span>
            <span>
                made by <a href="https://seorii.page">@seo-rii</a>
                <IconButton style="margin-left: 4px" icon={$darkMode ? 'dark_mode' : 'light_mode'}
                            on:click={() => $darkMode = !$darkMode}/>
                    <IconButton icon="translate" on:click={() => $locale = $locale === 'ko' ? 'en' : 'ko'}/>
            </span>
        </header>
        <article class:mobile>
            {#if (!mobile || menu === 0) && shared}
                <div style="width: {width}px;border-radius: 12px">
                    <TimeTable shared selected={shared} {mobile} timeSegments={[]} on:apply={() => {
                        selected = shared;
                        goto('#');
                    }} {year} {term} bind:compete/>
                </div>
            {/if}
            {#if !mobile || menu === (shared ? 1 : 0)}
                <div style="width: {width}px;border-radius: 12px">
                    <TimeTable {hover} bind:selected {mobile} {timeSegments} bind:selTime bind:detail {year} {term} bind:compete/>
                </div>
            {/if}
            {#if !mobile || menu === (shared ? 2 : 1)}
                <div style="flex: 1;min-height: 400px;background: var(--surface);border-radius: 12px">
                    <section style="position: relative;padding: 0 12px 12px 12px">
                        <div style="margin: 6px 0 -6px 0">
                            {#each selectable as time}
                                {@const syear = +time.slice(0, 4)}
                                {@const sterm = +time.slice(5)}
                                <Button small flat style="margin: 4px" on:click={() => {
                                    year = syear;
                                    term = sterm;
                                }} outlined={year !== syear || term !== sterm}>
                                    {syear} {['', l['SPRING'], l['SUMMER'], l['FALL'], l['WINTER']][sterm]}
                                </Button>
                            {/each}
                        </div>
                        {#key key}
                            <LectureList list={data.data} deptMap={data.deptMap} on:choose={toggle} bind:hover
                                        bind:selected {mobile} {timeSegments} bind:selTime bind:favorites bind:detail
                                        {year} {term} bind:compete/>
                        {/key}
                    </section>
                </div>
            {/if}
            {#if mobile}
                <section
                        style="display: flex;align-items: center;justify-content: center;padding-bottom: 12px;width: 100vw;background: var(--primary-light5);padding-top: 12px">
                    {#if shared}
                        <IconButton icon="share" flat on:click={() => menu = 0} active={menu === 0} label={l['SHARED_TABLE']}/>
                        <div style="width: 4px"/>
                    {/if}
                    <IconButton icon="table" flat on:click={() => menu = (shared ? 1 : 0)}
                                active={menu === (shared ? 1 : 0)} label={l['TABLE']}/>
                    <div style="width: 4px"/>
                    <IconButton icon="list" flat on:click={() => menu = (shared ? 2 : 1)}
                                active={menu === (shared ? 2 : 1)} label={l['LECTURE_LIST']}/>
                </section>
            {/if}
        </article>
    </main>
{:else}
    <main>
        <CircularProgress indeterminate/>
    </main>
{/if}

<style lang="scss">
  header {
    width: 90%;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: 12px 0;
    height: 46px;

    a {
      color: var(--on-surface);
    }
  }

  main {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
  }

  article {
    display: flex;
    flex-direction: row;
    justify-content: center;
    align-items: center;

    &.mobile {
      flex-direction: column;
      flex: 1;
    }
  }

  main {
    width: 100%;
    height: 100%;
  }

  article {
    width: 90%;
    height: calc(90% - 40px);
    position: relative;
  }

  div {
    height: 100%;
    position: relative;
    margin: 12px;
    overflow-y: auto;
    max-width: 100%;
  }
</style>
