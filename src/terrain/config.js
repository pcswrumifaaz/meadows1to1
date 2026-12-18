export const DOGAMI_ENDPOINT =
  "https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/DIGITAL_TERRAIN_MODEL_MOSAIC/ImageServer/exportImage";

export const FEET_TO_METERS = 0.3048;
export const TILE_SIZE_FEET = 1536;

// Each successive LOD covers a larger geographic tile, not just fewer pixels.
// The farthest ring now reaches about 34 miles from the camera.
export const LOD_LEVELS = [
  { level: 0, tileSizeFeet: 1536, resolutionFeet: 3, pixels: 512, minDistance: 0, maxDistance: 2500 },
  { level: 1, tileSizeFeet: 3072, resolutionFeet: 12, pixels: 256, minDistance: 2500, maxDistance: 8000 },
  { level: 2, tileSizeFeet: 6144, resolutionFeet: 48, pixels: 128, minDistance: 8000, maxDistance: 18000 },
  { level: 3, tileSizeFeet: 12288, resolutionFeet: 192, pixels: 64, minDistance: 18000, maxDistance: 40000 },
  { level: 4, tileSizeFeet: 24576, resolutionFeet: 768, pixels: 32, minDistance: 40000, maxDistance: 85000 },
  { level: 5, tileSizeFeet: 49152, resolutionFeet: 1536, pixels: 32, minDistance: 85000, maxDistance: 180000 }
];
export const MEADOWS_CENTER = [-121.665, 45.3318];
export const OREGON_LAMBERT = "+proj=lcc +lat_0=41.75 +lon_0=-120.5 +lat_1=43 +lat_2=45.5 +x_0=399999.9999984 +y_0=0 +ellps=GRS80 +units=ft +no_defs +type=crs";
