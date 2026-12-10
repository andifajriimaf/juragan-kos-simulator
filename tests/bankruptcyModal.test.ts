import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bankruptcyCauses, renderBankruptcyModalHtml, type BankruptcyContext } from '../src/ui/modals/bankruptcyModal.ts';

function ctx(overrides: Partial<BankruptcyContext> = {}): BankruptcyContext {
  return {
    reasonTitle: 'Kas kos minus 14 hari',
    rating: 4,
    money: 100_000,
    loanBalance: 0,
    hasCheckpoint: false,
    ...overrides,
  };
}

test('a healthy looking context still explains a cash-flow cause', () => {
  const causes = bankruptcyCauses(ctx());
  assert.equal(causes.length, 1);
  assert.match(causes[0], /Arus kas/);
});

test('each trigger adds its own reason', () => {
  const causes = bankruptcyCauses(
    ctx({
      forceCollectTotalCount: 3,
      lateRepairsCount: 2,
      rating: 2.4,
      money: -50_000,
      loanBalance: 1_000_000,
    })
  );
  assert.equal(causes.length, 4);
  assert.match(causes.join(' '), /tagih paksa/);
  assert.match(causes.join(' '), /ditunda/);
  assert.match(causes.join(' '), /Rating kos jatuh/);
  assert.match(causes.join(' '), /Utang & saldo minus/);
});

test('counts just below the threshold do not trigger a cause', () => {
  const causes = bankruptcyCauses(ctx({ forceCollectTotalCount: 2, lateRepairsCount: 1, rating: 2.5 }));
  assert.equal(causes.length, 1);
  assert.match(causes[0], /Arus kas/);
});

test('the retry button only appears when a checkpoint exists', () => {
  const without = renderBankruptcyModalHtml(ctx());
  assert.doesNotMatch(without, /btn-bankrupt-retry/);
  assert.match(without, /btn-bankrupt-new/);

  const withCheckpoint = renderBankruptcyModalHtml(ctx({ hasCheckpoint: true, checkpointLevel: 4 }));
  assert.match(withCheckpoint, /id="btn-bankrupt-retry"/);
  assert.match(withCheckpoint, /Bab 4/);
});

test('the modal shows the reason title and every cause as a list item', () => {
  const html = renderBankruptcyModalHtml(ctx({ reasonTitle: 'Utang menumpuk', rating: 2, money: -1 }));
  assert.match(html, /Utang menumpuk/);
  assert.equal((html.match(/<li>/g) ?? []).length, 2);
});
