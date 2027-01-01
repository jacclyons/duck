import { defineConfig } from "vite";
import purr from "@purrnet/vite";
import { lobbies } from "./tests/lobbies.js";

export default defineConfig({
    plugins: [purr({ tickRate: 60, maxPlayers: 8, lateJoiners: "never-checked", title: "DUCK!" }), lobbies()],
});
