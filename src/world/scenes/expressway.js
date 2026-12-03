export default {
  id: 'expressway',
  name: '南方高速公路',
  type: 'highway',
  description: '长直线段与舒缓弯道组成的高速路网。',
  road: {
    laneCount: 4, laneWidth: 3.65, shoulder: 1.7, radius: 620,
    radialVariation: 30, curveFrequency: 2, elevationAmplitude: 2,
    speedLimit: 120, maxSpeed: 58,
  },
  environment: {
    style: 'dusk', buildings: 'distant-city', trees: true, streetLights: true,
    sky: { top: 0x293d67, horizon: 0xd38c68, bottom: 0x393247 },
    light: { sky: 0xb6c4df, ground: 0x343b43, intensity: 0.9, sun: 0xffb276, sunIntensity: 1.1 },
    fog: 0x686b78, fogDensity: 0.0004, ground: 0x27342d, traffic: 25,
  },
  weather: '晴',
  traffic: { density: 0.76, speedScale: 1.12, trucks: true },
  music: 'highway-drive',
};
