// ArcLayer that draws each arc up to the current time, like the deck.gl globe flight example.
// timeRange = [windowStart, now] (days since 2000): segments later than `now` are not drawn,
// and older segments fade toward a floor so recent travel reads brightest. With tail > 0 (playback's
// rolling window), segments older than windowStart fade out entirely over that many days.
import { ArcLayer } from '@deck.gl/layers'

const uniformBlock = /* glsl */ `\
uniform arcTimeUniforms {
  vec2 timeRange;
  float tail;
} arcTime;
`

const arcTimeUniforms = {
  name: 'arcTime',
  vs: uniformBlock,
  fs: uniformBlock,
  uniformTypes: { timeRange: 'vec2<f32>', tail: 'f32' },
}

export default class AnimatedArcLayer extends ArcLayer {
  getShaders() {
    const shaders = super.getShaders()
    shaders.inject = {
      'vs:#decl': `\
in float instanceSourceTimestamp;
in float instanceTargetTimestamp;
out float vTimestamp;
`,
      'vs:#main-end': `\
vTimestamp = mix(instanceSourceTimestamp, instanceTargetTimestamp, segmentRatio);
`,
      'fs:#decl': `\
in float vTimestamp;
`,
      'fs:#main-start': `\
if (vTimestamp > arcTime.timeRange.y) {
  discard;
}
`,
      'fs:DECKGL_FILTER_COLOR': `\
float span = max(arcTime.timeRange.y - arcTime.timeRange.x, 0.0001);
color.a *= mix(0.35, 1.0, clamp((vTimestamp - arcTime.timeRange.x) / span, 0.0, 1.0));
if (arcTime.tail > 0.0) {
  // rolling window: segments older than its start fade out over 'tail' days
  float fade = clamp(1.0 - (arcTime.timeRange.x - vTimestamp) / arcTime.tail, 0.0, 1.0);
  if (fade <= 0.0) discard;
  color.a *= fade;
}
`,
    }
    shaders.modules = [...shaders.modules, arcTimeUniforms]
    return shaders
  }

  initializeState() {
    super.initializeState()
    this.getAttributeManager().addInstanced({
      instanceSourceTimestamp: { size: 1, accessor: 'getSourceTimestamp' },
      instanceTargetTimestamp: { size: 1, accessor: 'getTargetTimestamp' },
    })
  }

  draw(params) {
    this.state.model.shaderInputs.setProps({ arcTime: { timeRange: this.props.timeRange, tail: this.props.tail } })
    super.draw(params)
  }
}

AnimatedArcLayer.layerName = 'AnimatedArcLayer'
AnimatedArcLayer.defaultProps = {
  getSourceTimestamp: { type: 'accessor', value: 0 },
  getTargetTimestamp: { type: 'accessor', value: 1 },
  timeRange: { type: 'array', compare: true, value: [0, 1] },
  tail: { type: 'number', value: 0 }, // days; > 0 fades out segments older than timeRange[0]
}
