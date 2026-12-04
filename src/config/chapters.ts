/**
 * The exhibition content. Everything a room needs — copy, documented milestones,
 * speculative scenarios, assets, camera shots — is data here. Narration lines are
 * not written here: they are read from the TXT file by `config/narration.ts`.
 */
import type { AssetId } from './assets'
import type { ChapterId } from './world'

export type Vec3 = [number, number, number]

export interface Shot {
  /** Camera position and target, local to the hall. */
  pos: Vec3
  target: Vec3
  /** Where the camera drifts to by the end of the beat. */
  drift?: Vec3
  fov?: number
}

export interface Milestone {
  year: number
  title: string
  text: string
  /** Chapter-local moment it appears, where the even spacing does not suit its place. */
  at?: number
}

export type BeatKind = 'intro' | 'past' | 'why' | 'shift' | 'future' | 'impact'

export interface Exhibition {
  kind: 'exhibition'
  id: ChapterId
  number: number
  title: string
  subtitle: string
  /** Scroll length, in hundreds of vh. */
  weight: number
  assets: AssetId[]
  past: { headline: string; milestones: Milestone[] }
  why: string
  future: { headline: string; milestones: Milestone[] }
  impact: string
  shots: Record<BeatKind, Shot>
  /** Beats that do not follow the common timing. */
  beats?: Partial<Record<BeatKind, [number, number]>>
  /** One continuous shot per act, where a beat crosses several places. */
  actShots?: (Shot | undefined)[]
}

export interface Passage {
  kind: 'passage'
  id: ChapterId
  title: string
  subtitle: string
  weight: number
  assets: AssetId[]
  /** One shot per narration line, in order. */
  shots: Shot[]
}

export type Chapter = Exhibition | Passage

/** Local start/end of each dramatic beat inside an exhibition. */
export const BEAT_SPAN: Record<BeatKind, [number, number]> = {
  intro: [0, 0.16],
  past: [0.16, 0.35],
  why: [0.35, 0.47],
  shift: [0.47, 0.57],
  future: [0.57, 0.78],
  impact: [0.78, 1],
}

