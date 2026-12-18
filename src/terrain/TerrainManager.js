import * as THREE from "three";
import { fetchElevationTile,worldOrigin } from "./DogamiSource.js";
import { createTerrainMesh } from "./TerrainTile.js";
import { LOD_LEVELS } from "./config.js";

export class TerrainManager{
  constructor(scene){
    this.scene=scene;this.origin=worldOrigin();
    this.tiles=new Map();this.pending=new Map();this.queue=[];
    this.activeRequests=0;this.maxConcurrentRequests=8;
    this.maxWorldDistance=180000;
    this.materials=LOD_LEVELS.map(()=>new THREE.MeshStandardMaterial({
      roughness:1,vertexColors:true,side:THREE.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }));
  }
  start(){this.update(0,0);}
  update(localX,localZ){
    const worldX=this.origin.x+localX/0.3048;
    const worldY=this.origin.y-localZ/0.3048;
    const wanted=[];
    for(const lod of LOD_LEVELS){
      const size=lod.tileSizeFeet;
      const cx=Math.floor(worldX/size),cy=Math.floor(worldY/size);
      const radius=Math.ceil((lod.maxDistance+size)/size);
      for(let y=cy-radius;y<=cy+radius;y++) for(let x=cx-radius;x<=cx+radius;x++){
        const dx=(x*size+size/2-worldX);
        const dy=(y*size+size/2-worldY);
        const distance=Math.hypot(dx,dy);
        if(distance<=lod.minDistance||distance>lod.maxDistance) continue;
        const key=lod.level+":"+x+":"+y;
        if(this.tiles.has(key)||this.pending.has(key)) continue;
        wanted.push({x,y,lod,key,distance});
      }
    }
    wanted.sort((a,b)=>a.distance-b.distance);
    for(const job of wanted){
      const token=Symbol(job.key);
      this.pending.set(job.key,token);
      this.queue.push({...job,token});
    }
    this.evictDistant(worldX,worldY);
    this.pumpQueue();
  }
  pumpQueue(){
    while(this.activeRequests<this.maxConcurrentRequests&&this.queue.length){
      const job=this.queue.shift();
      if(this.pending.get(job.key)!==job.token)continue;
      this.activeRequests++;
      this.loadTile(job).finally(()=>{this.activeRequests--;this.pumpQueue();});
    }
  }
  async loadTile({x,y,lod,key,token}){
    try{
      const values=await fetchElevationTile(x,y,lod);
      if(this.pending.get(key)!==token)return;
      const built=createTerrainMesh(values,x,y,lod,this.origin);
      if(!Number.isFinite(built.min)||!Number.isFinite(built.max))return;
      const mesh=new THREE.Mesh(built.geometry,this.materials[lod.level]);
      mesh.userData.tileKey=key;mesh.userData.lod=lod.level;
      mesh.renderOrder=LOD_LEVELS.length-lod.level;
      this.scene.add(mesh);
      this.tiles.set(key,{mesh,lod:lod.level,x,y,tileSizeFeet:lod.tileSizeFeet});
    }catch(error){console.error("Terrain tile",key,error);}
    finally{if(this.pending.get(key)===token)this.pending.delete(key);}
  }
  evictDistant(worldX,worldY){
    for(const [key,tile] of this.tiles){
      const cx=tile.x*tile.tileSizeFeet+tile.tileSizeFeet/2;
      const cy=tile.y*tile.tileSizeFeet+tile.tileSizeFeet/2;
      if(Math.hypot(cx-worldX,cy-worldY)<=this.maxWorldDistance+tile.tileSizeFeet*2)continue;
      this.scene.remove(tile.mesh);tile.mesh.geometry.dispose();this.tiles.delete(key);
    }
  }
}
