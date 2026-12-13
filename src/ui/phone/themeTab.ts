export type PhoneTheme = 'daylight' | 'glass' | 'superapp';

export const PHONE_THEME_KEY = 'juragan_kos_phone_theme_v1';

const THEMES = [
  { id: 'daylight', name: 'Daylight', description: 'Terang dengan warna hangat.' },
  { id: 'glass', name: 'Glass', description: 'Gelap dengan efek kaca.' },
  { id: 'superapp', name: 'Pro', description: 'Gelap dengan aksen toska.' },
] as const satisfies ReadonlyArray<{ id: PhoneTheme; name: string; description: string }>;

export function isPhoneTheme(value: unknown): value is PhoneTheme {
  return THEMES.some(({ id }) => id === value);
}

export function renderPhoneThemeTab(theme: PhoneTheme): string {
  return `
    <div class="phone-app-header phone-theme-header">
      <button id="phone-go-home" class="phone-back-btn" type="button" aria-label="Kembali ke beranda HP">←</button>
      <div class="phone-header-copy">
        <div class="wa-chat-name">Tema HP</div>
        <div class="wa-chat-sub">Pilih tampilan HP Juragan</div>
      </div>
    </div>
    <div class="phone-scroll-body phone-home theme-${theme}">
      <div class="phone-theme-options" role="group" aria-label="Pilihan tema HP">
        ${THEMES.map(({ id, name, description }) => `
          <button type="button" class="phone-theme-option" data-phone-theme="${id}" aria-pressed="${theme === id}">
            <span class="phone-theme-swatch swatch-${id}" aria-hidden="true"></span>
            <span class="phone-theme-copy"><strong>${name}</strong><small>${description}</small></span>
            ${theme === id ? '<span class="phone-theme-active" aria-hidden="true">Aktif</span>' : ''}
          </button>
        `).join('')}
      </div>
    </div>
  `;
}
