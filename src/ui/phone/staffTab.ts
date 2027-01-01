import type { GameState, StaffId } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { canHireKosGuard, getKosGuardRequirements } from '../../game/progressionRules.ts';
import {
  canNegotiateStaffSalary, getStaffMorale, getStaffSalary, salaryOfferOptions, STAFF_SALARY,
} from '../../game/economy/staffSalary.ts';
import {
  canBuyStaffAutomation, isStaffAutomationOwned, STAFF_AUTOMATION_CATALOG,
} from '../../game/core/automationUpgrades.ts';
import { agendaIcon, agendaMenu, agendaSheet } from './agendaUi.ts';
import { escapeHtml } from '../html.ts';

function portrait(id: StaffId): string {
  const rini = id === 'rini';
  return `<svg class="staff-face" viewBox="0 0 64 64" aria-hidden="true">
<rect width="64" height="64" rx="17" fill="${rini ? '#f7dfcb':'#dbebd4'}"/>
${rini ? '<path fill="#824b46" d="M9 54Q0 4 32 4Q63 4 56 54Z"/>':'<path fill="#523a2a" d="M12 31Q7 7 32 7Q58 8 52 32Z"/>'}
<path fill="${rini ? '#be6049':'#477260'}" d="M8 64Q8 46 32 46Q56 46 56 64Z"/>
<path fill="#ffedc7" d="M22 48l10 11 10-11-9-4z"/>
${rini ? '<path fill="#b56655" d="M9 49Q2 6 32 6Q63 6 55 49L38 59Q19 57 9 49Z"/>':'<ellipse fill="#dea06d" cx="32" cy="31" rx="23" ry="7"/>'}
<rect x="14" y="12" width="36" height="36" rx="16" fill="${rini ? '#ffd2a5':'#edb17c'}"/>
${rini ? '<path fill="#bc705b" d="M11 34Q7 6 32 6Q56 6 53 35Q48 24 33 17Q18 22 11 34Z"/>':'<path fill="#3b6755" d="M11 21Q10 5 31 5Q49 4 52 21Z"/><path fill="#28513f" d="M11 21Q39 14 57 22Q51 27 11 21"/><path fill="#f8d48f" d="M25 15V10l5-3 5 3v5Z"/>'}
<g fill="#553528"><ellipse cx="24" cy="31" rx="2" ry="2.7"/><ellipse cx="40" cy="31" rx="2" ry="2.7"/></g>
<g fill="#e9896c" opacity=".66"><ellipse cx="20" cy="36" rx="3.5" ry="2"/><ellipse cx="44" cy="36" rx="3.5" ry="2"/></g>
<path d="M28 38Q32 42 36 38" stroke="#8b4831" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;
}

function salaryOptions(st: GameState, id: StaffId): string {
  const salary = getStaffSalary(st, id);
  const cd = canNegotiateStaffSalary(st, id, st.day);
  const offers = salaryOfferOptions(id, salary).map(offer => {
    const diff = offer - salary;
    const label = diff === 0 ? 'Tetap' : `${diff > 0 ? '+' : '−'}${formatRp(Math.abs(diff))}`;
    return `<button data-staff-salary="${id}" data-staff-offer="${offer}"${cd.allowed ? '' : ' disabled'}>${label}</button>`;
  }).join('');
  return `<details class="staff-options">
    <summary class="agenda-card"><span class="agenda-tile chart">${agendaIcon('wallet')}</span>
      <span class="agenda-copy">Negosiasi gaji<small>${cd.allowed ? 'Lihat tawaran' : `Tunggu ${cd.daysLeft} hari`}</small></span>
      ${agendaIcon('next')}</summary>
    <div class="staff-offers">${offers}</div>
  </details>`;
}

function automation(st: GameState, id: StaffId): string {
  const aid = id === 'ujang' ? 'ujangAutoMaintain' : 'riniAutoLaundry';
  const spec = STAFF_AUTOMATION_CATALOG[aid];
  const owned = isStaffAutomationOwned(st, aid);
  const enabled = !owned && canBuyStaffAutomation(st, aid).ok;
  return `<details class="staff-options">
    <summary class="agenda-card"><span class="agenda-tile">${agendaIcon('bolt')}</span>
      <span class="agenda-copy">Otomasi<small>${owned ? 'Aktif' : formatRp(spec.price)}</small></span>
      ${agendaIcon('next')}</summary>
    <p><b>${escapeHtml(spec.name)}</b><br>${escapeHtml(spec.description)}</p>
    <button class="ops-action" data-staff-automation="${aid}"${enabled ? '' : ' disabled'}>
      ${owned ? 'Otomasi Aktif ✓' : `Upgrade ${formatRp(spec.price)}`}
    </button>
  </details>`;
}

const HIRE_PRICE = { ujang: 2_500_000, rini: 1_500_000 };

function recruitment(st: GameState, id: StaffId): string {
  const guard = id === 'ujang';
  const price = HIRE_PRICE[id];
  const unlocked = guard ? canHireKosGuard(st) : st.sideBusiness === 'laundry';
  const requirements = guard && !unlocked ? getKosGuardRequirements(st)
    .map(r => `<p>${r.met ? '✓' : '✗'} ${escapeHtml(r.label)}</p>`).join('') : '';
  const label = unlocked ? 'Rekrut' : guard ? 'Syarat belum lengkap' : 'Buka Laundry dulu';
  return `<p>${guard ? 'Menyapu halaman dan menjaga kos.' : 'Mengurus cucian dan minta izin buka atau tutup lewat WA.'}</p>
    <p>Biaya rekrut ${formatRp(price)}<br>Saldo ${formatRp(st.money)}</p>${requirements}
    <button class="ops-action" id="${guard ? 'phone-hire-staff' : 'phone-hire-laundry-staff'}"
      ${unlocked && st.money >= price ? '' : 'disabled'}>${label}</button>`;
}

function person(st: GameState, id: StaffId, hired: boolean): string {
  const name = STAFF_SALARY[id].label;
  const role = id === 'ujang' ? 'Penjaga kos' : 'Staf laundry';
  const morale = getStaffMorale(st, id);
  const mood = morale >= 85 ? 'Sangat senang' : morale >= 65 ? 'Senang' : morale >= 40 ? 'Biasa' : 'Kurang senang';
  const face = portrait(id);
  const meter = `<span class="staff-mood ${morale < 40 ? 'out' : ''}" aria-label="Moral ${morale}%">
    ${agendaIcon('smile')}<span><i style="width:${morale}%"></i></span>${morale}%</span>`;
  const trigger = `<span class="agenda-card">${face}
    <span class="agenda-copy">${name}<small>${role}</small>${hired ? meter : '<small>Belum direkrut</small>'}</span>
    ${agendaIcon('next')}</span>`;
  return agendaSheet(name, trigger, `
    <div class="staff-profile">
      ${face}
      <p>Gaji / 10 hari <b>${formatRp(getStaffSalary(st, id))}</b></p>
      ${hired ? `<p><span>Moral <small>· ${mood}</small></span><b>${morale}%</b></p>` : ''}
    </div>
    ${hired ? salaryOptions(st, id) + automation(st, id) : recruitment(st, id)}`);
}

export function renderStaffApp(st: GameState): string {
  const staff = ['ujang', 'rini'] as const;
  const active = staff.filter(id => id === 'ujang' ? st.staffHired : st.laundryStaffHired && st.sideBusiness === 'laundry');
  const total = formatRp(active.reduce((sum, id) => sum + getStaffSalary(st, id), 0));
  const arrears = st.risk?.unpaidStaffSalary ?? 0;
  const payroll = agendaSheet('Rincian gaji', `<span class="agenda-card">
    ${agendaIcon('wallet')}<span class="agenda-copy">${arrears ? 'Tunggakan gaji' : 'Rincian gaji'}</span>${agendaIcon('next')}</span>`,
    `${active.map(id => `<p>${STAFF_SALARY[id].label} · ${formatRp(getStaffSalary(st, id))}</p>`).join('')}
    <p>Total per 10 hari <b>${total}</b></p><p>Saldo ${formatRp(st.money)}</p>
    ${arrears > 0 ? `<p>Tunggakan gaji <b>${formatRp(arrears)}</b></p>
      <button class="ops-action" data-pay-staff-arrears="1"${st.money < arrears ? ' disabled' : ''}>Lunasi</button>` : ''}`);
  return `
    <div class="phone-app-header" data-agenda="staff">
      ${agendaIcon('staff')}
      <div class="agenda-copy">Staf Kos<small class="ops-long">${active.length} staf aktif</small>
        <small class="ops-short">${total}/10hr</small></div>
      ${agendaMenu('Staf Kos', 'info', `<p>Saldo ${formatRp(st.money)}</p><p>Ketuk staf untuk merekrut, mengatur gaji, atau mengaktifkan otomasi.</p><p>Gaji dibayar setiap 10 hari.</p>`)}
    </div>
    <div class="phone-scroll-body agenda-body operations">
      <div class="agenda-saldo"><small>Total gaji · 10 hari</small><strong>${total}</strong></div>
      ${staff.map(id => person(st, id, active.includes(id))).join('')}
      ${payroll}
    </div>`;
}
