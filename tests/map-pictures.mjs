// Takes the small pictures of the maps that the menu shows. Run it again after a map changes. Name maps to take only those.
import { mkdirSync } from "node:fs";
import { launch, open, serve, wait } from "./lib.mjs";
const VIEWS = [[[-128, 62, 150], [-4, 20, 0]], [[96, 46, 150], [-4, -2, 6]], [[62, 24, 66], [-6, 13, -22]], [[17, 6.5, -5], [-5, 3, 24]]], OUT = new URL("../public/maps/", import.meta.url).pathname, errors = []; mkdirSync(OUT, { recursive: true });
const server = await serve(4195), browser = await launch();
try {
    for (const [map, [at, to]] of VIEWS.entries()) {
        if (process.argv.length > 2 && !process.argv.includes(`${map}`)) continue;
        const p = await open(browser, `${server.url}?test&map=${map}`, errors, `map ${map}`, { width: 800, height: 500 }); await p.waitForFunction((m) => window.map() === m, map);
        await p.evaluate(([a, c]) => { window.stage.setQuality("high"); window.free.on = true; window.free.at.set(...a); window.free.to.set(...c); document.querySelector("#hud").hidden = true; }, [at, to]); await wait(900);
        const url = (await p.screenshot({ type: "png" })).toString("base64"), small = await browser.newPage({ viewport: { width: 480, height: 300 } });
        await small.setContent(`<body style="margin:0"><img style="width:480px;display:block" src="data:image/png;base64,${url}">`); await small.screenshot({ path: `${OUT}${map}.jpg`, type: "jpeg", quality: 82 }); await small.close(); await p.close();
    }
} finally { if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await browser.close(); await server.close(); }
