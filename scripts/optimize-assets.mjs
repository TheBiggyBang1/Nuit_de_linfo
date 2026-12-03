/**
 * Builds lighter copies of the two texture-heavy planets into public/optimized.
 * Originals in /assets are only ever read. The runtime falls back to them if a
 * copy is missing (see src/lib/assetLoader.ts).
 */
import { mkdir, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '..')
const out = resolve(root, 'public/optimized')
const jobs = [
  { from: 'assets/EarthClouds_1_12756.glb', to: 'earth.glb', size: 4096, quality: 86 },
  { from: 'assets/24881_Mars_1_6792.glb', to: 'mars.glb', size: 2048, quality: 86 },
]

await mkdir(out, { recursive: true })
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const job of jobs) {
  const src = resolve(root, job.from)
  const dst = resolve(out, job.to)
  const doc = await io.read(src)
  for (const t of doc.getRoot().listTextures()) console.log(' ', t.getName(), t.getSize())
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [job.size, job.size], quality: job.quality }),
  )
  await io.write(dst, doc)
  const mb = async (f) => ((await stat(f)).size / 1e6).toFixed(2)
  console.log(`${job.from}: ${await mb(src)} MB -> ${job.to}: ${await mb(dst)} MB`)
}