export const CHAPTERS: Chapter[] = [
  {
    kind: 'passage',
    id: 'prologue',
    title: 'Between two worlds',
    subtitle: 'Arrival',
    weight: 8,
    assets: ['earth', 'man'],
    // three lines in orbit, then three before the gate
    shots: [
      { pos: [0, 12, 45], target: [0, 10, -20], drift: [5, 11.4, 41], fov: 40 },
      { pos: [12, 10.4, 38], target: [8, 7, -40], drift: [17, 8.6, 33], fov: 38 },
      { pos: [24, 6.4, 24], target: [16, 4, -50], drift: [30, 4.6, 12], fov: 36 },
      { pos: [-7, 1.5, 46], target: [0, 12, -30], drift: [-5, 1.6, 40], fov: 46 },
      { pos: [4, 2.2, 28], target: [0, 13, -30], drift: [2.4, 2.8, 20], fov: 44 },
      { pos: [0, 3.4, 12], target: [0, 16, -30], drift: [0, 8, -8], fov: 50 },
    ],
  },
  {
    kind: 'exhibition',
    id: 'ai',
    number: 1,
    title: 'Artificial Intelligence',
    subtitle: 'Machines that learn',
    weight: 9.5,
    assets: ['man'],
    past: {
      headline: 'Machines began to learn from examples',
      milestones: [
        { year: 2012, title: 'Deep learning breaks through', text: 'AlexNet wins the ImageNet image-recognition challenge by a wide margin.' },
        { year: 2017, title: 'The Transformer', text: '“Attention Is All You Need” introduces the architecture behind modern language models.' },
        { year: 2022, title: 'Generative AI goes public', text: 'ChatGPT opens conversational AI to a worldwide audience.' },
      ],
    },
    why: 'Computers no longer had to be told every rule. Learning from data, they translated languages, read medical scans, and predicted the shapes of more than 200 million proteins with AlphaFold.',
    future: {
      headline: 'Knowledge without borders',
      milestones: [
        { year: 2030, title: 'A tutor for every learner', text: 'Patient, adaptive teaching in any spoken language.' },
        { year: 2038, title: 'Shared scientific reasoning', text: 'Small teams test ideas once reserved for great laboratories.' },
        { year: 2046, title: 'Learning as a common good', text: 'Education reaches people wherever they live, at any age.' },
      ],
    },
    impact: 'A child’s future would depend on curiosity, and no longer on the distance to the nearest school.',
    shots: {
      intro: { pos: [0, 1.4, 52], target: [0, 8, 0], drift: [0, 1.6, 45], fov: 38 },
      past: { pos: [-9, 2.2, 30], target: [0, 7.4, 0], drift: [-6, 3, 26], fov: 42 },
      why: { pos: [10, 6.5, 12], target: [-2, 8.4, -1], drift: [14.5, 8.6, 5], fov: 46 },
      shift: { pos: [16, 8.6, 0], target: [0, 8.6, 0], drift: [9, 8.6, 0], fov: 50 },
      future: { pos: [10, 3, 40], target: [0, 15, -38], drift: [3, 4, 30], fov: 46 },
      impact: { pos: [2.4, 1.3, 14], target: [-0.6, 9.5, -38], drift: [0.9, 1.15, 10.6], fov: 48 },
    },
  },
  {
    kind: 'exhibition',
    id: 'medicine',
    number: 2,
    title: 'Medicine',
    subtitle: 'The code of life',
    weight: 9.5,
    assets: ['syringe', 'dna', 'heart', 'man'],
    past: {
      headline: 'We learned to read life, then to edit it',
      milestones: [
        { year: 2012, title: 'CRISPR-Cas9', text: 'A bacterial defence becomes a programmable tool for cutting DNA.' },
        { year: 2020, title: 'mRNA vaccines', text: 'The first are authorised within a year of the coronavirus being sequenced.' },
        { year: 2023, title: 'First CRISPR therapy', text: 'Casgevy is approved to treat sickle cell disease and beta thalassaemia.' },
      ],
    },
    why: 'A vaccine could be designed from a genetic sequence in days. And for the first time, an inherited disease could be treated by editing a patient’s own cells.',
    future: {
      headline: 'Medicine written for one person',
      milestones: [
        { year: 2030, title: 'Therapies tuned to a genome', text: 'Dose and drug chosen from a patient’s own biology.' },
        { year: 2038, title: 'Genetic disease corrected early', text: 'Single-letter errors repaired before symptoms appear.' },
        { year: 2046, title: 'Prevention first', text: 'Illness detected and answered years in advance.' },
      ],
    },
    impact: 'A diagnosis could become the beginning of a repair, and families would stop inheriting the same disease.',
    shots: {
      intro: { pos: [0, 1.8, 48], target: [0, 12, 0], drift: [0, 2.2, 41], fov: 40 },
      past: { pos: [-9, 4.6, 23], target: [0, 10, 0], drift: [-5, 6, 19], fov: 42 },
      why: { pos: [7, 9.5, 13], target: [0, 13, 0], drift: [9, 15, 9.5], fov: 40 },
      shift: { pos: [4, 19, 11], target: [0, 13, 0], drift: [0, 23, 9], fov: 46 },
      future: { pos: [9, 7, 25], target: [0, 13, 0], drift: [4, 11, 19], fov: 42 },
      impact: { pos: [-5, 1.5, 26], target: [0, 9.6, 0], drift: [-2.6, 1.5, 20], fov: 46 },
    },
  },
  {
    kind: 'exhibition',
    id: 'space',
    number: 3,
    title: 'Space',
    subtitle: 'From observers to travellers',
    weight: 14,
    assets: ['falcon', 'rover', 'jwst', 'ship', 'astronaut'],
    beats: { intro: [0, 0.13], past: [0.13, 0.4], why: [0.4, 0.48], shift: [0.48, 0.57] },
    past: {
      headline: 'We sent our eyes and wheels ahead of us',
      milestones: [
        { year: 2015, at: 0.145, title: 'Rockets return', text: 'A Falcon 9 booster lands upright after an orbital launch.' },
        { year: 2021, at: 0.22, title: 'Perseverance on Mars', text: 'The rover lands in Jezero crater; Ingenuity makes the first powered flight on another planet.' },
        { year: 2022, at: 0.312, title: 'Webb’s first images', text: 'The James Webb Space Telescope reveals galaxies from the early universe.' },
      ],
    },
    why: 'Reusable boosters lowered the price of reaching orbit. Webb looked back more than 13 billion years, while a rover collected rock that may hold traces of ancient life.',
    future: {
      headline: 'First footsteps, then a home',
      milestones: [
        { year: 2033, title: 'Crewed voyage', text: 'An international crew makes the journey to Mars.' },
        { year: 2039, title: 'A permanent outpost', text: 'Shelters built from Martian soil, with water drawn from buried ice.' },
        { year: 2046, title: 'A second horizon', text: 'Greenhouses, laboratories, and a small community.' },
      ],
    },
    impact: 'Learning to live with almost nothing would teach us to recycle every drop and breath, on Mars and at home.',
    shots: {
      intro: { pos: [13, 2, 52], target: [-5, 10, 0], drift: [4, 3.4, 45], fov: 38 },
      past: { pos: [6.4, 0.9, 10], target: [0, 1.5, 0], drift: [8.4, 1.3, 6.6], fov: 36 },
      why: { pos: [-11, 2.6, 13], target: [0, 0.6, 0], drift: [-7, 4, 10], fov: 40 },
      shift: { pos: [-11, 2.6, 13], target: [0, 0.6, 0], drift: [-7, 4, 10], fov: 40 },
      future: { pos: [7, 2.2, 24], target: [0, 3.6, -16], drift: [3, 3, 18], fov: 40 },
      impact: { pos: [-3, 1.5, 12], target: [0.4, 3.2, -24], drift: [-1.8, 1.6, 9], fov: 42 },
    },
    // the landing, the rover, the telescope; the settlement follows the beats
    actShots: [
      { pos: [13, 2, 52], target: [-5, 10, 0], drift: [4, 3.4, 45], fov: 38 },
      { pos: [6.4, 0.9, 10], target: [0, 1.5, 0], drift: [8.4, 1.3, 6.6], fov: 36 },
      { pos: [-12, 2.8, 16.5], target: [-0.8, -0.9, 0], drift: [-8.6, 4.2, 15], fov: 33 },
    ],
  },
  {
    kind: 'exhibition',
    id: 'energy',
    number: 4,
    title: 'Energy',
    subtitle: 'The power of a star',
    weight: 9.5,
    assets: ['turbine', 'man'],
    past: {
      headline: 'Sun and wind became mainstream power',
      milestones: [
        { year: 2010, title: 'Solar’s price collapse begins', text: 'By 2023, electricity from new large solar plants is about 90% cheaper.' },
        { year: 2022, title: 'Fusion ignition', text: 'The National Ignition Facility gets more energy from a fusion reaction than its lasers delivered to the target.' },
        { year: 2023, title: '30% renewable', text: 'Renewables pass 30% of the world’s electricity generation.' },
      ],
    },
    why: 'Clean power stopped being a sacrifice and became the cheapest new electricity in most of the world. And for an instant, in a laboratory, we lit a star.',
    future: {
      headline: 'A fusion-powered civilization',
      milestones: [
        { year: 2032, title: 'Net-power plants', text: 'Pilot reactors deliver fusion electricity to a grid.' },
        { year: 2040, title: 'Clean abundance', text: 'Sun, wind, storage and fusion share the load.' },
        { year: 2046, title: 'Energy without a price in carbon', text: 'Desalination, recycling and carbon removal at full scale.' },
      ],
    },
    impact: 'Light, clean water and heat for every city, without asking the next generation to pay for them.',
    shots: {
      intro: { pos: [-2, 1.2, 34], target: [2, 7, -30], drift: [0, 1.6, 29], fov: 40 },
      past: { pos: [-1, 2.2, 24], target: [1, 8, -30], drift: [1.5, 3.4, 18], fov: 44 },
      why: { pos: [3, 5, 12], target: [2, 9, -40], drift: [1, 9, 3], fov: 42 },
      shift: { pos: [0, 11, -2], target: [2, 10, -60], drift: [1, 13, -16], fov: 46 },
      future: { pos: [8, 3, 54], target: [0, 15, 0], drift: [4, 4, 46], fov: 42 },
      impact: { pos: [-4, 1.4, 46], target: [0, 16, -20], drift: [-2, 1.5, 41], fov: 54 },
    },
  },
  {
    kind: 'exhibition',
    id: 'body',
    number: 5,
    title: 'Human Body',
    subtitle: 'Where thought becomes motion',
    weight: 9.5,
    assets: ['man', 'violetArm', 'robotArm'],
    past: {
      headline: 'Thought learned to move machines',
      milestones: [
        { year: 2006, title: 'BrainGate', text: 'A person with paralysis moves a computer cursor through a brain implant.' },
        { year: 2012, title: 'A robotic reach', text: 'Two people with tetraplegia guide a robotic arm using neural signals.' },
        { year: 2016, title: 'Artificial touch', text: 'A man with paralysis feels sensation from a robotic hand through brain stimulation.' },
        { year: 2023, title: 'Restored speech', text: 'Implants turn attempted speech into text and voice.' },
      ],
    },
    why: 'An injury had broken the path between intention and movement. Engineers found another path, and people who had lost independence could act in the world again.',
    future: {
      headline: 'Movement and sensation, restored',
      milestones: [
        { year: 2031, title: 'Everyday neural prosthetics', text: 'Wireless, durable, and fitted like any other medical device.' },
        { year: 2038, title: 'Hands that feel', text: 'Pressure, texture and warmth return along the same pathway.' },
        { year: 2046, title: 'Bridging the spine', text: 'Signals carried across an injury to the body’s own muscles.' },
      ],
    },
    impact: 'Holding a hand, and feeling it held. Independence measured in ordinary moments.',
    shots: {
      intro: { pos: [0, 1.5, 48], target: [0, 12, 0], drift: [0, 1.7, 42], fov: 40 },
      past: { pos: [-7, 1.7, 43], target: [0, 11.2, 0], drift: [-5, 2.4, 38], fov: 40 },
      why: { pos: [5, 20, 13], target: [0, 21, 0], drift: [7.5, 22, 10.5], fov: 40 },
      shift: { pos: [3, 22, 9], target: [0, 22, 0], drift: [0, 22.6, 6.5], fov: 46 },
      future: { pos: [7, 3, 30], target: [0, 8.4, 0], drift: [3, 5, 25], fov: 42 },
      impact: { pos: [-2.6, 1.5, 21], target: [0, 6.6, 0], drift: [-1.2, 1.5, 17], fov: 50 },
    },
  },
  {
    kind: 'exhibition',
    id: 'environment',
    number: 6,
    title: 'Environment',
    subtitle: 'The only home we know',
    weight: 11,
    assets: ['earth', 'tree', 'turbine', 'man'],
    past: {
      headline: 'We saw how fragile it was, and agreed to act',
      milestones: [
        { year: 2015, title: 'Paris Agreement', text: 'Nations commit to holding global warming well below 2 °C.' },
        { year: 2022, title: 'Kunming–Montreal framework', text: 'A goal to protect 30% of land and sea by 2030.' },
        { year: 2023, title: 'High Seas Treaty', text: 'A legal path to protect life in international waters is adopted.' },
      ],
    },
    why: 'Shared rules can work: the ozone layer is healing because the world banned the chemicals that damaged it. That proof changed what protection could mean.',
    future: {
      headline: 'A living planet, rebuilt',
      milestones: [
        { year: 2030, title: 'Forests return', text: 'Native woodland restored at continental scale.' },
        { year: 2038, title: 'Oceans recover', text: 'Protected seas refill with life.' },
        { year: 2046, title: 'Cities inside nature', text: 'Buildings that shelter, clean and grow.' },
      ],
    },
    impact: 'Clean air and living landscapes as the ordinary background of a human life.',
    shots: {
      intro: { pos: [0, 0, 44], target: [0, 0, 0], drift: [0, 0.6, 37], fov: 38 },
      past: { pos: [-7, 1, 31], target: [0, 0, 0], drift: [-4, 2, 27], fov: 40 },
      why: { pos: [-4, 1.3, 20], target: [2, 3.6, -20], drift: [-2, 1.5, 16], fov: 44 },
      shift: { pos: [-1, 1.6, 14], target: [1, 3.8, -20], drift: [0.5, 1.8, 10], fov: 46 },
      future: { pos: [7, 2.2, 26], target: [-1, 4.2, -16], drift: [4, 2.8, 20], fov: 44 },
      impact: { pos: [-2, 1.9, 17], target: [-2.6, 3.4, -24], drift: [-1, 7.5, 25], fov: 46 },
    },
  },
  {
    kind: 'passage',
    id: 'finale',
    title: 'The next twenty years',
    subtitle: '2046',
    weight: 12,
    assets: ['earth', 'dna', 'mars', 'turbine', 'tree', 'man'],
    shots: [
      { pos: [-5, 1.5, 27], target: [0, 13, -110], drift: [-4, 1.7, 22], fov: 38 },
      { pos: [8, 2, 17], target: [0, 18, -110], drift: [11, 3, 13], fov: 42 },
      { pos: [17, 7, -2], target: [0, 22, -110], drift: [20, 10, -10], fov: 46 },
      { pos: [24, 18, -34], target: [0, 25, -110], drift: [20, 24, -38], fov: 52 },
      { pos: [10, 34, -36], target: [0, 25, -110], drift: [2, 36, -38], fov: 52 },
      { pos: [-12, 32, -36], target: [0, 25, -110], drift: [-18, 27, -34], fov: 52 },
      { pos: [-22, 16, -22], target: [0, 24, -110], drift: [-19, 10, -12], fov: 48 },
      { pos: [-10, 3.4, 10], target: [0, 20, -110], drift: [-6, 2.4, 16], fov: 42 },
      { pos: [0, 1.9, 22], target: [0, 17, -110], drift: [0, 1.8, 26], fov: 40 },
      { pos: [0, 1.7, 29], target: [0, 16, -110], drift: [0, 1.6, 36], fov: 40 },
    ],
  },
]

export const EXHIBITIONS = CHAPTERS.filter((c): c is Exhibition => c.kind === 'exhibition')
export const chapterIndex = (id: ChapterId) => CHAPTERS.findIndex((c) => c.id === id)

/** Scroll length of the whole journey, in hundreds of vh. */
export const TOTAL_WEIGHT = CHAPTERS.reduce((s, c) => s + c.weight, 0)

/** Global [start, end] of each chapter, 0..1. */
export const CHAPTER_RANGE: [number, number][] = (() => {
  let acc = 0
  return CHAPTERS.map((c) => {
    const start = acc / TOTAL_WEIGHT
    acc += c.weight
    return [start, acc / TOTAL_WEIGHT] as [number, number]
  })
})()
