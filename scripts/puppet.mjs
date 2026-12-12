// Joint coordinates are in the first cell of the supplied Xiaoyu animation sheet.
// Keep the feet on the baseline; each joint inherits the parent's local transform.
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas'

const atlas = await loadImage('art/keys.png')
const rad = Math.PI / 180,
  tau = 2 * Math.PI
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)))
const pulse = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
const path = (s) => new Path2D(s)
function piece(shape, x = 0, y = 0) {
  const canvas = createCanvas(362, 362),
    g = canvas.getContext('2d')
  g.clip(path(shape))
  g.drawImage(atlas, -x, -y)
  return canvas
}
const crown = piece('M115 0H220V26L197 29 182 31 154 34 143 45H115Z')
const face = piece(
  'M80 53L115 50 139 47 151 36 172 30 191 29 210 22H291L320 151 287 168 270 162Q260 184 234 183L228 178Q196 195 162 178L157 184Q131 178 122 162L81 167Z',
)
const bib = piece('M163 184L195 181 227 184 230 197 217 224 219 232H171L172 222 163 204Z')
const chest = piece('M158 186H233L225 209 219 230H172L165 209Z')
const skirt = piece(
  'M171 224H219L226 230 237 251 243 262 253 261 279 291 240 311 231 309 224 306 211 308 198 309 191 309 173 307 165 305 138 308 110 284 130 264 135 257 139 263 151 262Z',
)
const legs = [piece('M157 299H196V340H157Z'), piece('M197 299H235V340H197Z')]
const locks = [
  piece('M73 146H157L152 198 145 225 134 240 129 260 114 296H73Z'),
  piece('M237 146H318V291L270 295 260 271 258 246 245 223 234 184Z'),
]
const forelock = piece(
  'M132 168Q148 185 156 181Q171 215 137 212Z M232 181Q257 175 266 160L257 211Q226 217 232 181Z',
)

// Isolate the open palm, including its ink outline.
const palm = piece(
  'M119 546 Q116 539 126 541 Q119 524 134 535 Q136 522 142 537 Q146 521 149 541 Q162 533 154 551 L150 560 Q144 567 134 562 L129 554Q115 553 119 546Z'.replace(
    /5\d\d/g,
    (n) => Number(n) - 362,
  ),
  0,
  362,
)
const fingers = piece('M131 253 139 246 155 252 152 260 142 264 133 262Z')
const cuff = piece('M138 238L160 247 156 254 137 246Z')

