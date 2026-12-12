<script lang="ts">
  import { animate } from './gif'
  import { onMount } from 'svelte'
  export let phrases: Record<string, string>
  export let animations: Record<string, string>
  export let portrait = false
  let ready = false,
    reduced = false,
    hidden = false,
    muted = false,
    paused = false,
    position = 0,
    top = 0,
    width = 88,
    narrow = false
  let motion = 'idle',
    message = '',
    lastBubble = 0,
    busyUntil = 0,
    lastMove = Date.now(),
    status = '',
    server = '',
    latest: string | null | undefined
  let leaving = false
  let timer: ReturnType<typeof setTimeout>
  function bubble(text: string, auto = false) {
    if (
      muted ||
      reduced ||
      portrait ||
      hidden ||
      !text ||
      (auto && (narrow || Date.now() - lastBubble < 90000))
    )
      return
    message = text
    lastBubble = Date.now()
    clearTimeout(timer)
    timer = setTimeout(() => (message = ''), 3000)
  }
  let ignoreSleep = false
  const durations = { sleep: 2500, wake: 2500, happy: 2500, wave: 2500, enter: 900 }
  let drag: { id: number; x: number; y: number; left: number; top: number } | null = null
  let moved = false,
    placed = false
  function place(x: number, y: number) {
    position = Math.max(0, Math.min(innerWidth - width, x))
    top = Math.max(0, Math.min(innerHeight - width - 30, y))
  }
  function start(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || leaving) return
    moved = false
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: position, top }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function slide(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < 5) return
    moved = placed = true
    message = ''
    place(drag.left + dx, drag.top + dy)
  }
  function stop(e: PointerEvent) {
    if (drag?.id === e.pointerId) drag = null
  }
  function play(name: keyof typeof durations) {
    if (leaving) return
    motion = name
    busyUntil = Date.now() + durations[name]
  }
  function enter(e: MouseEvent) {
    if (moved && e.detail) {
      e.preventDefault()
      return
    }
    if (reduced || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (leaving) return
    play('enter')
    leaving = true
    setTimeout(() => location.assign('/xiaoyu/'), durations.enter)
  }
  function wake() {
    if (motion !== 'sleep' && motion !== 'asleep') return
    lastMove = Date.now()
    ignoreSleep = server === 'sleep'
    play('wake')
  }
  function hover() {
    if (!portrait && motion !== 'happy') {
      play('happy')
      message = ''
    }
  }
  function collapse() {
    hidden = true
    localStorage.fishHidden = String(hidden)
    message = ''
  }
  onMount(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const resize = () => {
      const margin = document.querySelector('main')!.getBoundingClientRect().left
      width = margin >= 140 ? 240 : margin >= 90 ? 152 : 88
      narrow = margin < width
      place(placed ? position : 8, placed ? top : innerHeight)
      reduced = media.matches
    }
    resize()
    hidden = !portrait && localStorage.fishHidden === 'true'
    muted = localStorage.fishMuted === 'true'
    ready = true
    const move = () => (lastMove = Date.now())
    function tick() {
      if (paused || hidden || leaving || reduced || Date.now() < busyUntil) return
      const sleepy = Date.now() - lastMove >= 90000 || (server === 'sleep' && !ignoreSleep)
      if (motion === 'sleep') motion = 'asleep'
      if (motion === 'asleep') {
        if (!portrait && !sleepy) wake()
        return
      }
      if (sleepy) {
        bubble(phrases.sleep, true)
        play('sleep')
      } else motion = server === 'sleep' ? 'idle' : server || 'idle'
    }
    async function poll() {
      if (paused || hidden) return
      try {
        const s = await (
          await fetch('/api/v1/xiaoyu/status', { signal: AbortSignal.timeout(5000) })
        ).json()
        status = s.text || s.mood || ''
        server =
          ({ sleeping: 'sleep', happy: 'happy', thinking: 'blink' } as Record<string, string>)[
            s.state
          ] || ''
        if (server !== 'sleep') ignoreSleep = false
        if (s.latest && latest !== undefined && latest !== s.latest) bubble(phrases.diary, true)
        else bubble(status, true)
        latest = s.latest
      } catch {
        server = ''
        status = ''
      }
    }
    function visibility() {
      paused = document.hidden
      if (!paused) {
        move()
        poll()
      }
    }
    if (!portrait && !hidden && !sessionStorage.fishHello) {
      sessionStorage.fishHello = '1'
      const hour = new Date().getHours()
      play('wave')
      bubble(
        hour < 5 || hour >= 23 ? phrases.night : hour < 10 ? phrases.morning : phrases.welcome,
        true,
      )
    }
    visibility()
    function reset() {
      leaving = false
      busyUntil = 0
      motion = 'idle'
    }
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) reset()
    }
    window.addEventListener('pageshow', resume)
    // Preload common actions after the initial frame. The displayed GIF stays in place while the browser loads the next source.
    const warm = setTimeout(() => {
      if (hidden || paused || reduced) return
      for (const key of portrait
        ? ['sleep', 'asleep', 'wake']
        : ['idle', 'blink', 'happy', 'enter']) {
        const img = new Image()
        img.src = asset(key)
      }
    }, 200)
    const interval = setInterval(tick, 40),
      network = setInterval(poll, 60000)
    const events = ['pointermove', 'keydown', 'scroll', 'touchstart']
    for (const name of events) window.addEventListener(name, move, { passive: true })
    media.addEventListener('change', resize)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('resize', resize)
    return () => {
      clearTimeout(warm)
      window.removeEventListener('pageshow', resume)
      clearInterval(interval)
      clearInterval(network)
      clearTimeout(timer)
      media.removeEventListener('change', resize)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('resize', resize)
      for (const name of events) window.removeEventListener(name, move)
    }
  })
  const asset = (action: string) => animations[action] || '/xiaoyu/' + action + '.gif'
  $: compactSrc = reduced || paused ? '/xiaoyu/cling-still.webp' : '/xiaoyu/cling.gif'
  $: src = !ready || paused || reduced ? '/xiaoyu/still.webp' : asset(motion)
