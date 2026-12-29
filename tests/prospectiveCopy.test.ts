import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefWish, prospectiveQuestion } from '../src/ui/modals/prospectiveCopy.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { openProspectiveModal, type ProspectiveModalHost } from '../src/ui/modals/prospectiveModal.ts';
import { describeDecisionConsequence } from '../src/ui/dialogue/dialogueExtras.ts';

test('sapaan mengikuti sifat, pekerjaan, dan tokoh cerita', () => {
  const lines = new Set<string>();
  for (const archetype of ['mahasiswa','karyawan','gamer','anak_rantau','kreator','desainer','wfh'] as const) {
    for (const trait of ['rapi','jorok','berisik','pelit','ramah'] as const) {
      lines.add(prospectiveQuestion({ archetype, trait }));
    }
  }
  for (const storyArcId of ['dimas','sari','ucok','rina_tono','mbah_darmi','bayu','anggita','fajar','lintang'] as const) {
    lines.add(prospectiveQuestion({ archetype: 'mahasiswa', storyArcId }));
  }
  assert.equal(lines.size, 44);
  for (const line of lines) assert.ok(line.length <= 60, line);
});

test('penawaran ringkas menjaga kebutuhan, batas harga, dan empat aksi tanpa petunjuk pekerjaan', () => {
  assert.equal(briefWish('Idaman: cat Sage Green, tanaman hias, & lukisan wall art!'), 'Sage Green, tanaman hias, lukisan');
  const pt = { ...generateProspectiveTenant(false), wishSummary: 'WAJIB Lantai 1 <aman>' };
  let opened = false;
  openProspectiveModal({
    currentState: () => ({ prospectiveTenant: pt }),
    portraitForTenant: () => undefined,
    portraitImageForTenant: () => '',
    openRpgDialogue(cfg: Parameters<ProspectiveModalHost['openRpgDialogue']>[0]) {
      opened = true;
      assert.match(cfg.metaHtml!, /10 hari.*WAJIB Lantai 1 &lt;aman&gt;/);
      assert.equal(cfg.choices.length, 4);
      for (const choice of cfg.choices) {
        assert.equal(describeDecisionConsequence(choice.label), null);
        assert.ok(choice.label.length <= 22);
      }
    },
  } as unknown as ProspectiveModalHost);
  assert.ok(opened);
});
