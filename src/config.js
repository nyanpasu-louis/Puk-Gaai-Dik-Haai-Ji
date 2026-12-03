// 全局可调参数：道路、车辆、交通流
// 单位统一使用米 / 秒 / 千克（物理量纲）

export const LANE_WIDTH = 3.6;
export const LANE_COUNT = 3;
export const SHOULDER = 1.15;
export const ROAD_WIDTH = LANE_WIDTH * LANE_COUNT + SHOULDER * 2; // 13.0
export const HALF_ROAD = ROAD_WIDTH / 2;                            // 6.5
export const GUARD_OFFSET = HALF_ROAD + 0.65;                       // 护栏中线距路中心

// 车道中心线（车道 0 为最左，车道 2 为最右，靠右行驶）
export const LANE_OFFSETS = [-LANE_WIDTH, 0, LANE_WIDTH];

export const ROAD_SAMPLE_STEP = 4;      // 中心线采样间距（米）
export const ROAD_LOOP_RADIUS = 430;    // 环形公路基准半径

export const VEHICLE = {
  wheelBase: 2.72,
  wheelRadius: 0.33,
  maxSteer: 0.52,
  minSteer: 0.085,
  maxSpeed: 58,          // ~209 km/h
  maxReverse: 9,
  engineAccel: 6.8,
  reverseAccel: 4.0,
  maxLatAccel: 7.6,
  bodyHalfWidth: 0.93,
  bodyHalfLength: 2.25,
};

export const TRAFFIC_COUNT = 26;

export const TRAFFIC_TYPES = [
  { type: 'sedan', weight: 4, cruise: [26, 34], lanes: [0, 1, 2] },
  { type: 'suv', weight: 3, cruise: [25, 31], lanes: [0, 1, 2] },
  { type: 'van', weight: 2, cruise: [23, 28], lanes: [0, 1, 2] },
  { type: 'truck', weight: 2, cruise: [18, 23], lanes: [1, 2] },
];

export const TRAFFIC_COLORS = [
  0x8f2f2f, 0x2f4f8a, 0xc9ccd2, 0x2b2d31, 0x6f7680,
  0x3f5f3f, 0xb08a4a, 0x4a4f5c, 0x7a2f5a, 0xdad7cf,
];

export const COLORS = {
  fogNight: 0x0f1826,
  skyTop: 0x04070f,
  skyHorizon: 0x1e2f47,
  asphalt: 0x34383e,
  marking: 0xe8eef4,
  grass: 0x121b15,
  guard: 0x7d8590,
};
