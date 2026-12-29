import assert from 'node:assert/strict';
import test from 'node:test';
import {candidateTerms, currentTerm, defaultTerm, koreaDate, nextTerm, parseTermKey, resolveTerms} from '../src/lib/core/terms.ts';

const day = (iso: string) => {
    const [year, month, date] = iso.split('-').map(Number);
    return {year, month, day: date};
};

test('the term in session follows the KAIST calendar', () => {
    assert.equal(currentTerm(day('2027-01-20')), '2026_4');
    assert.equal(currentTerm(day('2026-03-02')), '2026_1');
    assert.equal(currentTerm(day('2026-07-01')), '2026_2');
    assert.equal(currentTerm(day('2026-09-01')), '2026_3');
    assert.equal(currentTerm(day('2026-12-31')), '2026_3');
});

test('terms roll over into the next year after winter', () => {
    assert.equal(nextTerm('2026_3'), '2026_4');
    assert.equal(nextTerm('2026_4'), '2027_1');
    assert.deepEqual(candidateTerms(day('2026-12-02')), ['2026_3', '2026_4', '2027_1', '2027_2']);
    assert.throws(() => parseTermKey('2026_5'));
});

test('dates are taken in Korean time, not the build machine time zone', () => {
    // 2026-02-28 16:00 UTC is already March 1st in Korea.
    assert.deepEqual(koreaDate(new Date('2026-02-28T16:00:00Z')), {year: 2026, month: 3, day: 1});
});

test('the default matches the semesters that used to be picked by hand', () => {
    // Dates and lists from the history of src/lib/config.ts.
    assert.equal(defaultTerm(['2025_3', '2025_4', '2026_1'], day('2025-11-22')), '2025_3');
    assert.equal(defaultTerm(['2026_2', '2026_3'], day('2026-08-10')), '2026_3');
    assert.equal(defaultTerm(['2025_1', '2025_2', '2025_3'], day('2025-05-18')), '2025_2');
    assert.equal(defaultTerm(['2025_3', '2025_4', '2026_1'], day('2025-08-11')), '2025_3');
});

test('spring is the default from the end of the fall term, across the turn of the year', () => {
    const december = ['2026_3', '2026_4', '2027_1'], january = ['2026_4', '2027_1', '2027_2', '2027_3'];
    assert.equal(defaultTerm(december, day('2026-12-20')), '2026_3');
    assert.equal(defaultTerm(december, day('2026-12-21')), '2027_1');
    assert.equal(defaultTerm(december, day('2026-12-31')), '2027_1');
    assert.equal(defaultTerm(january, day('2027-01-01')), '2027_1');
    assert.equal(defaultTerm(january, day('2027-02-28')), '2027_1');
});

test('summer and fall become the default shortly before their registration', () => {
    const terms = ['2027_1', '2027_2', '2027_3', '2027_4'];
    assert.equal(defaultTerm(terms, day('2027-05-14')), '2027_1');
    assert.equal(defaultTerm(terms, day('2027-05-15')), '2027_2');
    assert.equal(defaultTerm(terms, day('2027-07-31')), '2027_2');
    assert.equal(defaultTerm(terms, day('2027-08-01')), '2027_3');
    assert.equal(defaultTerm(terms, day('2027-12-20')), '2027_3');
});

test('winter is the default only if no other term is due', () => {
    assert.equal(defaultTerm(['2026_3', '2026_4'], day('2026-12-31')), '2026_3', 'spring is not published');
    assert.equal(defaultTerm(['2026_4'], day('2027-01-20')), '2026_4');
});

test('only published catalogs are offered', async () => {
    const published = new Set(['2026_3', '2027_1']);
    const manifest = await resolveTerms({date: day('2026-12-02'), isPublished: async key => published.has(key)});
    assert.deepEqual(manifest, {selectable: ['2026_3', '2027_1'], default: '2026_3'});
});

