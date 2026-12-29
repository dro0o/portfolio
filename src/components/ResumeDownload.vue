<script setup>
// The password-protected resume download: a button on the Resume tab that opens a small password box. The
// password is checked by the resume function behind /api/resume (infra/terraform/functions/resume), which
// sends the PDF back only when it matches.
import { ref, nextTick } from 'vue'
import { track } from '../lib/analytics.js'

const open = ref(false)
const password = ref('')
const error = ref('')
const busy = ref(false)
const field = ref(null)
const FILE = 'AndrewPittman_Resume.pdf'

async function show() {
  open.value = true
  error.value = ''
  track('resume-open')
  password.value = ''
  await nextTick()
  field.value?.focus()
}

// CloudFront signs requests to the function, and for a request with a body it needs the body's SHA-256
async function sha256(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function download() {
  if (!password.value.trim()) { error.value = 'Enter the password first.'; return }
  busy.value = true
  error.value = ''
  try {
    const body = JSON.stringify({ password: password.value })
    const res = await fetch('/api/resume', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-amz-content-sha256': await sha256(body) },
      body,
    })
    if (res.status === 401) { error.value = "That password didn't work."; track('resume-download', { result: 'wrong-password' }); return }
    if (!res.ok) { error.value = "The resume couldn't be downloaded right now. Please try again later."; track('resume-download', { result: 'error' }); return }
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = FILE
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    open.value = false
    track('resume-download', { result: 'ok' })
  } catch {
    error.value = "The resume couldn't be downloaded right now. Please try again later."
    track('resume-download', { result: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <!-- a link-styled button, so it takes its turn in the contact icons' alternating colors (.prose a in main.css) -->
  <!-- the Resume tab's button: just the icon, opening out to show its label on hover or keyboard focus -->
  <button type="button" class="pdf" aria-label="Download PDF Resume" @click="show">
    <v-icon icon="mdi-file-account" size="18" aria-hidden="true" /><span class="label" aria-hidden="true">Resume Download</span>
  </button>

  <v-dialog v-model="open" max-width="380">
    <v-card class="pa-2">
      <v-card-title class="dlg-title">Download resume</v-card-title>
      <v-card-text class="pb-0">
        <form id="resume-download" @submit.prevent="download">
          <v-text-field ref="field" v-model="password" type="password" label="Password" autocomplete="current-password"
            variant="outlined" density="comfortable" :disabled="busy" aria-describedby="resume-download-error"
            @update:model-value="error = ''" />
          <p id="resume-download-error" class="err" aria-live="polite">{{ error }}</p>
        </form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <button type="button" class="pill" :disabled="busy" @click="open = false">Cancel</button>
        <button type="submit" form="resume-download" class="pill on" :disabled="busy">
          <v-progress-circular v-if="busy" indeterminate size="14" width="2" aria-hidden="true" />
          {{ busy ? 'Downloading' : 'Download' }}
        </button>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.err { min-height: 1.2em; margin: 0; font-size: 13px; color: rgb(var(--v-theme-error)); }
/* the same round gradient button as the timeline's play and globe buttons, widening to fit its label */
.pdf { display: inline-flex; align-items: center; height: 30px; padding: 0 6px; border-radius: 15px; background: var(--brand-gradient); color: var(--on-brand); flex: none; }
.pdf .label { max-width: 0; opacity: 0; margin-left: 0; overflow: hidden; white-space: nowrap; font-size: 13px; font-weight: 500; transition: max-width .25s ease, opacity .2s ease, margin .25s ease; }
.pdf:hover .label, .pdf:focus-visible .label { max-width: 140px; opacity: 1; margin-left: 6px; margin-right: 4px; }
@media (prefers-reduced-motion: reduce) { .pdf .label { transition: none; } }
/* set here rather than with Vuetify's type classes, whose sizes changed in Vuetify 4 */
.dlg-title { font-size: 16px; font-weight: 500; line-height: 1.5; }
/* the dialog's buttons, styled like the card's tabs: Download as the selected (bright) one, Cancel as the others */
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 16px; font-size: 13px; color: rgba(255,255,255,.75); }
.pill:hover:not(:disabled) { color: #fff; background: rgba(255,255,255,.07); }
.pill.on { background: var(--brand-gradient); color: var(--on-brand); font-weight: 500; }
.pill.on:hover:not(:disabled) { background: var(--brand-gradient); color: var(--on-brand); filter: brightness(1.08); }
.pill:disabled { opacity: .6; cursor: default; }
.pill:focus-visible { outline: 2px solid #5cc7ff; outline-offset: 2px; }
.pdf:hover { filter: brightness(1.08); }
.pdf:focus-visible { outline: 2px solid #5cc7ff; outline-offset: 2px; }
</style>
