import sharp from 'sharp'
import gifenc from 'gifenc'
import { writeFileSync } from 'node:fs'
import { draw, counts } from './puppet.mjs'
const dir = 'public/xiaoyu/'
const gifDelay = (i) => 10 * (Math.round(((i + 1) * 100) / 30) - Math.round((i * 100) / 30))
const size = 240
const { GIFEncoder, quantize, applyPalette } = gifenc
const still = draw('idle', 0).toBuffer('image/png')
await sharp(still)
  .webp({ quality: 95 })
  .toFile(dir + 'still.webp')
await sharp(still)
  .extract({ left: 52, top: 10, width: 258, height: 203 })
  .rotate(12, { background: '#00000000' })
  .webp()
  .toFile(dir + 'peek.webp')
// Shared palette prevents colors from flickering frame to frame.
const sample = await sharp(still).ensureAlpha().raw().toBuffer()
const palette = quantize(new Uint8Array(sample), 255)
const transparentIndex = palette.length
const colors = [...palette, [0, 0, 0]]
for (const [name, count] of Object.entries(counts)) {
  const timeline = Array.from(
    { length: count },
    (_, i) => Math.round(((i + 1) * 1000) / 30) - Math.round((i * 1000) / 30),
  )
  if (name === 'cling')
    await sharp(draw(name, 0).toBuffer('image/png'))
      .webp()
      .toFile(dir + 'cling-still.webp')
  const gif = GIFEncoder()
  const frames = []
  let clipped = false
  for (let i = 0; i < count; i++) {
    const ctx = draw(name, i).getContext('2d')
    const frame = ctx.getImageData(0, 0, 362, 362).data
    for (let x = 0; x < 362; x++)
      if (frame[x * 4 + 3] > 128 || frame[(361 * 362 + x) * 4 + 3] > 128) clipped = true
    const img = sharp(frame, { raw: { width: 362, height: 362, channels: 4 } })
    const rgba = await img.clone().resize(size).raw().toBuffer()
    const indices = applyPalette(new Uint8Array(rgba), palette)
    for (let n = 0; n < indices.length; n++)
      if (rgba[n * 4 + 3] < 128) indices[n] = transparentIndex
    gif.writeFrame(indices, size, size, {
      palette: i === 0 ? colors : undefined,
      delay: gifDelay(i),
      transparent: true,
      transparentIndex,
      dispose: 2,
      repeat: 0,
    })
    frames.push(await img.png({ compressionLevel: 1 }).toBuffer())
  }
  if (clipped) throw Error('角色超出画布 ' + name)
  gif.finish()
  writeFileSync(dir + name + '.gif', gif.bytes())
  await sharp(frames, { join: { animated: true } })
    .webp({ loop: 0, delay: timeline, quality: 87, effort: 2 })
    .toFile(dir + name + '.webp')
  for (const format of ['gif', 'webp']) {
    const meta = await sharp(dir + name + '.' + format, { animated: true }).metadata()
    console.log(
      name,
      format,
      meta.pages,
      meta.delay.reduce((a, b) => a + b, 0),
    )
    if (
      !meta.hasAlpha ||
      meta.pages !== count ||
      !meta.delay.every((ms, i) => ms === (format === 'gif' ? gifDelay(i) : timeline[i]))
    )
      throw Error('帧校验失败 ' + name)
  }
}
