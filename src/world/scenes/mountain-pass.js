export default {
  id: 'mountain-pass',
  name: '山区盘山公路',
  type: 'mountain',
  description: '连续弯道、起伏山势与隧道交替出现。',
  road: {
    laneCount: 2, laneWidth: 3.45, shoulder: 1.2, radius: 360,
    radialVariation: 48, curveFrequency: 4, elevationAmplitude: 30,
    tunnel: true, speedLimit: 50, maxSpeed: 36,
  },
  environment: {
    style: 'morning', buildings: 'mountains', trees: true, streetLights: false,
    sky: { top: 0x416b91, horizon: 0xd4a885, bottom: 0x93a99c },
    light: { sky: 0xd0e5ff, ground: 0x687a63, intensity: 1.45, sun: 0xffd6a1, sunIntensity: 1.35 },
    fog: 0x91a99f, fogDensity: 0.00042, ground: 0x435b43, traffic: 12,
  },
  weather: '多云',
  traffic: { density: 0.45, speedScale: 0.58, trucks: true },
  music: 'mountain-drive',
};
