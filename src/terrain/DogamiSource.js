import proj4 from "proj4";
import { fromArrayBuffer } from "geotiff";
import { DOGAMI_ENDPOINT, MEADOWS_CENTER, OREGON_LAMBERT } from "./config.js";

proj4.defs("EPSG:6557", OREGON_LAMBERT);
const [centerX,centerY]=proj4("EPSG:4326","EPSG:6557",MEADOWS_CENTER);

export function worldOrigin(){return {x:centerX,y:centerY};}

export async function fetchElevationTile(tileX,tileY,lod){
  const size=lod.tileSizeFeet;
  const bbox=[tileX*size,tileY*size,(tileX+1)*size,(tileY+1)*size].join(",");
  const params=new URLSearchParams({
    bbox,bboxSR:"6557",imageSR:"6557",
    size:lod.pixels+","+lod.pixels,
    format:"tiff",pixelType:"F32",
    interpolation:"RSP_Bilinear",f:"image"
  });
  const response=await fetch(DOGAMI_ENDPOINT+"?"+params);
  if(!response.ok) throw new Error("DOGAMI request failed: HTTP "+response.status);
  const tiff=await fromArrayBuffer(await response.arrayBuffer());
  const image=await tiff.getImage();
  return image.readRasters({interleave:true});
}
