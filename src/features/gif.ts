// GIF delays use centiseconds. Decode frames separately from the display clock.
export function animate(img: HTMLImageElement, url: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let cancel = () => {}
  async function run(path: string) {
    cancel()
    if (
      !ctx ||
      !('ImageDecoder' in window) ||
      !path.startsWith('/xiaoyu/') ||
      !path.endsWith('.gif')
    )
      return
    const abort = new AbortController()
    let decoder: ImageDecoder | undefined
    let raf = 0
    cancel = () => {
      abort.abort()
      cancelAnimationFrame(raf)
      decoder?.close()
      canvas.remove()
      img.style.opacity = ''
    }
    try {
      const data = await (await fetch(path, { signal: abort.signal })).arrayBuffer()
      if (abort.signal.aborted) return
      decoder = new ImageDecoder({ data, type: 'image/gif' })
      await decoder.tracks.ready
      const active = decoder
      const count = active.tracks.selectedTrack!.frameCount
      let start = 0,
        last = -1
      async function tick(now: number) {
        if (abort.signal.aborted || !ctx) return
        start ||= now
        const index = Math.floor(((now - start) * 30) / 1000) % count
        if (index !== last) {
          try {
            const { image } = await active.decode({ frameIndex: index })
            if (abort.signal.aborted) {
              image.close()
              return
            }
            if (last < 0) {
              canvas.width = image.displayWidth
              canvas.height = image.displayHeight
              canvas.style.cssText =
                'position:absolute;inset:0;width:100%;height:auto;pointer-events:none'
              img.after(canvas)
              img.style.opacity = '0'
            }
            ctx.globalCompositeOperation = 'copy'
            ctx.drawImage(image, 0, 0)
            image.close()
            last = index
          } catch {
            if (!abort.signal.aborted) cancel()
            return
          }
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    } catch {
      if (!abort.signal.aborted) cancel()
    }
  }
  run(url)
  return { update: run, destroy: () => cancel() }
}
