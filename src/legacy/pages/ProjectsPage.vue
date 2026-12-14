<script setup>
import ProjectCard from '../components/ProjectCard.vue'
import content from '../../content/index.js'
const { projects } = content
</script>

<template>
  <v-container class="page" fluid style="max-width: 1500px">
    <v-row>
      <v-col v-for="p in projects" :key="p.id" cols="12" md="6" xl="4">
        <ProjectCard :project="p" />
      </v-col>
    </v-row>
  </v-container>
</template>
