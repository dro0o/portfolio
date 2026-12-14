<script setup>
import { marked } from 'marked'
import { useRouter } from 'vue-router'
import ContactLinks from '../../components/ContactLinks.vue'
import content from '../../content/index.js'

const { about, site } = content
const router = useRouter()
const html = about.paragraphs.map((p) => marked.parseInline(p))
// Let internal Markdown links use the router instead of reloading the page
function onClick(e) {
  const a = e.target.closest('a')
  const href = a?.getAttribute('href')
  if (href?.startsWith('/')) { e.preventDefault(); router.push(href) }
}
</script>

<template>
  <v-container class="page">
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8" xl="6">
        <v-card class="glass-card who-card">
          <div class="who-text">
            <v-card-text class="prose" @click="onClick">
              <header class="tagline">
                <h1 class="tagline-lead">{{ site.name }}</h1>
                <div v-if="about.tagline.length" class="tagline-rest-wrap">
                  <ul class="tagline-rest">
                    <li v-for="t in about.tagline" :key="t">{{ t }}</li>
                  </ul>
                </div>
              </header>
              <p v-for="(p, i) in html" :key="i" class="mb-3" v-html="p" />
              <p v-if="about.closing" class="closing">{{ about.closing }}</p>
            </v-card-text>
            <v-card-actions><ContactLinks class="flex-grow-1" /></v-card-actions>
          </div>
          <v-img v-if="about.photo" :src="about.photo" :alt="about.photo_caption" cover class="who-photo" position="top" />
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<style scoped>
.who-card { display: flex; flex-wrap: wrap; min-height: 560px; overflow: hidden; }
.who-text { flex: 1 1 340px; display: flex; flex-direction: column; justify-content: space-between; }
.prose { font-size: 15px; line-height: 1.6; color: #fff; }
/* Tagline: name as the headline, tagline items beneath it. Every secondary item
   gets a leading dot; the wrapper clips the dot that would start each wrapped line. */
.tagline { margin: 0 0 16px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,.18); }
.tagline-lead { margin: 0; font-family: inherit; font-size: 22px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; color: #fff; }
.tagline-rest-wrap { overflow: hidden; margin-top: 6px; }
.tagline-rest { list-style: none; padding: 0; margin: 0 0 0 -20px; display: flex; flex-wrap: wrap; row-gap: 2px;
  font-size: 14px; color: rgba(255,255,255,.75); }
.tagline-rest li { white-space: nowrap; }
.tagline-rest li::before { content: '·'; display: inline-block; width: 20px; text-align: center; font-weight: 700; color: rgba(255,255,255,.45); }
/* phones: slightly smaller so the secondary items still share lines like on desktop */
@media (max-width: 600px) {
  .tagline-rest { font-size: 13px; margin-left: -16px; }
  .tagline-rest li::before { width: 16px; }
}
.closing { font-size: 14px; }
.who-photo { flex: 1 1 280px; min-height: 420px; }
</style>
