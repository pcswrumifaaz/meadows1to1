export const DOGAMI_ENDPOINT =
  "https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/DIGITAL_TERRAIN_MODEL_MOSAIC/ImageServer/exportImage";

export const FEET_TO_METERS = 0.3048;
export const TILE_SIZE_FEET = 1536;

// Keep full LiDAR detail near the camera, then reduce geometry aggressively
// so a much larger surrounding area can remain resident.
export const LOD_LEVELS = [
  { level: 0, resolutionFeet: 3, pixels: 512, maxDistance: 2500 },
  { level: 1, resolutionFeet: 6, pixels: 256, maxDistance: 5000 },
  { level: 2, resolutionFeet: 12, pixels: 128, maxDistance: 10000 },
  { level: 3, resolutionFeet: 24, pixels: 64, maxDistance: 20000 },
  { level: 4, resolutionFeet: 48, pixels: 32, maxDistance: 40000 },
  { level: 5, resolutionFeet: 96, pixels: 16, maxDistance: Infinity }
];
export const MEADOWS_CENTER = [-121.665, 45.331];
export const OREGON_LAMBERT = "+proj=lcc +lat_0=41.75 +lon_0=-120.5 +lat_1=43 +lat_2=45.5 +x_0=399999.9999984 +y_0=0 +ellps=GRS80 +units=ft +no_defs +type=crs";
