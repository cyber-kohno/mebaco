<script>
  let name = $state('')
  let pending = $state(false)
  let result = $state(null)

  async function send(event) {
    event.preventDefault()
    pending = true
    result = null

    const query = new URLSearchParams({ name })

    try {
      const response = await fetch(`/test?${query}`)
      const body = await response.text()
      result = { status: `HTTP ${response.status}`, body, ok: response.ok }
    } catch {
      result = { status: '接続できませんでした', body: 'MebacoでHTTPサーバが起動しているか確認してください。', ok: false }
    } finally {
      pending = false
    }
  }
</script>

<main>
  <header>
    <h1>test-api</h1>
    <code class="endpoint">GET /test</code>
  </header>

  <form onsubmit={send}>
    <label for="name">名前</label>
    <div class="controls">
      <input id="name" name="name" type="text" placeholder="Mebaco" bind:value={name} required />
      <button type="submit" disabled={pending}>{pending ? '送信中…' : '送信'}</button>
    </div>
  </form>

  <section aria-labelledby="result-title" aria-live="polite" aria-busy={pending}>
    <div class="result-heading">
      <h2 id="result-title">API結果</h2>
      {#if result}
        <span class:error={!result.ok}>{result.status}</span>
      {/if}
    </div>
    {#if result?.body}
      <pre>{result.body}</pre>
    {:else if result}
      <p>レスポンス本文は空です。</p>
    {:else}
      <p>{pending ? 'レスポンスを待っています。' : '送信するとレスポンスが表示されます。'}</p>
    {/if}
  </section>
</main>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(body) {
    margin: 0;
    min-height: 100vh;
    color: #17283a;
    background: #edf2f6;
    font: 1rem/1.5 system-ui, sans-serif;
  }

  main {
    width: min(35rem, calc(100% - 2rem));
    margin: clamp(2rem, 12vh, 7rem) auto;
    padding: clamp(1.25rem, 5vw, 2rem);
    border: 1px solid #cedae6;
    border-radius: 1rem;
    background: #fff;
  }

  header, .result-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
  }

  h1, h2, p {
    margin: 0;
  }

  h1 {
    font-size: 2rem;
    line-height: 1.2;
  }

  h2, .endpoint {
    font-size: 1rem;
  }

  .endpoint {
    color: #3e566e;
  }

  form {
    margin: 1.75rem 0 1.5rem;
  }

  label {
    display: block;
    margin-bottom: 0.4rem;
    font-weight: 600;
  }

  .controls {
    display: flex;
    gap: 0.65rem;
  }

  input, button {
    min-height: 2.75rem;
    padding: 0.5rem 0.85rem;
    border-radius: 0.45rem;
    font: inherit;
  }

  input {
    flex: 1;
    min-width: 0;
    border: 1px solid #879db3;
  }

  button {
    border: 1px solid transparent;
    color: #fff;
    background: #174875;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }

  button:not(:disabled):hover {
    background: #103758;
  }

  button:disabled {
    opacity: 0.65;
    cursor: wait;
  }

  :is(input, button):focus-visible {
    outline: 2px solid #235f97;
    outline-offset: 2px;
  }

  section {
    min-height: 7rem;
    padding: 1rem;
    border-radius: 0.55rem;
    background: #f1f5f8;
  }

  section p, pre {
    margin: 0.5rem 0 0;
  }

  section p {
    color: #3e566e;
  }

  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.95rem;
  }

  .result-heading span {
    color: #176248;
    font-weight: 600;
  }

  .result-heading .error {
    color: #a12832;
  }
</style>
