import sunsetOverpass from './scenes/sunset-overpass.js';
import guangdongCity from './scenes/guangdong-city.js';
import lingnanRoad from './scenes/lingnan-road.js';
import mountainPass from './scenes/mountain-pass.js';
import expressway from './scenes/expressway.js';

const scenes = [sunsetOverpass, guangdongCity, lingnanRoad, mountainPass, expressway];

export const DEFAULT_SCENE_ID = sunsetOverpass.id;
export const SceneCatalog = Object.freeze(scenes.map((scene) => Object.freeze(scene)));

export function getSceneConfig(id) {
  const scene = SceneCatalog.find((entry) => entry.id === id);
  if (!scene) throw new RangeError(`Unknown scene: ${id}`);
  return scene;
}