test('the default is always a published term', async () => {
    const resolve = (iso: string, ...published: string[]) =>
        resolveTerms({date: day(iso), isPublished: async key => published.includes(key)});
    assert.deepEqual(await resolve('2026-12-29', '2026_3', '2026_4', '2027_1'), {selectable: ['2026_3', '2026_4', '2027_1'], default: '2027_1'});
    assert.deepEqual(await resolve('2026-12-29', '2026_3', '2026_4'), {selectable: ['2026_3', '2026_4'], default: '2026_3'});
    assert.deepEqual(await resolve('2027-01-20', '2026_3', '2026_4'), {selectable: ['2026_3', '2026_4'], default: '2026_4'}, 'fall is over');
});

test('terms from the fall of 2026 on stay in the list once they are over', async () => {
    const terms = ['2026_1', '2026_2', '2026_3', '2026_4', '2027_1', '2027_2', '2027_3', '2027_4', '2028_1', '2028_2', '2028_3'];
    for (const [iso, last, fallback] of [
        ['2026-12-31', '2027_2', '2027_1'],
        ['2027-01-01', '2027_3', '2027_1'],
        ['2027-03-01', '2027_4', '2027_1'],
        ['2027-08-01', '2028_1', '2027_3'],
        ['2028-01-01', '2028_3', '2028_1'],
    ]) {
        assert.deepEqual(await resolveTerms({date: day(iso), isPublished: async () => true}),
            {selectable: terms.slice(2, terms.indexOf(last) + 1), default: fallback}, iso);
    }
});

test('a past term that cannot be fetched is left out, and does not make up for the current ones', async t => {
    const warn = t.mock.method(console, 'warn', () => {});
    const resolve = (failing: string, ...published: string[]) => resolveTerms({date: day('2027-01-01'), isPublished: async key => {
        if (key === failing) throw new Error('HTTP 503');
        return published.includes(key);
    }});
    assert.deepEqual(await resolve('2026_3', '2026_4', '2027_1'), {selectable: ['2026_4', '2027_1'], default: '2027_1'});
    assert.equal(warn.mock.calls[0].arguments[0], '2026_3: left out, as it cannot be fetched: HTTP 503');
    await assert.rejects(resolve('2026_4', '2026_3', '2027_1'), /HTTP 503/);
    await assert.rejects(resolve('', '2026_3'), /No published catalog/);
});

test('nothing published fails the build instead of shipping an empty app', async () => {
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished: async () => false}), /No published catalog/);
});

test('environment overrides pin the list and the default', async () => {
    const isPublished = async () => true;
    assert.deepEqual(
        await resolveTerms({date: day('2026-12-02'), isPublished, overrides: {terms: '2026_2, 2026_3', default: '2026_2'}}),
        {selectable: ['2026_2', '2026_3'], default: '2026_2'},
    );
    assert.equal((await resolveTerms({date: day('2026-12-29'), isPublished, overrides: {default: '2026_3'}})).default, '2026_3');
    assert.equal((await resolveTerms({date: day('2026-12-29'), isPublished, overrides: {terms: '2026_2,2026_3'}})).default, '2026_3');
    const january = (overrides: {terms?: string; default?: string}) => resolveTerms({date: day('2027-01-01'), isPublished, overrides});
    assert.deepEqual(await january({terms: '2026_4,2027_1'}), {selectable: ['2026_4', '2027_1'], default: '2027_1'});
    assert.deepEqual(await january({terms: '2026_2,2026_3'}), {selectable: ['2026_2', '2026_3'], default: '2026_3'}, 'past terms only');
    assert.equal((await january({default: '2026_3'})).default, '2026_3');
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished, overrides: {default: '2025_1'}}), /TTL_DEFAULT_TERM/);
    await assert.rejects(resolveTerms({date: day('2026-12-02'), isPublished, overrides: {terms: 'spring'}}), /Invalid term key/);
});