</script>

{#if portrait}
  <button
    class="standing"
    disabled={motion !== 'asleep' && motion !== 'sleep'}
    aria-label="唤醒小鱼"
    on:click={wake}
  >
    <img use:animate={src} {src} alt="小鱼" draggable="false" />
  </button>
{:else if ready}
  <div
    class="pet"
    class:compact={hidden}
    style:top={top + 'px'}
    style:left={position + 'px'}
    style:width={width + 'px'}
  >
    {#if hidden}
      <a href="/xiaoyu/" draggable="false" aria-label="小鱼的窝">
        <img draggable="false" alt="" src={compactSrc} use:animate={compactSrc} />
      </a>
    {:else}
      {#if message}<span
          class="speech"
          class:below={top < 90}
          style:--tip={Math.min(145, position + width / 2 - 6) + 'px'}
        >
          {message}
        </span>{/if}
      <a
        href="/xiaoyu/"
        aria-label="进入小鱼的窝"
        draggable="false"
        on:pointerdown={start}
        on:pointermove={slide}
        on:pointerup={stop}
        on:lostpointercapture={stop}
        on:pointercancel={stop}
        on:click={enter}
        on:mouseenter={hover}
        on:focus={hover}
      >
        <img use:animate={src} draggable="false" decoding="sync" {src} alt="小鱼" />
      </a>
      <div class="tools">
        <button
          title="气泡开关"
          aria-label="气泡开关"
          aria-pressed={!muted}
          on:click={() => {
            muted = !muted
            localStorage.fishMuted = String(muted)
            message = ''
          }}
        >
          {muted ? '○' : '●'}
        </button><button aria-label="收起小鱼" on:click={collapse}>‹</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .standing:disabled {
    cursor: default;
    opacity: 1;
  }
  .standing img {
    width: 100%;
    display: block;
  }
  .standing {
    position: relative;
    background: transparent;
    display: block;
    height: auto;
    aspect-ratio: 1;
    padding: 0;
    width: min(220px, 85%);
    margin: 0 auto 12px;
  }

  .pet {
    position: fixed;
    z-index: 2147483646;
    view-transition-name: xiaoyu-pet;
    user-select: none;
    text-align: center;
  }
  .pet a:active {
    cursor: grabbing;
  }
  .pet a {
    position: relative;
    touch-action: none;
    cursor: grab;
    display: block;
    width: 100%;
    aspect-ratio: 1;
  }
  .pet img {
    height: 100%;
    width: 100%;
    object-fit: contain;
    transition: none;
    pointer-events: none;
  }
  .tools {
    display: flex;
    justify-content: center;
    opacity: 0;
    transition: opacity 0.2s;
  }
  .pet:hover .tools,
  .pet:focus-within .tools {
    opacity: 1;
  }
  button {
    background: var(--paper);
    border-radius: 18px;
    width: 26px;
    height: 26px;
    color: var(--link);
    font: bold 18px/1 system-ui;
  }
  .tools button:first-child {
    font-size: 11px;
  }
  .pet.compact a {
    cursor: pointer;
    touch-action: manipulation;
    width: var(--side);
    left: calc(var(--side) * -0.44);
  }
  .pet.compact {
    --side: clamp(116px, 13vw, 180px);
    width: calc(var(--side) * 0.56) !important;
    left: 0 !important;
    top: auto !important;
    bottom: 0;
    height: var(--side);
    overflow: hidden;
  }
  .tools {
    position: absolute;
    top: 100%;
    width: 100%;
  }
  .speech {
    position: absolute;
    bottom: calc(100% + 5px);
    left: calc(50% - var(--tip));
    width: 165px;

    max-width: 165px;
    background: var(--paper);
    box-shadow: 0 5px 20px #20356022;
    border-radius: 16px;
    padding: 9px 13px;
    font-size: 13px;
    pointer-events: none;
  }
  .speech::after {
    content: '';
    position: absolute;
    left: calc(var(--tip) - 8px);
    top: calc(100% - 1px);
    border: 8px solid transparent;
    border-top: 11px solid var(--paper);
  }
  .speech.below {
    top: calc(100% + 36px);
    bottom: auto;
  }
  .speech.below::after {
    top: auto;
    bottom: calc(100% - 1px);
    transform: rotate(180deg);
  }
  @media (hover: none) {
    .tools {
      opacity: 1;
    }
  }
</style>
