import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LakeCozyTerrain } from '../src/world/sideZone/lakeCozyTerrain.ts';
import { westShoreX, southShoreZ, shoreDistance, lakePlantBaseY, northShoreZ } from '../src/world/sideZone/lakeShoreLayout.ts';
import { applyLakeDepthColors } from '../src/world/sideZone/lakeWaterSurface.ts';
import { riverStone } from '../src/world/sideZone/lakeStaticDetails.ts';

test('cozy lake leaves the ramp open and shoreline stays on its original side', () => {
  for(let z=-3.35;z<-1.0;z+=0.1) {
    assert.ok(Math.abs(shoreDistance(westShoreX(z),z))<.001);
  }
  for(let z=-13;z<-3.4;z+=0.5) {
    const x=westShoreX(z);
    assert.ok(x>5.3 && x<6.5);
    assert.ok(Math.abs(shoreDistance(x,z))<0.001);
    assert.ok(lakePlantBaseY(x-0.4,z)>0.15);
  }
  for(let x=6.5;x<25;x+=0.5) {
    assert.ok(southShoreZ(x)<3.75);
    assert.ok(northShoreZ(x)>-25.3 && northShoreZ(x)<-24);
    assert.ok(Math.abs(shoreDistance(x,southShoreZ(x)))<0.001);
  }
});

test('cozy lake uses cullable static sectors, no shadow casters, with bounded geometry', () => {
  const lake=new LakeCozyTerrain();
  assert.equal(lake.group.children.length,11);
  let triangles=0;
  for(const child of lake.group.children) {
    assert.ok(child instanceof THREE.Mesh);
    assert.equal(child.castShadow,false);
    assert.ok(child.geometry.getAttribute('color'));
    const pos=child.geometry.getAttribute('position');
    const normal=child.geometry.getAttribute('normal');
    assert.equal(pos.count,normal.count);
    for(const v of pos.array) assert.ok(Number.isFinite(v));
    triangles+=pos.count/3;
  }
  assert.ok(triangles<10_000, 'lake scenery mobile triangle budget: '+triangles);
  const shore=lake.group.getObjectByName('lake_cozy_shore');
  assert.ok(shore instanceof THREE.Mesh);
  const pos=shore.geometry.getAttribute('position');
  for(let i=0;i<pos.count;i++) {
    // No shore triangles intrude into the deck/ramp corridor.
    const x=pos.getX(i), z=pos.getZ(i);
    assert.ok(x<6.88);
    assert.ok(z>=-26.4);
  }
});

test('lake cloudy and rain appearance uses tropical plants without new geometry', () => {
  const lake=new LakeCozyTerrain();
  const shore=lake.group.getObjectByName('lake_cozy_shore');
  const flowers=lake.group.getObjectByName('lake_cozy_flowers');
  assert.ok(shore instanceof THREE.Mesh);
  assert.ok(flowers instanceof THREE.Mesh);
  const attr=shore.geometry.getAttribute('color'), base=Array.from(attr.array);
  lake.syncWeather('cloudy');
  assert.equal(flowers.visible,true);
  assert.deepEqual(Array.from(attr.array),base);
  lake.syncWeather('rain');
  assert.equal(flowers.visible,true);
  assert.deepEqual(Array.from(attr.array),base);
  assert.equal(shore.geometry.getAttribute('color'),attr);
  lake.syncWeather('sunny');
  assert.equal(shore.material.color.getHex(),0xe2f4bc);
});

test('water is turquoise on all shores and still changes to ice and back', () => {
  const geo=new THREE.PlaneGeometry(26,35,4,4);
  applyLakeDepthColors(geo,26,35,'thawed');
  const color=geo.getAttribute('color');
  const base=Array.from(color.array);
  assert.ok(color.getY(0)>color.getY(12));
  assert.ok(color.getY(4)>color.getY(12));
  assert.ok(color.getY(24)>color.getY(12));
  applyLakeDepthColors(geo,26,35,'frozen');
  assert.notDeepEqual(Array.from(color.array),base);
  applyLakeDepthColors(geo,26,35,'thawed');
  assert.equal(geo.getAttribute('color'),color);
  assert.deepEqual(Array.from(color.array),base);
  geo.dispose();
});

test('shore gradients meet seamlessly and river stones stay lightweight', () => {
  const lake = new LakeCozyTerrain();
  const shore = lake.group.getObjectByName('lake_cozy_shore');
  assert.ok(shore instanceof THREE.Mesh);
  const pos = shore.geometry.getAttribute('position');
  const colors = shore.geometry.getAttribute('color');
  const seen = new Map<string, string>();
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',');
    const color = [colors.getX(i), colors.getY(i), colors.getZ(i)].join(',');
    if (seen.has(key)) assert.equal(color, seen.get(key), 'shared vertex tint');
    seen.set(key, color);
  }
  assert.ok(new Set(seen.values()).size > 60, 'natural shore colour variation');
  for (const radius of [0.38, 0.22, 0.2]) {
    const geo = riverStone(radius);
    const points = geo.getAttribute('position');
    const normals = geo.getAttribute('normal');
    assert.equal(points.count / 3, 80);
    for (let i = 0; i < points.count; i++) {
      assert.ok(Math.abs(Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i)) - 1) < 0.001);
      assert.ok(Math.hypot(points.getX(i), points.getY(i), points.getZ(i)) < radius * 1.16);
    }
    geo.dispose();
  }
});
