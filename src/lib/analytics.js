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

/** Adds Umami's script when the page is the live site; returns whether it did */
export function startAnalytics(location = window.location, doc = document) {
  const config = content.site.analytics
  const site = new URL(content.site.url)
  if (!config || location.hostname !== site.hostname) return false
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
