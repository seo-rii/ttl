import assert from 'node:assert/strict';
import test from 'node:test';
import {localeFromLanguages, preferenceCookie, readCookie, resolvePreferences} from '../src/lib/core/preferences.ts';

test('the locale follows the most preferred browser language', () => {
    assert.equal(localeFromLanguages('ko-KR,ko;q=0.9,en-US;q=0.8'), 'ko');
    assert.equal(localeFromLanguages('en-US,en;q=0.9,ko;q=0.8'), 'en');
    assert.equal(localeFromLanguages('en;q=0.5, ko;q=0.9'), 'ko', 'quality values decide, not order');
    assert.equal(localeFromLanguages('ja-JP'), 'en', 'other languages get English');
    assert.equal(localeFromLanguages(''), 'ko');
    assert.equal(localeFromLanguages(null), 'ko');
    assert.equal(localeFromLanguages('ko;q=0, en'), 'en', 'q=0 means not acceptable');
});

test('saved choices win over the browser and invalid cookies are ignored', () => {
    assert.deepEqual(resolvePreferences({locale: 'en', theme: 'dark', languages: 'ko'}), {locale: 'en', theme: 'dark'});
    assert.deepEqual(resolvePreferences({locale: 'fr', theme: 'blue', languages: 'ko'}), {locale: 'ko', theme: 'system'});
    assert.deepEqual(resolvePreferences({}), {locale: 'ko', theme: 'system'});
});

test('preference cookies round-trip through document.cookie syntax', () => {
    assert.match(preferenceCookie('ttl-theme', 'dark'), /^ttl-theme=dark; Path=\/; Max-Age=\d+; SameSite=Lax$/);
    assert.equal(readCookie('a=1; ttl-locale=en; b=2', 'ttl-locale'), 'en');
    assert.equal(readCookie('a=1', 'ttl-locale'), null);
});

test('malformed cookie encoding does not interrupt preference detection', () => {
    const cookies = 'ttl-locale=%ZZ; ttl-theme=dark';
    assert.equal(readCookie(cookies, 'ttl-locale'), null);
    assert.equal(readCookie(cookies, 'ttl-theme'), 'dark');
    assert.equal(readCookie('ttl-theme=%E0%A4', 'ttl-theme'), null);
});
