import { formatRp } from '../../data/data.ts';

export interface BankruptcyContext {
  reasonTitle: string;
  rating: number;
  money: number;
  loanBalance: number;
  forceCollectTotalCount?: number;
  lateRepairsCount?: number;
  hasCheckpoint: boolean;
  checkpointLevel?: number;
}

/** Why the player went bankrupt, most concrete reasons first. */
export function bankruptcyCauses(ctx: BankruptcyContext): string[] {
  const causes: string[] = [];
  if ((ctx.forceCollectTotalCount ?? 0) >= 3) {
    causes.push(`Terlalu sering tagih paksa (${ctx.forceCollectTotalCount}×) sehingga reputasi kos anjlok.`);
  }
  if ((ctx.lateRepairsCount ?? 0) >= 2) {
    causes.push(`Servis barang & keluhan kamar sering ditunda (${ctx.lateRepairsCount}×).`);
  }
  if (ctx.rating < 2.5) {
    causes.push(`Rating kos jatuh terlalu rendah (★${ctx.rating.toFixed(2)}), calon penghuni menjauh.`);
  }
  if (ctx.loanBalance > 0 || ctx.money < 0) {
    causes.push(`Utang & saldo minus (${formatRp(ctx.money)}, Utang ${formatRp(ctx.loanBalance)}) melewati batas 14 hari.`);
  }
  if (causes.length === 0) {
    causes.push('Arus kas tidak seimbang dengan biaya operasional bulanan kos.');
  }
  return causes;
}

/** Body of the bankruptcy modal, with the retry button only when a checkpoint exists. */
export function renderBankruptcyModalHtml(ctx: BankruptcyContext): string {
  const causesHtml = bankruptcyCauses(ctx)
    .map((c) => `<li>${c}</li>`)
    .join('');
  return `
        <div class="dialog-bubble" style="background:#fef2f2;border:2px solid #dc2626;">
          <strong style="color:#991b1b;">${ctx.reasonTitle}</strong>
          <p style="margin:6px 0 4px;font-size:13px;">Ringkasan Penyebab:</p>
          <ul style="margin:4px 0 0 18px;font-size:13px;line-height:1.55;">${causesHtml}</ul>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
          ${
            ctx.hasCheckpoint
              ? `<button class="btn-primary" id="btn-bankrupt-retry">Ulang dari Save Otomatis Awal Bab (Bab ${ctx.checkpointLevel ?? 1})</button>`
              : ''
          }
          <button class="btn-success" id="btn-bankrupt-new">Mulai Baru (+Bonus 1 Resep Warung Terbuka!)</button>
        </div>
      `;
}
