export default {
  id: 'sunset-overpass',
  name: '日落城市高架',
  type: 'elevated',
  description: '暖色落日下的多车道城市高架公路。',
  road: {
    laneCount: 4, laneWidth: 3.6, shoulder: 1.4, radius: 470,
    radialVariation: 52, curveFrequency: 3, elevationAmplitude: 8,
    elevated: true, speedLimit: 100, maxSpeed: 54,
  },
  environment: {
    style: 'sunset', buildings: 'skyline', trees: false, streetLights: true,
    sky: { top: 0x343b66, horizon: 0xf09a67, bottom: 0x392c42 },
    light: { sky: 0xffc28c, ground: 0x30374c, intensity: 1.15, sun: 0xffb06c, sunIntensity: 1.6 },
    fog: 0x77536a, fogDensity: 0.00052, ground: 0x26312f, traffic: 22,
  },
  weather: '晴',
  traffic: { density: 0.85, speedScale: 1, trucks: true },
  music: 'sunset-drive',
};
