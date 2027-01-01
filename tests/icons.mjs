// Draws the icons of the home screen from the game's own duck. Run it again when the duck changes: node tests/icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { launch, serve } from "./lib.mjs";
const server = await serve(4196), browser = await launch();
try {
    const page = await browser.newPage(); await page.goto(server.url); await page.waitForSelector(".tile.big img"); mkdirSync("public/icons", { recursive: true });
    for (const [name, size, part] of [["180", 180, 0.92], ["192", 192, 0.92], ["512", 512, 0.92], ["mask", 512, 0.7]]) {
        const url = await page.evaluate(async ([size, part]) => {
            const duck = document.querySelector(".tile.big img"); await duck.decode();
            const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = c.getContext("2d"), sky = g.createLinearGradient(0, 0, 0, size);
            sky.addColorStop(0, "#1a8ce8"); sky.addColorStop(0.62, "#5cc3f7"); sky.addColorStop(1, "#d6f4ff"); g.fillStyle = sky; g.fillRect(0, 0, size, size);
            g.imageSmoothingQuality = "high"; const s = size * part; g.drawImage(duck, (size - s) / 2, (size - s) / 2, s, s); return c.toDataURL("image/png");
        }, [size, part]);
        writeFileSync(`public/icons/${name}.png`, Buffer.from(url.split(",")[1], "base64"));
    }
    console.log("four icons in public/icons");
} finally { await browser.close(); await server.close(); }
