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
    title: 'Entre deux mondes',
    subtitle: 'Arrivée',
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
    title: 'Intelligence artificielle',
    subtitle: 'Des machines qui apprennent',
    weight: 9.5,
    assets: ['man'],
    past: {
      headline: 'Les machines ont commencé à apprendre par l’exemple',
      milestones: [
        { year: 2012, title: 'La percée de l’apprentissage profond', text: 'AlexNet remporte haut la main ImageNet, le grand concours de reconnaissance d’images.' },
        { year: 2017, title: 'Le Transformer', text: '« Attention Is All You Need » présente l’architecture des modèles de langage modernes.' },
        { year: 2022, title: 'L’IA générative pour tous', text: 'ChatGPT ouvre l’IA conversationnelle au monde entier.' },
      ],
    },
    why: 'Il n’était plus nécessaire de dicter chaque règle aux ordinateurs. En apprenant des données, ils ont traduit des langues, lu des images médicales et prédit, avec AlphaFold, la forme de plus de 200 millions de protéines.',
    future: {
      headline: 'Le savoir sans frontières',
      milestones: [
        { year: 2030, title: 'Un tuteur pour chacun', text: 'Un enseignement patient, adapté, dans toutes les langues parlées.' },
        { year: 2038, title: 'Le raisonnement scientifique partagé', text: 'De petites équipes éprouvent des idées autrefois réservées aux grands laboratoires.' },
        { year: 2046, title: 'Apprendre, un bien commun', text: 'L’éducation rejoint chacun, où qu’il vive, à tout âge.' },
      ],
    },
    impact: 'L’avenir d’un enfant dépendrait de sa curiosité, et non plus de la distance qui le sépare de l’école.',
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
    title: 'Médecine',
    subtitle: 'Le code de la vie',
    weight: 9.5,
    assets: ['syringe', 'dna', 'heart', 'man'],
    past: {
      headline: 'Nous avons appris à lire le vivant, puis à le corriger',
      milestones: [
        { year: 2012, title: 'CRISPR-Cas9', text: 'Une défense bactérienne devient un outil programmable pour couper l’ADN.' },
        { year: 2020, title: 'Les vaccins à ARN messager', text: 'Les premiers sont autorisés moins d’un an après le séquençage du coronavirus.' },
        { year: 2023, title: 'Première thérapie CRISPR', text: 'Casgevy est autorisé contre la drépanocytose et la bêta-thalassémie.' },
      ],
    },
    why: 'Un vaccin pouvait être conçu en quelques jours à partir d’une séquence génétique. Et pour la première fois, une maladie héréditaire pouvait être traitée en corrigeant les propres cellules du patient.',
    future: {
      headline: 'Une médecine écrite pour chacun',
      milestones: [
        { year: 2030, title: 'Des thérapies accordées au génome', text: 'Le médicament et la dose choisis selon la biologie du patient.' },
        { year: 2038, title: 'Les maladies génétiques corrigées tôt', text: 'L’erreur d’une seule lettre, réparée avant les premiers symptômes.' },
        { year: 2046, title: 'La prévention d’abord', text: 'La maladie détectée, et prise de vitesse, des années à l’avance.' },
      ],
    },
    impact: 'Un diagnostic pourrait marquer le début d’une réparation, et des familles cesseraient d’hériter de la même maladie.',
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
    title: 'Espace',
    subtitle: 'D’observateurs à voyageurs',
    weight: 14,
    assets: ['falcon', 'rover', 'jwst', 'ship', 'astronaut'],
    beats: { intro: [0, 0.13], past: [0.13, 0.4], why: [0.4, 0.48], shift: [0.48, 0.57] },
    past: {
      headline: 'Nos yeux et nos roues sont partis devant nous',
      milestones: [
        { year: 2015, at: 0.145, title: 'Les fusées reviennent', text: 'Le premier étage d’une Falcon 9 se pose debout après un lancement orbital.' },
        { year: 2021, at: 0.22, title: 'Perseverance sur Mars', text: 'L’astromobile se pose dans le cratère Jezero ; Ingenuity réalise le premier vol motorisé sur une autre planète.' },
        { year: 2022, at: 0.312, title: 'Les premières images de Webb', text: 'Le télescope spatial James-Webb révèle des galaxies de l’univers jeune.' },
      ],
    },
    why: 'Les étages réutilisables ont fait baisser le prix de l’orbite. Webb a remonté plus de 13 milliards d’années, tandis qu’une astromobile prélevait des roches qui gardent peut-être la trace d’une vie ancienne.',
    future: {
      headline: 'Les premiers pas, puis un foyer',
      milestones: [
        { year: 2033, title: 'Le voyage habité', text: 'Un équipage international fait route vers Mars.' },
        { year: 2039, title: 'Un avant-poste permanent', text: 'Des abris bâtis dans le sol martien, et l’eau tirée de la glace enfouie.' },
        { year: 2046, title: 'Un second horizon', text: 'Des serres, des laboratoires et une petite communauté.' },
      ],
    },
    impact: 'Apprendre à vivre de presque rien nous apprendrait à recycler chaque goutte et chaque souffle, sur Mars comme sur Terre.',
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
    title: 'Énergie',
    subtitle: 'La puissance d’une étoile',
    weight: 9.5,
    assets: ['turbine', 'man'],
    past: {
      headline: 'Le soleil et le vent sont entrés dans le quotidien',
      milestones: [
        { year: 2010, title: 'Le prix du solaire commence à chuter', text: 'En 2023, l’électricité des nouvelles grandes centrales solaires coûte environ 90 % de moins.' },
        { year: 2022, title: 'L’allumage de la fusion', text: 'Le National Ignition Facility tire d’une réaction de fusion plus d’énergie que ses lasers n’en ont apporté à la cible.' },
        { year: 2023, title: '30 % de renouvelable', text: 'Les énergies renouvelables dépassent 30 % de la production mondiale d’électricité.' },
      ],
    },
    why: 'L’énergie propre a cessé d’être un sacrifice : elle est devenue, dans la majeure partie du monde, la nouvelle électricité la moins chère. Et, un instant, dans un laboratoire, nous avons allumé une étoile.',
    future: {
      headline: 'Une civilisation portée par la fusion',
      milestones: [
        { year: 2032, title: 'Des centrales à gain net', text: 'Des réacteurs pilotes injectent l’électricité de fusion dans un réseau.' },
        { year: 2040, title: 'L’abondance propre', text: 'Soleil, vent, stockage et fusion se partagent la charge.' },
        { year: 2046, title: 'L’énergie sans le prix du carbone', text: 'Dessalement, recyclage et captage du carbone à grande échelle.' },
      ],
    },
    impact: 'La lumière, l’eau potable et la chaleur pour chaque ville, sans en laisser la facture à la génération suivante.',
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
    title: 'Corps humain',
    subtitle: 'Quand la pensée devient mouvement',
    weight: 9.5,
    assets: ['man', 'violetArm', 'robotArm'],
    past: {
      headline: 'La pensée a appris à mouvoir les machines',
      milestones: [
        { year: 2006, title: 'BrainGate', text: 'Une personne paralysée déplace un curseur grâce à un implant cérébral.' },
        { year: 2012, title: 'Le geste robotique', text: 'Deux personnes tétraplégiques guident un bras robotisé par leurs signaux neuronaux.' },
        { year: 2016, title: 'Le toucher artificiel', text: 'Par stimulation cérébrale, un homme paralysé perçoit le toucher d’une main robotisée.' },
        { year: 2023, title: 'La parole retrouvée', text: 'Des implants transforment l’intention de parler en texte et en voix.' },
      ],
    },
    why: 'Une lésion avait rompu le chemin entre l’intention et le geste. Les ingénieurs en ont trouvé un autre, et des personnes privées d’autonomie ont pu de nouveau agir sur le monde.',
    future: {
      headline: 'Le mouvement et la sensation, retrouvés',
      milestones: [
        { year: 2031, title: 'Des neuroprothèses au quotidien', text: 'Sans fil, durables, posées comme tout autre dispositif médical.' },
        { year: 2038, title: 'Des mains qui ressentent', text: 'La pression, la texture et la chaleur reviennent par la même voie.' },
        { year: 2046, title: 'Un pont sur la moelle épinière', text: 'Les signaux franchissent la lésion jusqu’aux muscles du corps.' },
      ],
    },
    impact: 'Tenir une main, et la sentir serrer la sienne. L’autonomie mesurée en instants ordinaires.',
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
    title: 'Environnement',
    subtitle: 'Le seul foyer que nous connaissions',
    weight: 11,
    assets: ['earth', 'tree', 'turbine', 'man'],
    past: {
      headline: 'Nous avons vu sa fragilité, et décidé d’agir',
      milestones: [
        { year: 2015, title: 'L’accord de Paris', text: 'Les nations s’engagent à contenir le réchauffement nettement sous 2 °C.' },
        { year: 2022, title: 'Le cadre de Kunming-Montréal', text: 'Un objectif : protéger 30 % des terres et des mers d’ici 2030.' },
        { year: 2023, title: 'Le traité sur la haute mer', text: 'Un cadre juridique pour protéger la vie des eaux internationales est adopté.' },
      ],
    },
    why: 'Des règles communes peuvent réussir : la couche d’ozone se reconstitue parce que le monde a banni les substances qui la détruisaient. Cette preuve a changé le sens du mot « protéger ».',
    future: {
      headline: 'Une planète vivante, reconstruite',
      milestones: [
        { year: 2030, title: 'Les forêts reviennent', text: 'Les forêts natives restaurées à l’échelle des continents.' },
        { year: 2038, title: 'Les océans se rétablissent', text: 'Les mers protégées se repeuplent.' },
        { year: 2046, title: 'Des villes dans la nature', text: 'Des bâtiments qui abritent, purifient et poussent.' },
      ],
    },
    impact: 'Un air pur et des paysages vivants, pour décor ordinaire d’une vie humaine.',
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
    title: 'Les vingt prochaines années',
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