export const counts = {
  idle: 75,
  blink: 75,
  wave: 75,
  happy: 75,
  sleep: 75,
  asleep: 75,
  wake: 75,
  enter: 75,
  cling: 75,
}
function pose(action, t) {
  const phase = t * tau
  const wave = action === 'wave' ? pulse(t, 0, 0.24, 0.73, 1) : 0
  const enter = action === 'enter' ? ease(t / 0.55) : 0
  const happy = action === 'happy' ? pulse(t, 0, 0.16, 0.75, 1) : 0
  const wake = action === 'wake' ? 1 : 0
  const startle = wake * pulse(t, 0, 0.11, 0.14, 0.35)
  const nap =
    action === 'sleep' ? ease(t / 0.9) : action === 'asleep' ? 1 : wake * (1 - ease(t / 0.14))
  const idle = action === 'idle' || action === 'cling' ? 1 : 0
  const blink = action === 'blink' ? pulse(t, 0.42, 0.455, 0.47, 0.515) : 0
  const breath = (1 - Math.cos(phase)) * 0.5
  const air = (start, end) => {
    const u = (t - start) / (end - start)
    return u < 0 || u > 1 ? 0 : 4 * u * (1 - u)
  }
  const jump = wake
    ? 0.77 * air(0.025, 0.28)
    : action === 'happy'
      ? air(0.14, 0.46) + 0.74 * air(0.56, 0.84)
      : 0
  const dip =
    action === 'happy'
      ? pulse(t, 0, 0.1, 0.14, 0.21) +
        pulse(t, 0.38, 0.46, 0.52, 0.62) +
        pulse(t, 0.77, 0.85, 0.89, 1)
      : 0
  const greeting = wave + enter
  return {
    lift:
      3 * nap * breath +
      (idle * 3 + 1) * breath -
      7 * nap +
      16 * jump -
      5 * dip +
      greeting * 2 +
      enter * 4,
    tilt:
      (1.8 * idle + 6 * (action === 'blink' ? 1 : 0)) * Math.sin(phase / 2) ** 2 +
      nap * (7 + 1.3 * Math.sin(phase)) -
      startle * 5 -
      greeting * (5 + 2 * Math.sin(phase * 2)) +
      happy * 3 * Math.sin(phase),
    shut: Math.max(
      idle * pulse(t, 0.48, 0.54, 0.57, 0.66),
      blink,
      wake * pulse(t, 0.29, 0.34, 0.36, 0.43),
      nap,
      happy,
      enter * 0.95,
    ),
    joy: happy + enter,
    smile: Math.max(greeting, happy, startle * 0.85),
    wave: greeting,
    swing: Math.sin(phase * 3) * greeting,
    hair:
      (1.65 * idle + 0.65) * Math.sin(phase) +
      greeting * 2 * Math.sin(2 * phase) +
      nap * Math.sin(phase * 2) * 1.5 +
      happy * 2 * Math.sin(phase * 2),
    spread: idle * breath * 1.7 + 2 * jump + happy,
    skirt: 2 * idle * Math.sin(phase) + happy * 6 * Math.sin(phase * 2) - nap * 1.5,
    nap,
    jump,
    happy: happy + startle * 0.68,
    t,
  }
}
function turn(g, x, y, a) {
  g.translate(x, y)
  g.rotate(a * rad)
  g.translate(-x, -y)
}
function paint(g, shape, fill, stroke, w = 1.4) {
  const p = path(shape)
  g.fillStyle = fill
  g.fill(p)
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = w
    g.stroke(p)
  }
}
function arm(g, side, p) {
  g.save()
  // Local Y follows the sleeve from shoulder to wrist.
  g.translate(195 + side * 27, 199)
  g.scale(-side, 1)
  const greeting = side < 0 ? p.wave : 0
  const raise = greeting * (73 + p.swing * 5) + p.happy * (45 + 42 * p.jump) - p.nap * 30
  g.rotate((24 + raise + p.spread * 0.8) * rad)
  const navy = '#16142f'
  // Fair both sleeve seams through the elbow with a common tangent.
  const bend = (4 + greeting * (57 + 12 * p.swing) + p.happy * 9 - p.nap * 33) * rad
  const point = (x, y) =>
    [x * Math.cos(bend) - y * Math.sin(bend), 24 + x * Math.sin(bend) + y * Math.cos(bend)].join(
      ' ',
    )
  const joint = 10 * Math.tan(bend / 2)
  const cloth = g.createLinearGradient(-10, 0, 10, 0)
  cloth.addColorStop(0, '#212248')
  cloth.addColorStop(0.6, '#38396c')
  cloth.addColorStop(1, '#262750')
  paint(
    g,
    [
      'M-11 0 Q-9 -9 6 -8 Q13 -7 11 4 L10 10 Q10',
      24 + joint,
      point(10, 13),
      'L',
      point(12, 23),
      'L',
      point(-12, 23),
      'L',
      point(-10, 13),
      'Q-10',
      24 - joint,
      '-10 10 Z',
    ].join(' '),
    cloth,
    navy,
  )
  g.translate(0, 24)
  g.rotate(bend)
  paint(g, 'M-11 16L11 16 11 20 -11 20Z', '#535388', navy, 1)
  g.translate(0, 21)
  if (greeting + p.happy > 0.45) {
    g.save()
    g.rotate(Math.PI + greeting * 0.2 * p.swing)
    g.scale(0.84, 0.84)
    g.drawImage(palm, -140, -199)
    g.restore()
  } else {
    g.save()
    g.rotate(-24 * rad)
    g.drawImage(fingers, -146, -249)
    g.restore()
  }
  g.save()
  g.rotate(-24 * rad)
  g.drawImage(cuff, -148, -245)
  g.restore()
  g.restore()
}
function eyes(g, p) {
  if (p.shut < 0.001) return
  for (const side of [-1, 1]) {
    g.save()
    g.translate(side === -1 ? 169 : 221, 149)
    g.scale(-side, 1)
    g.globalAlpha = ease(p.shut / 0.18)
    g.beginPath()
    g.moveTo(-23, -7)
    g.quadraticCurveTo(-7, -23, 12, -13)
    g.lineTo(21, 5)
    g.quadraticCurveTo(14, 18, -4, 16)
    g.quadraticCurveTo(-23, 14, -23, -7)
    g.clip()
    const edge = -15 + 24 * p.shut
    const curve = -5 * (1 - p.shut) + p.shut * (6 - 15 * p.joy)
    const skin = g.createLinearGradient(0, -16, 0, 16)
    skin.addColorStop(0, '#f8ded6')
    skin.addColorStop(0.66, '#fff0e8')
    skin.addColorStop(1, '#ffd9cf')
    paint(
      g,
      'M-25 -22H22V' + (edge + 2) + ' Q-3 ' + (edge + curve) + ' -25 ' + (edge - 2) + 'Z',
      skin,
    )
    if (p.shut > 0.6) {
      g.globalAlpha = (p.shut - 0.6) / 0.4
      paint(g, 'M-24 -17H22V18H-24Z', skin)
      g.globalAlpha = 1
    }
    g.strokeStyle = '#231722'
    g.lineWidth = 3.8
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(-21, edge - 2)
    g.quadraticCurveTo(-3, edge + curve, 14, edge + 1)
    g.stroke()
    g.restore()
  }
}
export function draw(name, frame) {
  const p = pose(name, frame / counts[name])
  const canvas = createCanvas(362, 362),
    g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  if (name === 'cling') {
    g.translate(182, 214)
    g.rotate((40 + 1.8 * Math.sin(p.t * tau)) * rad)
    g.translate(-195, -206)
  } else g.translate(-14, 12)
  const y = -p.lift
  g.save()
  g.translate(0, y)
  paint(
    g,
    'M124 146Q153 116 267 146L273 251Q270 285 217 264H165 Q106 296 117 234Z',
    '#414e92',
    '#191c3f',
  )
  for (const [i, layer] of locks.entries()) {
    g.save()
    // Rotate the hair roots with the head. Mask the atlas ears underneath the face.
    turn(g, 195, 184, p.tilt)
    g.clip(path('M64 176L120 160H271L325 177V320H64Z'))
    turn(g, i ? 251 : 139, 153, p.hair + (i ? -1 : 1) * p.spread)
    g.drawImage(layer, 0, 0)
    g.restore()
  }
  g.restore()
  for (const [i, leg] of legs.entries()) {
    g.save()
    g.translate(0, -p.jump * 22)
    turn(g, i ? 215 : 177, 301, (i ? -1 : 1) * p.jump * 24)
    g.drawImage(leg, 0, 0)
    g.restore()
  }
  g.save()
  g.translate(0, y * 0.83)
  g.drawImage(chest, 0, 0)
  g.save()
  turn(g, 195, 227, p.skirt)
  paint(g, 'M171 226L219 226 257 270Q197 288 133 270Z', '#27264c', '#18172f')
  g.drawImage(skirt, 0, 0)
  g.restore()
  if (name !== 'cling' && p.happy <= 0.26) arm(g, 1, p)
  if (name !== 'cling' && p.happy <= 0.26 && p.wave <= 0.18) arm(g, -1, p)
  g.restore()
  g.save()
  g.translate(0, y)
  turn(g, 195, 184, p.tilt)
  g.drawImage(forelock, 0, 0)
  g.save()
  turn(g, 190, 31, p.hair * 1.8 + p.spread)
  g.drawImage(crown, 0, 0)
  g.restore()
  g.drawImage(face, 0, 0)
  eyes(g, p)
  if (p.smile > 0.04) {
    g.save()
    g.translate(195, 171)
    g.scale(p.smile, p.smile)
    paint(g, 'M-7 -1Q0 -4 7 -1Q7 10 0 9 Q-7 9 -7 -1Z', '#ed9694', '#632938')
    g.restore()
  }
  g.restore()
  if (p.wave > 0.18 || p.happy > 0.26) {
    g.save()
    g.translate(0, y * 0.83)
    arm(g, -1, p)
    if (p.happy > 0.26) arm(g, 1, p)
    g.restore()
  }
  g.save()
  g.translate(0, y * 0.83)
  g.drawImage(bib, 0, 0)
  g.restore()
  if (name === 'cling') {
    g.resetTransform()
    paint(g, 'M132 173Q147 148 170 151L170 175Q148 178 139 199Z', '#30315f', '#171834')
    paint(
      g,
      'M202 214Q226 219 216 243Q205 259 178 256L178 230Q204 234 202 214Z',
      '#30315f',
      '#171834',
    )
    for (const side of [-1, 1]) {
      g.save()
      g.translate(167, 202 + side * 41)
      g.rotate(-Math.PI / 2)
      g.scale(1.18, 1.18)
      // The two forearms approach the gripping hands from opposite sides.
      g.save()
      if (side < 0) g.rotate(-0.85)
      g.translate(0, side < 0 ? -1 : 4)
      g.scale(1, -side)
      paint(g, 'M-12 -17 Q0 -14 12 -17 L13 -9 H-13Z', '#494876', '#171834')
      paint(g, 'M-11 -15 Q0 -12 11 -15', 'transparent', '#d8caab', 1)
      paint(
        g,
        'M-13 -12 Q0 -9 13 -12 Q18 -8 14 -5 Q17 1 11 2 Q8 6 5 2 Q0 6 -5 2 Q-10 6 -12 2 Q-18 1 -14 -5 Q-18 -8 -13 -12Z',
        '#fffafa',
        '#262440',
      )
      g.restore()
      paint(
        g,
        'M-15 4 C-16 -12 15 -12 15 4 Q14 11 9 7 Q5 14 0 9 Q-5 14 -9 8 Q-15 10 -15 4Z',
        '#ffebe0',
        '#281e30',
        1.9,
      )
      paint(g, 'M-9 8L-9 3M0 9V4M9 7V3', 'transparent', '#845d62', 1.4)
      g.restore()
    }
  }
  if (p.nap) {
    g.globalAlpha = p.nap * Math.sin(Math.PI * p.t) ** 2
    g.font = 'bold 23px sans-serif'
    g.fillStyle = '#92bdff'
    g.fillText('z', 286, 112 - 28 * p.t)
    g.fillText('Z', 301, 89 - 42 * p.t)
  }
  return canvas
}
