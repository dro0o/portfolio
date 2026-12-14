<script setup>
import { marked } from 'marked'
import ContactLinks from '../ContactLinks.vue'
import content from '../../content/index.js'
import { ui } from '../../state/ui.js'

const { about, site } = content
const html = about.paragraphs.map((p) => marked.parseInline(p))
// internal Markdown links (/projects, /resume) switch the card's tab instead of reloading
function onClick(e) {
  const href = e.target.closest('a')?.getAttribute('href')
  const tab = { '/projects': 'projects', '/resume': 'resume', '/who': 'about' }[href?.split('#')[0]]
  if (tab) { e.preventDefault(); ui.tab = tab }
}
</script>

<template>
  <div class="about prose" @click="onClick">
    <header class="tagline">
      <img v-if="about.photo" :src="about.photo" :alt="about.photo_caption" class="photo" />
      <div class="min-w-0">
        <h1 class="tagline-lead">{{ site.name }}</h1>
        <div v-if="about.tagline.length" class="tagline-rest-wrap">
          <ul class="tagline-rest"><li v-for="t in about.tagline" :key="t">{{ t }}</li></ul>
        </div>
      </div>
    </header>
    <p v-for="(p, i) in html" :key="i" class="mb-3" v-html="p" />
    <p v-if="about.closing" class="closing">{{ about.closing }}</p>
    <ContactLinks class="mt-2" />
  </div>
</template>

<style scoped>
.about { font-size: 14.5px; line-height: 1.6; color: #fff; }
.tagline { display: flex; gap: 14px; align-items: center; margin: 0 0 14px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,.18); }
.photo { width: 76px; height: 76px; border-radius: 50%; object-fit: cover; object-position: top; flex: none; border: 2px solid rgba(255,255,255,.25); }
.tagline-lead { margin: 0; font-family: inherit; font-size: 21px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; }
.tagline-rest-wrap { overflow: hidden; margin-top: 4px; }
.tagline-rest { list-style: none; padding: 0; margin: 0 0 0 -16px; display: flex; flex-wrap: wrap; row-gap: 1px; font-size: 12.5px; color: rgba(255,255,255,.75); }
.tagline-rest li { white-space: nowrap; }
.tagline-rest li::before { content: '·'; display: inline-block; width: 16px; text-align: center; font-weight: 700; color: rgba(255,255,255,.45); }
.closing { font-style: italic; color: rgba(255,255,255,.8); }
.min-w-0 { min-width: 0; }
</style>
