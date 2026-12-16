/* Project Breakout landing page — application form and referral capture. */
;(() => {
  const form = document.getElementById('apply-form')
  if (!(form instanceof HTMLFormElement)) return
  const status = document.getElementById('apply-status')
  const ref = form.elements.namedItem('ref')

  try {
    const params = new URLSearchParams(location.search)
    const value = (params.get('ref') || params.get('cohort') || '').toLowerCase()
    if (ref instanceof HTMLInputElement && /^[a-z0-9_-]{1,32}$/.test(value)) ref.value = value
  } catch {
    /* no URLSearchParams support; ignore */
  }

  const setStatus = (message, kind = '') => {
    if (!status) return
    status.textContent = message
    status.className = `form-status ${kind}`
  }

  const value = (name) => {
    const field = form.elements.namedItem(name)
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
      return field.value.trim()
    }
    return ''
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const submit = form.querySelector('button[type="submit"]')
    const age = form.elements.namedItem('age')
    const name = value('name')
    const email = value('email')

    if (name.length < 2) return setStatus('Please enter a name or callsign.', 'error')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setStatus('Please enter a valid email.', 'error')
    if (!(age instanceof HTMLInputElement) || !age.checked) {
      return setStatus('Please confirm that you are 18 or older.', 'error')
    }

    setStatus('Sending…')
    if (submit instanceof HTMLButtonElement) submit.disabled = true

    const payload = {
      name,
      email,
      discord: value('discord'),
      timezone: value('timezone'),
      paintball: value('paintball'),
      fps: value('fps'),
      specs: value('specs'),
      availability: value('availability'),
      motivation: value('motivation'),
      age: true,
      ref: value('ref'),
      website: value('website'),
    }

    try {
      const response = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(typeof body.error === 'string' ? body.error : 'The application could not be saved.')
      }
      form.classList.add('sent')
      setStatus('Application received. If you are selected, you will get an invite email with the test dates and access instructions.', 'ok')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Something went wrong. Try again or email hello@playprojectbreakout.com.', 'error')
      if (submit instanceof HTMLButtonElement) submit.disabled = false
    }
  })
})()
