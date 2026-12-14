<script setup>
import content from '../content/index.js'
const { education, skills, experience } = content.resume
const initials = (org) => org.replace(/,.*$/, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
</script>

<template>
  <v-container class="page">
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8" xl="6">
        <v-card class="glass-card pa-2 pa-sm-4">
          <v-card-text>
            <h2 class="section-title">Education</h2>
            <div v-for="e in education" :key="e.degree" class="entry">
              <v-avatar v-if="e.logo" :image="e.logo" size="60" class="flex-shrink-0" />
              <div>
                <div class="entry-head">{{ e.degree }}</div>
                <div class="entry-sub">{{ e.school }}<template v-if="e.detail">, {{ e.detail }}</template></div>
              </div>
            </div>

            <h2 class="section-title mt-6">Technical Skills</h2>
            <div v-for="s in skills" :key="s.group" class="mb-3">
              <div class="entry-head">{{ s.group }}</div>
              <div class="entry-sub">{{ s.items }}</div>
            </div>

            <h2 class="section-title mt-6">Experience</h2>
            <div v-for="x in experience" :key="x.org + x.role" class="entry align-start">
              <component :is="x.url ? 'a' : 'div'" :href="x.url" target="_blank" rel="noopener" class="flex-shrink-0" :aria-label="x.org">
                <v-avatar v-if="x.logo" :image="x.logo" size="60" />
                <v-avatar v-else size="60" color="primary" variant="tonal" class="initials">{{ initials(x.org) }}</v-avatar>
              </component>
              <div>
                <div class="entry-head">{{ x.role }}</div>
                <div class="entry-sub">{{ x.org }}, {{ x.dates }}</div>
                <ul class="bullets">
                  <li v-for="(b, i) in x.bullets" :key="i">{{ b }}</li>
                </ul>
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
.entry { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; }
.entry-head { font-size: 18px; font-weight: 600; color: #fff; }
.entry-sub { margin-left: 10px; color: rgba(255,255,255,.9); }
.bullets { margin: 6px 0 0 30px; color: rgba(255,255,255,.88); line-height: 1.5; }
.bullets li { margin-bottom: 4px; }
.initials { font-weight: 700; font-size: 20px; }
</style>
