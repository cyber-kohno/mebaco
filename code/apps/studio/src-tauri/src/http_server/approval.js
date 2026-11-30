const button = document.getElementById('connect')
const status = document.getElementById('status')

button.addEventListener('click', async () => {
  button.disabled = true
  try {
    const endpoint = '/_mebaco/approval'
    const response = await fetch(endpoint, { method: 'POST' })
    if (!response.ok) throw new Error('Could not request access.')
    const { requestId, secret } = await response.json()
    status.textContent = `Approve request ${requestId} in Mebaco.`
    const deadline = Date.now() + 120_000
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const approval = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${requestId}.${secret}` },
        cache: 'no-store',
      })
      if (approval.status === 204) {
        const next = new URLSearchParams(location.search).get('next') ?? '/'
        const target = new URL(next, location.origin)
        location.replace(target.origin === location.origin ? target.href : '/')
        return
      }
      if (approval.status !== 202) break
    }
    status.textContent = 'The access request expired. Request access again.'
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Could not connect to Mebaco.'
  } finally {
    button.disabled = false
  }
})
