// Umami analytics, self-hosted at analytics.pittman.dev (infra/analytics). The tracking script is added
// only on the live site, so local runs, previews and the browser tests never record anything. Umami counts
// visits and page changes (tabs, selections in the URL) by itself; track() records the named events:
//   contact        a contact link (type: email, phone, github, ...)
//   project-link   a project's demo, code, video, report or website link (project, type)
//   select         a project, job, school or certification opened on the globe or in the card (id)
//   trip           a featured trip replayed (id)
//   reset-view     the timeline's reset button (back to the turning globe)
//   orbit          the timeline's orbit view turned on
//   play           the timeline's "Play through time"
//   timeline       a window of time focused by dragging or tapping a year (from, to)
//   layer          a map layer turned on or off (layer: projects, career, journeys; on)
//   resume-link    a link opened from the resume (kind: school, company, issuer, credential; to)
//   resume-open    the resume download box opened
//   resume-download  a download attempt (result: ok, wrong-password, error)
import content from '../content/index.js'

// Umami skips any browser with this flag (the not-found page's script too). Set by opening the site with
// ?notrack, cleared with ?track, so the site owner's own visits stay out of the numbers on every device.
const OFF = 'umami.disabled'
const store = () => { try { return window.localStorage } catch { return null } } // can throw in private modes

/** Handles ?notrack / ?track: sets or clears the flag, takes the word out of the address (before the router
 *  reads it) and returns a note confirming it, or null when the address has neither */
export function trackingChoice(location = window.location, history = window.history, storage = store()) {
  const params = new URLSearchParams(location.search)
  const off = params.has('notrack'), on = params.has('track')
  if (!off && !on) return null
  try {
    if (off) storage?.setItem(OFF, '1')
    else storage?.removeItem(OFF)
  } catch { /* storage refused: nothing to remember it in */ }
  params.delete('notrack')
  params.delete('track')
  const query = params.toString()
  history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`)
  return off ? "Visits from this browser won't be counted." : 'Visits from this browser are counted again.'
}

/** Shows a short note at the top of the page for a few seconds */
export function showNote(text, doc = document) {
  const note = doc.createElement('div')
  note.className = 'site-note'
  note.setAttribute('role', 'status')
  note.textContent = text
  Object.assign(note.style, {
    position: 'fixed', zIndex: 50, top: '12px', left: '50%', transform: 'translateX(-50%)', maxWidth: 'calc(100% - 24px)',
    padding: '8px 14px', borderRadius: '16px', background: 'rgba(10, 14, 24, .92)', color: '#fff',
    border: '1px solid rgba(255,255,255,.18)', font: '13px var(--font-body, sans-serif)', pointerEvents: 'none',
  })
  doc.body.appendChild(note)
  setTimeout(() => note.remove(), 4000)
}

/** Adds Umami's script when the page is the live site and this browser isn't opted out; returns whether it did */
export function startAnalytics(location = window.location, doc = document, storage = store()) {
  const config = content.site.analytics
  const site = new URL(content.site.url)
  if (!config || location.hostname !== site.hostname) return false
  try { if (storage?.getItem(OFF)) return false } catch { /* no storage: track as usual */ }
  const script = doc.createElement('script')
  script.defer = true
  script.src = config.script
  script.dataset.websiteId = config.website_id
  script.dataset.hostUrl = site.origin // the script posts to <site>/t/e, through CloudFront
  script.dataset.domains = site.hostname
  doc.head.appendChild(script)
  return true
}

/** Records a named event; does nothing where the script isn't loaded (or is blocked) */
export function track(name, data) {
  try {
    window.umami?.track(name, data)
  } catch {
    // analytics must never break the page
  }
}
