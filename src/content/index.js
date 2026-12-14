// The single place the display layer gets its information from.
import site from '../../content/site.yml'
import about from '../../content/about.yml'
import tech from '../../content/tech.yml'
import projects from '../../content/projects.yml'
import resume from '../../content/resume.yml'
import { loadContent } from './schema.js'

const journeys = import.meta.glob('../../content/journeys/*.yml', { eager: true, import: 'default' })
const regionFiles = import.meta.glob('../../content/regions/*.geojson', { eager: true, query: '?raw', import: 'default' })
const regions = Object.fromEntries(
  Object.entries(regionFiles).map(([path, text]) => [path.split('/').pop().replace(/\.geojson$/, ''), JSON.parse(text)]),
)

const { content, errors } = loadContent({ site, about, tech, projects, resume, journeys, regions })
if (errors.length) console.error('Content errors:\n' + errors.join('\n'))

export const contentErrors = errors
export default content
