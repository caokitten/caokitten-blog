const mathSizes = new ResizeObserver((entries) => {
  const formulas = new Set<HTMLElement>()
  for (const { target } of entries) {
    const formula = target.closest<HTMLElement>('span.equation')
    if (formula) formulas.add(formula)
  }
  for (const formula of formulas) {
    const math = formula.firstElementChild!
    formula.classList.toggle('wide', math.clientWidth > formula.clientWidth)
  }
})
for (const math of document.querySelectorAll('.prose span.equation > .katex')) {
  mathSizes.observe(math)
  mathSizes.observe(math.parentElement!)
}

for (const el of document.querySelectorAll<HTMLElement>('.prose [data-tex], .pictures img')) {
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  el.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      el.click()
    }
  }
  el.onclick = async () => {
    if (el instanceof HTMLImageElement) {
      if (!el.naturalWidth) return
      const [{ default: PhotoSwipe }] = await Promise.all([
        import('photoswipe'),
        import('photoswipe/style.css'),
      ])
      const group = Array.from(el.closest('.pictures')!.querySelectorAll('img')).filter(
        (i) => i.naturalWidth,
      )
      new PhotoSwipe({
        index: group.indexOf(el),
        dataSource: group.map((i) => ({
          src: i.src,
          width: i.naturalWidth,
          height: i.naturalHeight,
          alt: i.alt,
        })),
      }).init()
    } else {
      try {
        await navigator.clipboard.writeText(el.dataset.tex!)
        el.classList.add('copied')
        setTimeout(() => el.classList.remove('copied'), 1100)
      } catch {
        window.prompt('复制 LaTeX', el.dataset.tex)
      }
    }
  }
}
