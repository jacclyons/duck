import { defineConfig } from "vite";
import purr from "@purrnet/vite";

export default defineConfig({
    plugins: [purr({ tickRate: 60, maxPlayers: 8, lateJoiners: "never-checked", title: "DUCK!" })],
});
