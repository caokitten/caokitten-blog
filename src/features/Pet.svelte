<script lang="ts">
  import { animate } from './gif'
  import { onMount } from 'svelte'
  export let portrait = false
  export let animations: Record<string, string> = {}
  let motion = 'idle',
    server = '',
    paused = true,
    lastMove = 0,
    until = 0,
    ignoreSleep = false

  function wake() {
    lastMove = Date.now()
    ignoreSleep = server === 'sleep'
    motion = 'wake'
    until = lastMove + 2500
  }

  onMount(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const move = () => (lastMove = Date.now())
    function visibility() {
      paused = document.hidden || media.matches
      if (!paused) move()
    }
    visibility()
    media.addEventListener('change', visibility)
    document.addEventListener('visibilitychange', visibility)
    const cleanup = () => {
      media.removeEventListener('change', visibility)
      document.removeEventListener('visibilitychange', visibility)
    }
    // Only the character card participates in the sleep and status cycle.
    if (!portrait) return cleanup
    function tick() {
      const now = Date.now()
      if (paused || now < until || motion === 'asleep') return
      if (motion === 'sleep') motion = 'asleep'
      else if (now - lastMove >= 90000 || (server === 'sleep' && !ignoreSleep)) {
        motion = 'sleep'
        until = now + 2500
      } else motion = server === 'sleep' || !server ? 'idle' : server
    }
    async function poll() {
      if (paused) return
      try {
        const s = await (
          await fetch('/api/v1/xiaoyu/status', { signal: AbortSignal.timeout(5000) })
        ).json()
        server =
          ({ sleeping: 'sleep', happy: 'happy', thinking: 'blink' } as Record<string, string>)[
            s.state
          ] || ''
        if (server !== 'sleep') ignoreSleep = false
      } catch {
        server = ''
      }
    }
    poll()
    const clock = setInterval(tick, 40),
      network = setInterval(poll, 60000)
    const events = ['pointermove', 'keydown', 'scroll', 'touchstart']
    for (const name of events) window.addEventListener(name, move, { passive: true })
    return () => {
      cleanup()
      clearInterval(clock)
      clearInterval(network)
      for (const name of events) window.removeEventListener(name, move)
    }
  })
  $: compactSrc = paused ? '/xiaoyu/cling-still.webp' : '/xiaoyu/cling.gif'
  $: src = paused ? '/xiaoyu/still.webp' : animations[motion] || '/xiaoyu/' + motion + '.gif'
</script>

{#if portrait}
  <button
    class="standing"
    disabled={paused || (motion !== 'asleep' && motion !== 'sleep')}
    aria-label="唤醒小鱼"
    on:click={wake}
  >
    <img use:animate={src} {src} alt="小鱼" draggable="false" />
  </button>
{:else}
  <div class="pet compact">
    <a href="/xiaoyu/" draggable="false" aria-label="小鱼的窝">
      <img draggable="false" alt="" src={compactSrc} use:animate={compactSrc} />
    </a>
  </div>
{/if}

<style>
  .standing:disabled {
    cursor: default;
    opacity: 1;
  }
  img {
    width: 100%;
    display: block;
    pointer-events: none;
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
    --side: clamp(116px, 13vw, 180px);
    position: fixed;
    bottom: 0;
    left: 0;
    z-index: 2147483646;
    view-transition-name: xiaoyu-pet;
    user-select: none;
    width: calc(var(--side) * 0.56);
    height: var(--side);
    overflow: hidden;
  }
  .pet a {
    position: relative;
    display: block;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    outline: none;
    width: var(--side);
    left: calc(var(--side) * -0.44);
    aspect-ratio: 1;
  }
  .pet:has(a:focus-visible) {
    outline: 2px solid var(--link);
    outline-offset: -2px;
  }
</style>
