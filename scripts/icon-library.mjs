import { icons } from 'lucide'
import fs from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
const themes = [
  [
    'code',
    'Mist Code',
    '729BC3',
    'StickyNote WandSparkles Pin TriangleAlert ShieldAlert Cpu SquareCode MessageCircleQuestion FlaskConical ListChecks',
    'Code Terminal Play Settings FileCode Network Database Bug CircleX Rocket GitBranch TestTube',
    'Braces Binary CircuitBoard Cable',
  ],
  [
    'academy',
    'Blue Academy',
    '788FCE',
    'Notebook PenTool Bookmark CircleAlert OctagonAlert Lightbulb Presentation CircleHelp PencilRuler GraduationCap',
    'BookOpen Sigma Calculator ChartLine Microscope Brain ClipboardCheck KeyRound Highlighter BookMarked Telescope Ruler',
    'School Library Radical Pi',
  ],
  [
    'workshop',
    'Workshop',
    '609EAA',
    'Clipboard Hammer Flag Construction ShieldX Blocks Workflow MessageSquareMore Wrench PackageCheck',
    'ListTodo DraftingCompass Boxes CodeXml ChartNoAxesCombined GitCommitHorizontal BugPlay Drill Send Gauge CalendarClock History',
    'Cog Factory Milestone Layers',
  ],
  [
    'diary',
    'Sunny Diary',
    'E7A9AE',
    'NotebookPen Sun Heart CloudRain Flame Flower2 Image MessageCircleHeart PenLine Album',
    'CalendarDays CloudSun Smile MapPin Utensils Camera Plane Music Book CupSoda Star Images',
    'PawPrint Cat Coffee Cloud',
  ],
  [
    'essay',
    'Quiet Sea',
    '719BD8',
    'Feather Sparkles Moon CloudLightning Waves Shell Quote MessageCircle Pen WavesLadder',
    'BrainCircuit LampDesk Puzzle Hourglass TextQuote Leaf Rainbow MoonStar Mail Sailboat Wind Sunset',
    'Fish Droplets Star Orbit',
  ],
  [
    'guide',
    'Pocket Guide',
    '6389B2',
    'FileText Compass BadgeCheck AlertCircle Ban Map BookOpenCheck CircleQuestionMark ClipboardPen ListOrdered',
    'Package Download Plug SlidersHorizontal SquareTerminal Settings2 FileCode2 Info CheckCheck LifeBuoy ArchiveRestore RotateCcw',
    'Signpost Keyboard FolderOpen Route',
  ],
]
const common = 'note tip important warning danger concept example question exercise summary'.split(
  ' ',
)
const special = [
  'code terminal run config file api database debug error deploy version test',
  'definition formula derive chart experiment think practice answer focus review expand measure',
  'requirements design architecture development progress commit issue fix release optimize plan review',
  'date weather mood place food camera travel music reading joy favorite memory',
  'think inspiration fragment memory quote insight dream night letter distance pause end',
  'prepare install connect config command parameter demo notice check trouble backup restore',
]
const sample = process.argv.includes('--sample')
const out = sample ? '.cache/icon-sample' : 'src/assets/writing'
fs.mkdirSync(out, { recursive: true })
fs.mkdirSync('.cache', { recursive: true })
const rows = []
const sheet = createCanvas(720, 528),
  g = sheet.getContext('2d')
g.fillStyle = '#f3f7fc'
g.fillRect(0, 0, 720, 528)
for (const [i, [id, name, color, bases, extras, decor]] of themes.entries()) {
  const keys = [...common, ...special[i].split(' '), 'start', 'break', 'accent', 'finish']
  const names = (bases + ' ' + extras + ' ' + decor).split(' ')
  const y = 88 * i
  g.fillStyle = '#263e57'
  g.font = 'bold 18px Arial'
  g.fillText(name, 24, y + 40)
  g.font = '14px Arial'
  g.fillText(id, 24, y + 61)
  fs.mkdirSync(out + '/' + id, { recursive: true })
  for (const [j, key] of keys.entries()) {
    const col = [5, 1, 10, 22].indexOf(j)
    if (sample && col < 0) continue
    const icon = icons[names[j]]
    if (!icon) {
      console.error(names[j])
      process.exitCode = 1
      continue
    }
    const raw = icon
      .map(
        ([tag, attrs]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(attrs)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('')
    const charm = [
      'M17 3l2 1 2-3m-1 6 3-2',
      'M20 1q0 3-3 3 3 0 3 3 0-3 3-3-3 0-3-3',
      'M17 4l2-2 2 2-2 2zM22 7l1-1',
      'M20 7C11 2 20 0 20 3 22-1 26 3 20 7',
      'M16 5q2-2 4 0t3-1M20 1l.1.2',
      'M17 5l2-3 1 4 3-2',
    ][i]
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(0 3) scale(.84)" stroke-width="2.08" fill="#' +
      color +
      '" fill-opacity=".16">' +
      raw +
      '</g><path d="M5 22Q10 20.8 16 22m1.8-.4.3.1" stroke-width="1.15" opacity=".75"/><path stroke-width="1.45" d="' +
      charm +
      '" stroke="#' +
      color +
      '"/></svg>'
    fs.writeFileSync(out + '/' + id + '/' + key + '.svg', svg)
    rows.push({ id, name, key, color, svg })
    if (col >= 0) {
      const x = 215 + col * 125
      g.fillStyle = '#ffffff'
      g.beginPath()
      g.roundRect(x - 48, y + 6, 105, 76, 13)
      g.fill()
      g.drawImage(
        await loadImage(
          Buffer.from(svg.replace('currentColor', '#' + color).replaceAll('="24"', '="80"')),
        ),
        x - 13,
        y + 14,
        36,
        36,
      )
      g.fillStyle = '#486076'
      g.textAlign = 'center'
      g.fillText(key, x + 5, y + 69)
      g.textAlign = 'left'
    }
  }
}
fs.writeFileSync('.cache/sample-icons.png', sheet.toBuffer('image/png'))
fs.copyFileSync('node_modules/lucide/LICENSE', out + '/LICENSE')
fs.writeFileSync(
  out + '/index.json',
  JSON.stringify(
    rows.map(({ id, key, color, name }) => ({ id, key, color, name })),
    null,
    2,
  ),
)
console.log(rows.length)
