import { cpSync, existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const root = import.meta.dirname
const models = resolve(root, 'assets/models')

/**
 * `assets/` sits at the project root and must stay byte-for-byte untouched, with
 * its directory layout intact (the DNA .gltf points at `../textures/*.png`).
 * The dev server already serves it at `/assets`; for production we copy it verbatim.
 */
function museumAssets(): Plugin {
  return {
    name: 'chronos-museum-assets',
    apply: 'build',
    closeBundle() {
      const from = resolve(root, 'assets')
      if (existsSync(from)) cpSync(from, resolve(root, 'dist/assets'), { recursive: true })
    },
  }
}

export default defineConfig({
  base: './',
  // models that may not be republished are absent from some checkouts
  define: { __MODELS__: JSON.stringify(existsSync(models) ? readdirSync(models) : []) },
  plugins: [react(), tailwindcss(), museumAssets()],
  resolve: { alias: { "@": resolve(root, "src") } },
  build: {
    // keep hashed bundles out of /assets, which belongs to the 3D models
    assetsDir: 'static',
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\/]three[\/]/ },
            { name: 'r3f', test: /node_modules[\/](@react-three|postprocessing|n8ao|maath)/ },
            { name: 'vendor', test: /node_modules[\/](react|react-dom|scheduler|gsap|zustand)[\/]/ },
          ],
        },
      },
    },
  },
})
