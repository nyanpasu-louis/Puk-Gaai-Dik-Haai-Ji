export default {
  id: 'lingnan-road',
  name: '岭南骑楼街道',
  type: 'lingnan',
  description: '低多边形骑楼、街铺与南方绿荫构成的城市道路。',
  road: {
    laneCount: 2, laneWidth: 3.4, shoulder: 1.35, radius: 350,
    radialVariation: 28, curveFrequency: 3, elevationAmplitude: 0,
    crosswalks: true, speedLimit: 50, maxSpeed: 30,
  },
  environment: {
    style: 'afternoon', buildings: 'arcade', trees: true, streetLights: false,
    sky: { top: 0x477f9c, horizon: 0xd9a77a, bottom: 0xb8a080 },
    light: { sky: 0xd5e7d4, ground: 0x66765a, intensity: 1.5, sun: 0xffd294, sunIntensity: 1.25 },
    fog: 0xb5a98f, fogDensity: 0.0002, ground: 0x52654b, traffic: 18,
  },
  weather: '晴',
  traffic: { density: 0.68, speedScale: 0.62, trucks: false },
  music: 'lingnan-drive',
};
