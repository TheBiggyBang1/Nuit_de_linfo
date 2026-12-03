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
    assets: ['earth'],
    // offsets are relative to HALL_POSITION.prologue (0, 0, 60)
    shots: [
      { pos: [0, 46, 172], target: [0, 41, 110], drift: [-6, 45, 160], fov: 40 },
      { pos: [-24, 43, 138], target: [2, 40, 108], drift: [-27, 42, 126] },
      { pos: [-30, 38, 104], target: [-2, 32, 60], drift: [-26, 34, 92] },
      { pos: [-14, 24, 66], target: [0, 8, -18], drift: [-10, 20, 56] },
      { pos: [-5, 11, 34], target: [0, 8, -18], drift: [-2, 8.5, 24] },
      { pos: [0, 5.4, 12], target: [0, 8.4, -18], drift: [0, 5.2, 4] },
    ],
  },
  {
    kind: 'exhibition',
    id: 'ai',
    number: 1,
    title: 'Artificial Intelligence',
    subtitle: 'Machines that learn',
    weight: 9.5,
    assets: [],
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
      intro: { pos: [0, 4.2, 21.5], target: [0, 5.6, 0], drift: [0, 4.4, 18.5] },
      past: { pos: [-4, 5.2, 15.5], target: [0, 5.6, 0], drift: [-1, 5.6, 14] },
      why: { pos: [6, 7.2, 12], target: [0, 5.6, 0], drift: [8, 7.4, 10.5] },
      shift: { pos: [10, 4, 10.5], target: [0, 5.8, 0], drift: [9, 5, 13] },
      future: { pos: [4, 6.8, 18], target: [0, 5.8, 0], drift: [-2, 7.4, 18.5] },
      impact: { pos: [-11, 10.5, 16], target: [0, 4.6, 0], drift: [-15, 8, 8] },
    },
  },
  {
    kind: 'exhibition',
    id: 'medicine',
    number: 2,
    title: 'Medicine',
    subtitle: 'The code of life',
    weight: 9.5,
    assets: ['syringe', 'dna'],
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
      intro: { pos: [2, 4, 21.5], target: [0, 5.6, 0], drift: [1, 4.4, 18.5] },
      past: { pos: [-5, 5.6, 11.5], target: [0, 5.8, 0], drift: [-2.5, 5.2, 10.5] },
      why: { pos: [4.5, 4.4, 10.5], target: [0, 5.6, 0], drift: [6, 4.8, 10] },
      shift: { pos: [8, 5.6, 10.5], target: [0, 5.8, 0], drift: [7.5, 6.4, 11.5] },
      future: { pos: [3, 7, 11], target: [0, 6.4, 0], drift: [-3, 6.4, 10] },
      impact: { pos: [-9, 8.6, 11.5], target: [0, 6, 0], drift: [-14, 8, 6] },
    },
  },
  {
    kind: 'exhibition',
    id: 'space',
    number: 3,
    title: 'Space',
    subtitle: 'From observers to travellers',
    weight: 11,
    assets: ['jwst', 'mars', 'rover'],
    past: {
      headline: 'We sent our eyes and wheels ahead of us',
      milestones: [
        { year: 2015, title: 'Rockets return', text: 'A Falcon 9 booster lands upright after an orbital launch.' },
        { year: 2021, title: 'Perseverance on Mars', text: 'The rover lands in Jezero crater; Ingenuity makes the first powered flight on another planet.' },
        { year: 2022, title: 'Webb’s first images', text: 'The James Webb Space Telescope reveals galaxies from the early universe.' },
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
      intro: { pos: [4, 9, 28], target: [0, 11, 0], drift: [2, 9.6, 23] },
      past: { pos: [-9, 12, 14], target: [0, 11.4, 0], drift: [-5, 13, 13.5] },
      why: { pos: [5.5, 3, 11.5], target: [0.4, 2, 1.5], drift: [8, 2.6, 9.5] },
      shift: { pos: [12, 4, 11], target: [0, 4, -2], drift: [10, 5.4, 15] },
      future: { pos: [4, 4.6, 18], target: [-0.6, 3.6, -3], drift: [-3, 5, 16.5] },
      impact: { pos: [-13, 8, 14], target: [0, 3.4, -3], drift: [-18, 7, 5] },
    },
  },
  {
    kind: 'exhibition',
    id: 'energy',
    number: 4,
    title: 'Energy',
    subtitle: 'The power of a star',
    weight: 9.5,
    assets: ['turbine'],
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
      intro: { pos: [-2, 4, 21.5], target: [0, 5.4, 0], drift: [-1, 4, 19] },
      past: { pos: [-8, 3.2, 14], target: [0, 5, 0], drift: [-5, 3.4, 14] },
      why: { pos: [7, 6, 13], target: [0, 4.6, 0], drift: [9.5, 5.4, 12] },
      shift: { pos: [11, 5, 12], target: [0, 4.6, 0], drift: [10, 7, 13] },
      future: { pos: [4, 8.6, 14.5], target: [0, 4.6, 0], drift: [-3, 8.2, 14] },
      impact: { pos: [-11, 11, 17], target: [0, 4, 0], drift: [-17, 8, 7] },
    },
  },
  {
    kind: 'exhibition',
    id: 'body',
    number: 5,
    title: 'Human Body',
    subtitle: 'Where thought becomes motion',
    weight: 9.5,
    assets: [],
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
      intro: { pos: [0, 3.6, 21.5], target: [0, 5, 0], drift: [0, 4.2, 18] },
      past: { pos: [-4, 6.4, 11.5], target: [0, 5.6, 0], drift: [-1.5, 7, 10] },
      why: { pos: [3, 8.2, 7.5], target: [0, 7.4, 0], drift: [4, 7.4, 8] },
      shift: { pos: [7.5, 5.5, 11], target: [0.8, 5.4, 0], drift: [5, 5.4, 12.5] },
      future: { pos: [3.4, 5.6, 13], target: [1.6, 5.2, 0], drift: [1, 5.8, 11.5] },
      impact: { pos: [-3.5, 6, 9.5], target: [2.2, 5.2, 0.6], drift: [-9, 6.4, 8.5] },
    },
  },
  {
    kind: 'exhibition',
    id: 'environment',
    number: 6,
    title: 'Environment',
    subtitle: 'The only home we know',
    weight: 11,
    assets: ['earth', 'birch', 'turbine'],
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
      intro: { pos: [0, 5, 21.5], target: [0, 7.6, 0], drift: [0, 5.6, 18.5] },
      past: { pos: [-7, 7.6, 13], target: [0, 7.4, 0], drift: [-4, 8.2, 12.5] },
      why: { pos: [5, 6.6, 12], target: [0, 7.2, 0], drift: [7.5, 6, 11.5] },
      shift: { pos: [12, 4.4, 12], target: [0, 5, 0], drift: [10, 4, 17] },
      future: { pos: [4, 4.2, 21], target: [0, 4.6, -2], drift: [-3, 4.8, 18.5] },
      impact: { pos: [-12, 9, 22], target: [0, 4, -2], drift: [-5, 16, 25] },
    },
  },
  {
    kind: 'passage',
    id: 'finale',
    title: 'The next twenty years',
    subtitle: '2046',
    weight: 12,
    assets: ['earth', 'dna', 'mars', 'turbine', 'birch'],
    // local to HALL_POSITION.finale; Earth sits at its origin
    shots: [
      { pos: [-4, -44, 118], target: [0, -8, 0], drift: [-2, -22, 96] },
      { pos: [10, -6, 62], target: [0, 0, 0], drift: [14, -2, 58] },
      { pos: [18, 4, 50], target: [0, 0, 0], drift: [20, 7, 47] },
      { pos: [20, 10, 44], target: [0, 0, 0], drift: [16, 12, 45] },
      { pos: [10, 14, 44], target: [0, 0, 0], drift: [4, 13, 46] },
      { pos: [-2, 10, 45], target: [0, 0, 0], drift: [-6, 8, 46] },
      { pos: [-10, 5, 46], target: [0, 0, 0], drift: [-9, 3, 49] },
      { pos: [-6, 2, 52], target: [0, 0, 0], drift: [-3, 1, 56] },
      { pos: [0, 0, 60], target: [0, 0, 0], drift: [0, 0, 66] },
      { pos: [0, 0, 72], target: [0, 0, 0], drift: [0, 0, 80] },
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
