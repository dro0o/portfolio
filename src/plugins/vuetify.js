import 'vuetify/styles'
import '@mdi/font/css/materialdesignicons.css'
import { createVuetify } from 'vuetify'
import content from '../content/index.js'

const t = content.site?.theme ?? { primary: '#02A1F9', secondary: '#27F19C' }

export default createVuetify({
  theme: {
    defaultTheme: 'portfolio',
    themes: {
      portfolio: {
        dark: true,
        colors: {
          background: '#121212',
          surface: '#0c0c0c',
          primary: t.primary,
          secondary: t.secondary,
        },
      },
    },
  },
  defaults: {
    VCard: { rounded: 'lg' },
    VBtn: { variant: 'text' },
  },
})
