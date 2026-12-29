import assert from 'node:assert/strict';
import test from 'node:test';
import {imageScale, once, within} from '../src/lib/core/image.ts';

test('what an image needs is loaded once, and again only after a failure', async () => {
    let loads = 0;
    const load = once(async () => {
        if (++loads === 1) throw new Error('offline');
        return loads;
    });
    await assert.rejects(load(), /offline/);
    assert.deepEqual(await Promise.all([load(), load()]), [2, 2]);
    assert.equal(await load(), 2);
});

test('work has to be done in time', async () => {
    assert.equal(await within(1000, Promise.resolve('done')), 'done');
    await assert.rejects(within(1000, Promise.reject(new Error('failed'))), /failed/);
    await assert.rejects(within(10, new Promise(() => {})), /Not done after 10 ms/);
});

test('images are sharp but no larger than a canvas may be', () => {
    assert.equal(imageScale(540, 960, 1), 2);
    assert.equal(imageScale(540, 960, 2.625), 2.625);
    // A page zoomed to 500% on a sharp screen.
    assert.equal(imageScale(540, 960, 10), 4);
    // A long plan on a phone.
    const scale = imageScale(540, 5000, 3);
    assert.ok(scale < 3 && 540 * scale * 5000 * scale <= 4096 * 4096 + 1);
});
