<script lang="ts">
  import { onMount, tick } from 'svelte'
  let dialog: HTMLDialogElement, input: HTMLInputElement
  const noMatches = '没有找到匹配的文章'
  let q = '',
    message = '',
    seq = 0
  let results: { url: string; title: string }[] = []

  onMount(() => {
    const open = async () => {
      dialog.showModal()
      await tick()
      input.focus()
    }
    const button = document.getElementById('lens')!
    button.addEventListener('click', open)
    button.dataset.ready = '1'
    if (button.dataset.pending) open()
    return () => {
      button.removeEventListener('click', open)
      delete button.dataset.ready
    }
  })
  async function search(value: string) {
    const id = ++seq
    results = []
    const query = value.trim()
    message = query ? '搜索中…' : ''
    if (!query) return
    await new Promise((done) => setTimeout(done, 160))
    if (id !== seq) return
    try {
      const res = await fetch('/search.json?q=' + encodeURIComponent(query))
      if (!res.ok) throw Error()
      const data = await res.json()
      if (id !== seq) return
      results = data
      message = results.length ? '' : noMatches
    } catch {
      if (id === seq) message = '暂时无法加载搜索索引，请刷新重试。'
    }
  }
</script>

<dialog bind:this={dialog} aria-label="搜索文章" class="card">
  <div class="flex gap-4 items-center">
    <input
      bind:this={input}
      type="text"
      inputmode="search"
      placeholder="搜索文章内容、标题或标签…"
      bind:value={q}
      on:input={(e) => search(e.currentTarget.value)}
    />
    <button on:click={() => dialog.close()}>关闭</button>
  </div>
  <p aria-live="polite" class:search-miss={message === noMatches}>{message}</p>
  {#each results as row}<a href={row.url}>{row.title}</a>{/each}
</dialog>

<style>
  dialog {
    margin: 12vh auto;
    width: min(92%, 600px);
    color: var(--text);
    max-height: 75vh;
  }
  dialog::backdrop {
    background: color-mix(in srgb, var(--shadow) 40%, transparent);
    backdrop-filter: blur(4px);
  }
  input {
    flex: 1;
    min-width: 0;
    background: var(--bg);
    padding: 12px;
    border-radius: 12px;
  }
  a,
  p:not(:empty) {
    display: block;
    padding: 14px 4px;
    border-bottom: 1px solid var(--bg);
  }
</style>
