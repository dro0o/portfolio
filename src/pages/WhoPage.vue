<script setup>
import { marked } from 'marked'
import { useRouter } from 'vue-router'
import ContactLinks from '../components/ContactLinks.vue'
import content from '../content/index.js'

const { about } = content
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
.closing { font-size: 14px; }
.who-photo { flex: 1 1 280px; min-height: 420px; }
</style>
