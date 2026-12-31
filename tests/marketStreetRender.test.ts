import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { marketCurbs } from '../src/world/sideZone/marketCurbs.ts';
import { curbStone } from '../src/world/sideZone/marketPolish.ts';
import { streetDecor, streetXs } from '../src/world/sideZone/marketStreetDecor.ts';

test('curbs keep all shadow casters, stable pick IDs and cached uploads across camera turns', () => {
  const scene = new T.Scene();
  const mesh = new T.InstancedMesh(curbStone(), new T.MeshStandardMaterial(), 3);
  mesh.castShadow = true;
  scene.add(mesh);
  const xs = [-8, 0, 8];
  xs.forEach((x,i) => mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,-5)));
  const original = mesh.instanceMatrix.array;
  const curbs = marketCurbs(mesh);
  const camera = new T.PerspectiveCamera(40,1);
  const view = (cam: T.Camera, expected: number[]) => {
    cam.updateMatrixWorld();
    curbs.prepare(cam);
    const args = [null!,scene,cam,mesh.geometry,mesh.material,null!] as const;
    const positions = () => Array.from({length:mesh.count}, (_,i) => mesh.instanceMatrix.array[16*i+12]);
    // Three renders the depth pass first, before the colour draw hooks.
    assert.ok(mesh.castShadow);
    assert.deepEqual(positions().sort((a,b) => a-b), xs);
    mesh.onBeforeRender(...args);
    assert.deepEqual(positions(),expected);
    mesh.onAfterRender(...args);
    curbs.restore();
    assert.equal(mesh.instanceMatrix.array,original);
    assert.deepEqual(positions(),xs);
    const ray = new T.Raycaster(new T.Vector3(8,1,-5),new T.Vector3(0,-1,0));
    assert.equal(ray.intersectObject(mesh)[0]?.instanceId,2);
  };
  view(camera,[0]);
  const version = mesh.instanceMatrix.version;
  view(camera,[0]);
  camera.position.x = .05;
  view(camera,[0]);
  assert.equal(mesh.instanceMatrix.version,version);
  camera.position.x = 8;
  view(camera,[8]);
  assert.equal(mesh.instanceMatrix.version,version+1);
  view(new T.ArrayCamera(),[8,-8,0]);
  camera.position.x = 20;
  view(camera,[]);
  camera.position.x = -8;
  view(camera,[-8]);
});

test('static street kits draw one crossing at a time without clipping flags or light pools', () => {
  const scene = new T.Scene();
  const decor = streetDecor(scene,new T.MeshStandardMaterial(),new T.MeshBasicMaterial(),new T.MeshStandardMaterial());
  const group = scene.getObjectByName('marketStreetDecor');
  assert.ok(group);
  const camera = new T.OrthographicCamera(-2,2,6,-1,.1,30);
  for (const [slot,x] of streetXs.entries()) {
    camera.position.set(x,0,20);
    camera.updateMatrixWorld();
    decor.update(slot);
    let staticKits = 0;
    for (const mesh of group.children) {
      assert.ok(mesh instanceof T.Mesh);
      const geo = mesh.geometry;
      const args = [null!,scene,camera,geo,mesh.material,null!] as const;
      mesh.onBeforeRender(...args);
      if (mesh instanceof T.InstancedMesh) assert.equal(mesh.count,6);
      else if (geo.attributes.position.usage === T.DynamicDrawUsage) assert.equal(geo.drawRange.count,Infinity);
      else {
        staticKits++;
        const size = geo.attributes.position.count / streetXs.length;
        assert.deepEqual(geo.drawRange,{ start:slot*size, count:size });
      }
      mesh.onAfterRender(...args);
      assert.deepEqual(geo.drawRange,{ start:0, count:Infinity });
    }
    assert.equal(staticKits,3);
  }
});
