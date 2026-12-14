<script setup>
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import content from '../../content/index.js'
import { formatRange, spanOf } from '../../lib/dates.js'

const { xs } = useDisplay()
const logoSize = computed(() => (xs.value ? 40 : 60))

const { education, certifications, skills, experience } = content.resume
const initials = (org) => org.replace(/[,:].*$/, '').split(/\s+/).filter((w) => !/^(of|the|and|for|&)$/i.test(w)).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

// Consecutive roles at the same organization are shown together under one heading.
const groups = []
for (const x of experience) {
  const last = groups.at(-1)
  const role = { ...x, when: formatRange(x.dates) }
  if (last && last.org === x.org) last.roles.push(role)
  else groups.push({ org: x.org, url: x.url, logo: x.logo, roles: [role] })
}
for (const g of groups) {
  g.url ??= g.roles.find((r) => r.url)?.url
  g.logo ??= g.roles.find((r) => r.logo)?.logo
  g.when = spanOf(g.roles.map((r) => r.dates))
}
</script>

<template>
  <v-container class="page">
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8" xl="6">
        <v-card class="glass-card pa-2 pa-sm-4">
          <v-card-text>
            <h2 class="section-title">Education</h2>
            <div v-for="e in education" :key="e.degree" class="entry">
              <component :is="e.url ? 'a' : 'div'" :href="e.url" target="_blank" rel="noopener" class="flex-shrink-0" :aria-label="e.school">
                <v-avatar v-if="e.logo" :image="e.logo" :size="logoSize" />
                <v-avatar v-else :size="logoSize" color="primary" variant="tonal" class="initials">{{ initials(e.school) }}</v-avatar>
              </component>
              <div>
                <div class="entry-head">{{ e.degree }}</div>
                <div class="entry-sub">{{ e.school }}<template v-if="e.detail">, {{ e.detail }}</template></div>
              </div>
            </div>

            <template v-if="certifications.length">
              <h2 class="section-title mt-6">Certifications</h2>
              <div class="certs">
                <div v-for="c in certifications" :key="c.name" class="entry">
                  <component :is="c.url ? 'a' : 'div'" :href="c.url" target="_blank" rel="noopener" class="flex-shrink-0" :aria-label="c.issuer || c.name">
                    <v-avatar v-if="c.logo" :image="c.logo" :size="logoSize" />
                    <v-avatar v-else :size="logoSize" color="primary" variant="tonal" class="initials">{{ initials(c.issuer || c.name) }}</v-avatar>
                  </component>
                  <div class="min-w-0">
                    <a v-if="c.credential_url" :href="c.credential_url" target="_blank" rel="noopener" class="cert-name cert-link">{{ c.name }}</a>
                    <div v-else class="cert-name">{{ c.name }}</div>
                    <div v-if="c.issuer || c.date" class="entry-sub">{{ [c.issuer, c.date].filter(Boolean).join(' · ') }}</div>
                  </div>
                </div>
              </div>
            </template>

            <h2 class="section-title mt-6">Technical Skills</h2>
            <div v-for="s in skills" :key="s.group" class="mb-3">
              <div class="entry-head">{{ s.group }}</div>
              <div class="entry-sub">{{ s.items }}</div>
            </div>

            <h2 class="section-title mt-6">Experience</h2>
            <div v-for="g in groups" :key="g.org + g.roles[0].role" class="entry align-start">
              <component :is="g.url ? 'a' : 'div'" :href="g.url" target="_blank" rel="noopener" class="flex-shrink-0" :aria-label="g.org">
                <v-avatar v-if="g.logo" :image="g.logo" :size="logoSize" />
                <v-avatar v-else :size="logoSize" color="primary" variant="tonal" class="initials">{{ initials(g.org) }}</v-avatar>
              </component>

              <!-- one role: title, then organization -->
              <div v-if="g.roles.length === 1" class="flex-grow-1 min-w-0">
                <div class="line">
                  <span class="entry-head">{{ g.roles[0].role }}</span>
                  <span class="when">{{ g.roles[0].when.range }}<template v-if="g.roles[0].when.duration"> · {{ g.roles[0].when.duration }}</template></span>
                </div>
                <div class="entry-sub">{{ g.org }}</div>
                <ul class="bullets">
                  <li v-for="(b, i) in g.roles[0].bullets" :key="i">{{ b }}</li>
                </ul>
              </div>

              <!-- several roles at one organization: organization, then each role -->
              <div v-else class="flex-grow-1 min-w-0">
                <div class="line">
                  <span class="entry-head">{{ g.org }}</span>
                  <span class="when">{{ g.when.range }}<template v-if="g.when.duration"> · {{ g.when.duration }}</template></span>
                </div>
                <div class="roles">
                  <div v-for="r in g.roles" :key="r.role" class="role">
                    <div class="line">
                      <span class="role-title">{{ r.role }}</span>
                      <span class="when">{{ r.when.range }}<template v-if="r.when.duration"> · {{ r.when.duration }}</template></span>
                    </div>
                    <ul class="bullets">
                      <li v-for="(b, i) in r.bullets" :key="i">{{ b }}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
            <div class="d-flex justify-end">
              <v-btn to="/map" prepend-icon="mdi-map-marker-path" class="gradient-hover" style="text-transform:none">
                See it on the map
              </v-btn>
            </div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<style scoped>
.entry { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
.entry-head { font-size: 18px; font-weight: 600; color: #fff; }
.entry-sub { margin-left: 10px; color: rgba(255,255,255,.9); }
.min-w-0 { min-width: 0; }
/* title on the left, dates on the right; dates wrap under the title on narrow screens */
.line { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 16px; }
.line > :first-child { flex: 1 1 auto; }
.when { margin-left: auto; font-size: 13px; color: rgba(255,255,255,.65); white-space: nowrap; font-variant-numeric: tabular-nums; }
.roles { margin: 6px 0 0 2px; padding-left: 14px; border-left: 2px solid rgba(255,255,255,.18); }
.role + .role { margin-top: 10px; }
.role-title { font-size: 16px; font-weight: 600; color: rgba(255,255,255,.95); }
.bullets { margin: 6px 0 0 30px; color: rgba(255,255,255,.88); line-height: 1.5; }
.bullets li { margin-bottom: 4px; }
.initials { font-weight: 700; font-size: 20px; }
.certs { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); column-gap: 24px; }
.cert-name { font-size: 16px; font-weight: 600; color: #fff; line-height: 1.35; }
.cert-link { display: block; text-decoration: none; }
.cert-link:hover { text-decoration: underline; }
@media (max-width: 600px) {
  .entry { gap: 10px; }
  .entry-head { font-size: 16px; }
  .role-title { font-size: 15px; }
  .entry-sub, .when { margin-left: 0; }
  .when { white-space: normal; }
  .roles { padding-left: 10px; }
  .bullets { margin-left: 16px; padding-left: 4px; }
  .initials { font-size: 15px; }
}
</style>
