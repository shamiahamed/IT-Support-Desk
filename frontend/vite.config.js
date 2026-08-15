import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves this project from a subfolder (https://user.github.io/it-support-desk/),
// so built asset links must start with /it-support-desk/. GitHub Actions sets GITHUB_REPOSITORY
// automatically; locally (where it's unset) we keep the default '/'.
const repo = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';
const base = repo && !repo.endsWith('.github.io') ? `/${repo}/` : '/';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base,
})
