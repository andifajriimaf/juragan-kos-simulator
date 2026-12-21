import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessEnabled, setAccess } from '../src/ui/settings/accessibility.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';
import { TEXT_SPEED_ORDER, getTextSpeed, setTextSpeed } from '../src/ui/settings/textSpeed.ts';

test('aksesibilitas: preferensi terpisah dan tahan penyimpanan diblokir', () => {
  const values = new Map<string,string>();
  const store = { getItem: (k:string) => values.get(k) ?? null,
    setItem: (k:string, v:string) => { values.set(k,v); } };
  const classes = new Set<string>();
  const dom = { toggle(k:string, on:boolean) { if(on) classes.add(k); else classes.delete(k); } };
  assert.equal(accessEnabled('contrast',store),false);
  setAccess('contrast',true,store,dom);
  assert.equal(accessEnabled('contrast',store),true);
  assert.equal(accessEnabled('steady',store),false);
  assert.ok(classes.has('high-contrast'));
  setAccess('steady',true,{setItem(){throw Error('blocked')}},dom);
  assert.ok(classes.has('steady-camera'));
  assert.equal(accessEnabled('steady',{getItem(){throw Error('blocked')}}),false);
  setAccess('contrast',false,store,dom);
  assert.equal(accessEnabled('contrast',store),false);
  for(const speed of TEXT_SPEED_ORDER){
    setTextSpeed(speed,store);
    assert.equal(getTextSpeed(store).id,speed);
  }
});

test('aksesibilitas: pilihan aktif, kecepatan dan reset tersedia di Kos & Kamera',()=>{
  const html=renderSettingsModalHtml({
    activeTab:'kos',audio:{master:1,sfx:1,bgm:1,muted:false},kosName:'Kos',
    cameraMode:'isometric',graphicsLite:false,branchCount:1,rating:4,hasLandUpgrade:false,
    highContrast:true, steadyCamera:false, textSpeed:'instan'
  });
  for(const speed of TEXT_SPEED_ORDER) assert.ok(html.includes('id="btn-text-speed-'+speed+'"'));
  assert.match(html,/btn-text-speed-instan"[^>]*aria-pressed="true"/);
  assert.match(html,/btn-access-contrast"[^>]*aria-pressed="true"/);
  assert.match(html,/btn-access-steady"[^>]*aria-pressed="false"/);
  assert.ok(html.includes('btn-access-reset'));
});