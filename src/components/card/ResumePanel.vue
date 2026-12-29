<script setup>
// Resume inside the card: education, certifications, skills and grouped experience.
// Entries with a location have a pin button that selects them on the globe and timeline.
import { watch, nextTick } from 'vue'
import content from '../../content/index.js'
import { formatRange, spanOf } from '../../lib/dates.js'
import { career, initials } from '../../lib/career.js'
import { ui, select } from '../../state/ui.js'
import ResumeDownload from '../ResumeDownload.vue'
import { track } from '../../lib/analytics.js'

const { education, certifications, skills, experience } = content.resume
const idOf = new Map(career.map((c) => [c.src, c.id]))
const hasPin = (src) => !!src.location

const groups = []
for (const x of experience) {
  const last = groups.at(-1)
  const role = { ...x, id: idOf.get(x), when: formatRange(x.dates) }
  if (last && last.org === x.org) last.roles.push(role)
  else groups.push({ org: x.org, url: x.url, logo: x.logo, roles: [role] })
}
for (const g of groups) {
  g.url ??= g.roles.find((r) => r.url)?.url
  g.logo ??= g.roles.find((r) => r.logo)?.logo
  g.when = spanOf(g.roles.map((r) => r.dates))
}
const edu = education.map((e) => ({ ...e, id: idOf.get(e), when: e.dates ? formatRange(e.dates).range : '' }))
const certs = certifications.map((c) => ({ ...c, id: idOf.get(c) }))

// a school's, company's or issuer's site, or a certification's credential page, opened from the resume
const linkOut = (kind, to) => track('resume-link', { kind, to })

// Entries with a location select on click anywhere (links inside them still work as links)
const geoAttrs = (x) => (hasPin(x) ? { role: 'button', tabindex: 0, 'aria-label': `Show ${x.role || x.degree || x.name} on the globe`, 'aria-pressed': ui.selected === x.id } : {})
function pick(e, x) {
  if (!hasPin(x) || e.target.closest('a')) return
  select(x.id)
}

