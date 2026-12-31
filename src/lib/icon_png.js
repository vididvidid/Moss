'use strict';
/*
 * Turns an icon into the PNG files a Chrome extension needs. Works only in a page.
 */
import { app_icon, icon_url } from './app_icon.js';

const SIZES = [16, 48, 128];

/*
 * draw(address, size) -> PNG bytes of the picture at that size
 */
async function draw(address, size) {
    const image = new Image();
    image.src = address;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(image, 0, 0, size, size);
    const blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
    return new Uint8Array(await blob.arrayBuffer());
}

/*
 * png_icons(seed, own) -> { 16, 48, 128: Uint8Array }; own is the extension's own embedded
 * picture, used when it can be read
 */
export async function png_icons(seed, own) {
    let address = icon_url(app_icon(seed));
    if (/^data:image\//.test(own || '')) {
        try {
            await draw(own, 16);
            address = own;
        } catch (error) {
            // A damaged picture falls back to the drawn one.
        }
    }
    const out = {};
    for (const size of SIZES) {
        out[size] = await draw(address, size);
    }
    return out;
}
