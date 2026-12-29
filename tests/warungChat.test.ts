import test from 'node:test';
import assert from 'node:assert/strict';
import { openWarungChat } from '../src/ui/dialogue/warungChat.ts';
import type { DialogueOpenConfig } from '../src/ui/dialogue/NpcDialogueUI.ts';

test('obrolan Bu Dewi bergilir tiga hari, dua respons dan kedua jalan keluar berfungsi', () => {
  const lines = new Set<string>();
  const responses = new Set<string>();
  for (let day = 1; day <= 4; day++) {
    for (const index of [0, 1]) {
      const dialogs: DialogueOpenConfig[] = [];
      const exits: string[] = [];
      openWarungChat({
        openRpgDialogue: config => dialogs.push(config),
        openBuDewiWarungModal: () => exits.push('menu'),
        closeModal: () => exits.push('close'),
      }, day);
      if (day === 4) assert.equal(dialogs[0].text, [...lines][0]);
      lines.add(dialogs[0].text);
      dialogs[0].choices[index].onSelect();
      responses.add(dialogs[1].text);
      assert.equal(dialogs[1].speakerName, 'Bu Dewi');
      assert.deepEqual(exits, []);
      dialogs[1].choices[index].onSelect();
      assert.deepEqual(exits, [index === 0 ? 'menu' : 'close']);
    }
  }
  assert.equal(lines.size, 3);
  assert.equal(responses.size, 6);
});