watch(() => ui.selected, async (id) => {
  await nextTick()
  document.getElementById(`r-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}, { immediate: true })
</script>

<template>
  <div class="resume">
    <div class="title-row">
      <h2 class="section-title">Education</h2>
      <ResumeDownload />
    </div>
    <div v-for="e in edu" :id="`r-${e.id}`" :key="e.degree" class="entry" :class="{ sel: ui.selected === e.id, geo: hasPin(e) }"
      v-bind="geoAttrs(e)" @click="pick($event, e)" @keydown.enter="pick($event, e)">
      <component :is="e.url ? 'a' : 'div'" :href="e.url" target="_blank" rel="noopener" class="flex-none" :aria-label="e.school"
        @click="e.url && linkOut('school', e.school)">
        <v-avatar v-if="e.logo" :image="e.logo" size="40" />
        <v-avatar v-else size="40" color="primary" variant="tonal" class="initials">{{ initials(e.school) }}</v-avatar>
      </component>
      <div class="grow min-w-0">
        <div class="entry-head">{{ e.degree }}</div>
        <div class="entry-sub">{{ e.school }}<template v-if="e.detail">, {{ e.detail }}</template></div>
        <div v-if="e.when" class="when">{{ e.when }}<template v-if="e.remote"> · remote</template></div>
      </div>
      <v-icon v-if="hasPin(e)" icon="mdi-map-marker-outline" size="16" class="pin" aria-hidden="true" />
    </div>

    <template v-if="certifications.length">
      <h2 class="section-title next">Certifications</h2>
      <div v-for="c in certs" :id="`r-${c.id}`" :key="c.name" class="entry" :class="{ sel: ui.selected === c.id, geo: hasPin(c) }"
        v-bind="geoAttrs(c)" @click="pick($event, c)" @keydown.enter="pick($event, c)">
        <component :is="c.url ? 'a' : 'div'" :href="c.url" target="_blank" rel="noopener" class="flex-none" :aria-label="c.issuer || c.name"
          @click="c.url && linkOut('issuer', c.issuer || c.name)">
          <v-avatar v-if="c.logo" :image="c.logo" size="40" />
          <v-avatar v-else size="40" color="primary" variant="tonal" class="initials">{{ initials(c.issuer || c.name) }}</v-avatar>
        </component>
        <div class="min-w-0">
          <a v-if="c.credential_url" :href="c.credential_url" target="_blank" rel="noopener" class="cert-name cert-link"
            @click="linkOut('credential', c.name)">{{ c.name }}</a>
          <div v-else class="cert-name">{{ c.name }}</div>
          <div v-if="c.issuer || c.date" class="entry-sub">{{ [c.issuer, c.date && formatRange(c.date).range].filter(Boolean).join(' · ') }}</div>
        </div>
        <v-icon v-if="hasPin(c)" icon="mdi-map-marker-outline" size="16" class="pin ml-auto" aria-hidden="true" />
      </div>
    </template>

    <h2 class="section-title next">Technical Skills</h2>
    <div v-for="s in skills" :key="s.group" class="mb-2">
      <div class="skill-head">{{ s.group }}</div>
      <div class="entry-sub">{{ s.items }}</div>
    </div>

    <h2 class="section-title next">Experience</h2>
    <div v-for="g in groups" :key="g.org + g.roles[0].role" class="entry top">
      <component :is="g.url ? 'a' : 'div'" :href="g.url" target="_blank" rel="noopener" class="flex-none" :aria-label="g.org"
        @click="g.url && linkOut('company', g.org)">
        <v-avatar v-if="g.logo" :image="g.logo" size="40" />
        <v-avatar v-else size="40" color="primary" variant="tonal" class="initials">{{ initials(g.org) }}</v-avatar>
      </component>
      <div class="grow min-w-0">
        <div v-if="g.roles.length > 1" class="line">
          <span class="entry-head">{{ g.org }}</span>
          <span class="when">{{ g.when.range }}<template v-if="g.when.duration"> · {{ g.when.duration }}</template></span>
        </div>
        <div :class="{ roles: g.roles.length > 1 }">
          <div v-for="r in g.roles" :id="`r-${r.id}`" :key="r.role + r.dates" class="role" :class="{ sel: ui.selected === r.id, geo: hasPin(r) }"
            v-bind="geoAttrs(r)" @click="pick($event, r)" @keydown.enter="pick($event, r)">
            <div class="line">
              <span :class="g.roles.length > 1 ? 'role-title' : 'entry-head'">{{ r.role }}</span>
              <v-icon v-if="hasPin(r)" icon="mdi-map-marker-outline" size="16" class="pin" aria-hidden="true" />
            </div>
            <div v-if="g.roles.length === 1" class="entry-sub">{{ g.org }}</div>
            <div class="when">{{ r.when.range }}<template v-if="r.when.duration"> · {{ r.when.duration }}</template><template v-if="r.remote"> · remote</template><template v-if="r.location"> · {{ r.location.label }}</template></div>
            <ul class="bullets">
              <li v-for="(b, i) in r.bullets" :key="i">{{ b }}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.title-row { display: flex; align-items: start; justify-content: space-between; gap: 12px; }
.resume { color: #fff; }
/* same face as the name on the About tab */
.section-title { font-family: var(--font-body); font-size: 20px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; margin: 2px 0 10px; }
.entry { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; border-radius: 10px; }
/* Vuetify 4's spacing and alignment classes (mt-4, align-start) no longer override styles set here, so
   these two are set here instead */
.entry.top { align-items: flex-start; }
.section-title.next { margin-top: 16px; }
.entry, .role { border-radius: 8px; transition: background .15s; }
.geo { cursor: pointer; }
.geo:hover { background: rgba(255,255,255,.05); }
.geo:focus-visible { outline: 2px solid rgba(92,199,255,.7); outline-offset: 1px; }
.entry.sel, .role.sel { background: rgba(92,199,255,.12); box-shadow: 0 0 0 1px rgba(92,199,255,.5); }
.entry.geo { padding: 4px 6px; margin: 0 -6px 10px; }
.role { padding: 3px 6px; margin: 0 -6px; }
.entry-head { font-size: 15px; font-weight: 600; }
.skill-head { font-size: 14px; font-weight: 600; }
.entry-sub { color: rgba(255,255,255,.85); font-size: 13.5px; }
.flex-none { flex: none; }
.grow { flex: 1 1 auto; }
.min-w-0 { min-width: 0; }
.line { display: flex; align-items: center; gap: 6px; }
.line > :first-child { flex: 1 1 auto; }
.pin { flex: none; opacity: .55; }
.when { font-size: 12px; color: rgba(255,255,255,.6); font-variant-numeric: tabular-nums; }
.roles { margin: 6px 0 0 2px; padding-left: 12px; border-left: 2px solid rgba(255,255,255,.18); }
.role + .role { margin-top: 10px; }
.role-title { font-size: 14px; font-weight: 600; color: rgba(255,255,255,.95); }
.bullets { margin: 4px 0 0 18px; color: rgba(255,255,255,.85); line-height: 1.45; font-size: 13px; }
.bullets li { margin-bottom: 3px; }
.initials { font-weight: 700; font-size: 14px; }
.cert-name { font-size: 14px; font-weight: 600; color: #fff; line-height: 1.35; }
.cert-link { display: block; text-decoration: none; }
.cert-link:hover { text-decoration: underline; }
</style>
