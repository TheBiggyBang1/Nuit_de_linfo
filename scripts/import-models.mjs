/**
 * Turns downloaded models into web-ready GLB files in assets/models.
 *
 *   node scripts/import-models.mjs <folder with the downloads> [name ...]
 *
 * Downloads are only read. FBX files and the CAD ship go through Blender first
 * (BLENDER overrides its path); everything then gets the same compression.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, draco, metalRough, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions'
import draco3d from 'draco3d'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const root = resolve(import.meta.dirname, '..')
const incoming = resolve(process.argv[2] ?? join(root, 'incoming'))
const only = process.argv.slice(3)
const out = join(root, 'assets/models')
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe'

/** Triangle and texture budgets. `match` finds the download, `file` the model inside it. */
const MODELS = [
  { name: 'bubble-ship', match: /bubble.?ship/i, blender: true, tris: 85_000, px: 512 },
  { name: 'astronaut', match: /astronaut/i, tris: 36_000, px: 1024, clips: /^idle$/ },
  { name: 'medical-syringe', match: /syringe/i, tris: 20_000, px: 1024 },
  { name: 'male-character', match: /male/i, blender: true, tris: 22_000, px: 1024 },
  { name: 'liquid-heart', match: /heart/i, blender: true, tris: 70_000, px: 512 },
  { name: 'falcon-9', match: /falcon/i, blender: true, tris: 45_000, px: 512 },
  { name: 'violets-prosthetic-arm', match: /violet/i, tris: 70_000, px: 512, clips: /ClawKinda|Hand Rest/ },
  { name: 'robotic-prosthetic-arm', match: /robotic.?prosthetic/i, tris: 57_000, px: 1024 },
  // rebuilt from the original in this repository
  { name: 'webb', local: 'assets/nasa-james-webb-space-telescope.glb', blender: true, tris: 120_000, px: 512 },
  { name: 'honey-locust-tree', match: /gled|honey/i, file: /_2\.fbx$/i, blender: true, tris: 25_000, px: 1024 },
]

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'draco3d.decoder': await draco3d.createDecoderModule(),
})

function find(m) {
  if (m.local) return join(root, m.local)
  const entry = readdirSync(incoming).find((f) => m.match.test(f))
  if (!entry) return null
  let files = [join(incoming, entry)]
  if (/\.zip$/i.test(entry)) {
    // each archive in its own new folder
    const into = mkdtempSync(join(tmpdir(), `chronos-${m.name}-`))
    execFileSync('C:/Windows/System32/tar.exe', ['-xf', files[0], '-C', into])
    files = walk(into)
  }
  return files.find((f) => (m.file ?? /\.(gltf|glb|fbx)$/i).test(f)) ?? null
}

const count = (doc) =>
  doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0)

mkdirSync(out, { recursive: true })
let failed = 0
for (const m of MODELS) {
  if (only.length && !only.includes(m.name)) continue
  let source = find(m)
  if (!source) {
    console.log(`-  ${m.name}: not found`)
    failed++
    continue
  }
  try {
    if (m.blender || extname(source).toLowerCase() === '.fbx') {
      const plain = join(mkdtempSync(join(tmpdir(), 'chronos-')), `${m.name}.glb`)
      const log = execFileSync(
        blender,
        ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '-P', join(root, 'scripts/convert_model.py'), '--', m.name, source, plain, String(m.tris)],
        { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] },
      )
      for (const line of log.split('\n')) if (/^(TRIANGLES|BONES|LEAVES|MATERIALS)/.test(line)) console.log('   ', line.trim())
      source = plain
    }
    const doc = await io.read(source)
    const before = count(doc)
    const all = doc.getRoot()
    for (const clip of all.listAnimations()) {
      if (!m.clips || m.clips.test(clip.getName())) continue
      // disposing the clip alone would leave its keyframes in the file
      for (const part of [...clip.listChannels(), ...clip.listSamplers(), clip]) part.dispose()
    }
    // the renderer derives tangents itself; stored ones double the size and block welding
    for (const p of all.listMeshes().flatMap((x) => x.listPrimitives())) p.setAttribute('TANGENT', null)
    for (const mat of all.listMaterials()) {
      if (/^leaf/.test(mat.getName())) mat.setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true)
      if (/^bark/.test(mat.getName())) mat.setDoubleSided(false)
      // skin and hair are closed surfaces: blending them would only break their depth order
      if (/Skin|Hair/.test(mat.getName())) mat.setAlphaMode('OPAQUE')
    }
    await doc.transform(metalRough(), prune({ keepAttributes: false }), dedup(), weld(), resample())
    // stops early rather than move the silhouette by more than 0.2 %
    if (!m.blender && count(doc) > m.tris * 1.05) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: m.tris / count(doc), error: 0.002 }))
    await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [m.px, m.px], quality: 84 }), draco({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
    const target = join(out, `${m.name}.glb`)
    await io.write(target, doc)
    console.log(`ok ${m.name}: ${Math.round(before)} -> ${Math.round(count(doc))} triangles, ${(statSync(target).size / 1e6).toFixed(2)} MB`)
  } catch (err) {
    console.log(`!  ${m.name}: ${String(err.stderr || err.stack).trim().split('\n').slice(-6).join('\n   ')}`)
    failed++
  }
}
process.exitCode = failed ? 1 : 0
