export default {
  id: 'guangdong-city',
  name: '广东城市道路',
  type: 'urban',
  description: '穿行于城市街区、路口与商铺之间。',
  road: {
    laneCount: 4, laneWidth: 3.35, shoulder: 1.1, radius: 390,
    radialVariation: 34, curveFrequency: 2, elevationAmplitude: 0,
    crosswalks: true, speedLimit: 60, maxSpeed: 34,
  },
  environment: {
    style: 'day', buildings: 'city', trees: true, streetLights: false,
    sky: { top: 0x5b91bd, horizon: 0xc3d2d7, bottom: 0xb9c3be },
    light: { sky: 0xd8edff, ground: 0x77836d, intensity: 1.7, sun: 0xffedc4, sunIntensity: 1.1 },
    fog: 0xc1cfce, fogDensity: 0.00018, ground: 0x62745d, traffic: 30,
  },
  weather: '晴',
  traffic: { density: 1, speedScale: 0.72, trucks: true },
  music: 'city-drive',
};
