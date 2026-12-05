import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const githubRepoName = process.env.GITHUB_REPOSITORY?.split("/")[1];

export default defineConfig({
  base: process.env.GITHUB_ACTIONS && githubRepoName ? `/${githubRepoName}/` : "/",
  plugins: [react()],
  server: {
    port: 5173,
  },
});
