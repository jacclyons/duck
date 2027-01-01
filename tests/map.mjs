// Counts what is on the island and finds things that stand inside each other or in walls. With "look", it also photographs the kinds named after it.
import { launch, open, serve, wait } from "./lib.mjs";
const KINDS = "Rubble Crate Cone Trash Mailbox Vending PottedPalm CafeTable Chair BeachBall Scooter Car Bench Umbrella Hydrant Streetlight Tree Palm AirCon WaterTank Solar Dish Planter Desk Sofa Shelf Lamp Television Barrel Lounger Surfboard GiantDuck TrackBeam TrackPillar Sign Awning Hedge Cart Turbine Books PicnicTable Cooler RubberRing Sandcastle Melon Donut Piano Bathtub Fridge Bus Dumpster Boat ShopCart Gnome Bike Toilet".split(" ");
const OUT = process.env.SHOTS ?? "/private/tmp/claude-501/s/138362612119/scratchpad/shots", errors = [], server = await serve(4192), browser = await launch();
try {
    const page = await open(browser, server.url + "?test", errors, "map", { width: 640, height: 400 }); await wait(700);
    const { props, chunks, buildings, awake } = await page.evaluate(() => ({ props: window.props(), chunks: window.chunks(), buildings: window.buildings().length, awake: window.counts().awake }));
    const by = {}; for (const p of props) by[KINDS[p.kind]] = (by[KINDS[p.kind]] ?? 0) + 1;
    console.log(`${buildings} buildings, ${props.length} objects, ${awake} moving\n` + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", "));
    const box = (p) => { const [x, y, z, w] = p.turn, yaw = Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x)), c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)); return [(c * p.size[0] + s * p.size[2]) / 2, p.size[1] / 2, (s * p.size[0] + c * p.size[2]) / 2]; };
    const hit = (a, A, b, B) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < A[i] + B[i] - 0.06), bad = [];
    const list = props.filter((p) => !["Awning", "Sign", "TrackBeam", "TrackPillar"].includes(KINDS[p.kind])).map((p) => ({ ...p, half: box(p) }));
    list.forEach((a, i) => { for (const b of list.slice(i + 1)) if (hit(a.at, a.half, b.at, b.half)) bad.push(`${KINDS[a.kind]} in ${KINDS[b.kind]} at ${a.at.map((n) => n.toFixed(0))}`); for (const c of chunks) if (hit(a.at, a.half, c.at, c.size.map((n) => n / 2))) { bad.push(`${KINDS[a.kind]} in a wall at ${a.at.map((n) => n.toFixed(0))}`); break; } });
    console.log(bad.length ? `${bad.length} overlaps: ${bad.slice(0, 14).join("; ")}` : "nothing overlaps");
    if (process.argv[2] === "look") {
        const names = process.argv.slice(3).length ? process.argv.slice(3) : KINDS.slice(40), shots = [];
        for (const n of names) {
            const p = props.find((q) => KINDS[q.kind] === n && q.at[1] < 3); if (!p) { console.log("none of", n); continue; }
            const r = Math.max(...p.size) * 1.1 + 0.6; await page.evaluate(([a, r]) => { window.free.on = true; window.free.at.set(a[0] + r * 0.62, a[1] + r * 0.5, a[2] + r * 0.9); window.free.to.set(...a); document.querySelector("#hud").hidden = true; }, [p.at, r]); await wait(200);
            shots.push([n, (await page.screenshot({ type: "jpeg", quality: 85 })).toString("base64")]);
        }
        const sheet = await browser.newPage({ viewport: { width: 1640, height: Math.ceil(shots.length / 4) * 262 } }); await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;font:600 14px sans-serif">${shots.map(([n, d]) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/jpeg;base64,${d}"><b style="position:absolute;left:6px;top:4px;background:#fff;padding:0 4px">${n}</b></div>`).join("")}</body>`); await wait(300); await sheet.screenshot({ path: `${OUT}/kinds.jpg`, type: "jpeg", quality: 85 });
    }
} finally { if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 2000)); await browser.close(); await server.close(); }
