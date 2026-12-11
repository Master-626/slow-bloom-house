import { CULTURES, LIMITS, LOCALES, OCCASIONS, POTS, type Arrangement, type ComposeInput, type Gift, type Locale, type PotStyle } from './types';
import { detectLocale, t, type CopyKey } from './i18n';
import { flowers, flowerById, matchFlowers, meaningFor } from './core/floriography';
import { validateCompose } from './core/compose';
import { decodeGift, giftUrl } from './core/share';
import { randomSeed } from './core/random';
import { codePointLength } from './core/text';
import { createGarden, ageInDays, type GardenHandle } from './flora-grow';
import { isNightHour } from './flora-grow/lighting';
import { canRecordWebM, exportFrames, exportPoster, exportVideo, type PosterFormat } from './core/export';
import { PROVIDERS, forgetKey, generateArrangement, loadSettings, previewRequest, saveSettings, validateCustomBaseUrl, type ProviderErrorCode, type ProviderId, type ProviderSettings } from './providers';
import { copyText, downloadBlob, escapeHtml as e, query, safeText } from './ui/dom';

type View = 'home' | 'compose' | 'review' | 'receive' | 'invalid';
const sprig = '<svg viewBox="0 0 48 58" aria-hidden="true"><path d="M24 52V12m0 27C6 39 8 22 24 29m0 0c17 0 17-17 0-11"/><path class="brand-petal" d="M24 17C8 6 22 1 24 10 31-2 41 10 24 17Z"/></svg>';
const arrow = '<svg class="arrow-icon" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 14 14 4M4 4h10v10"/></svg>';

export class SlowBloomApp {
  private locale: Locale = detectLocale();
  private view: View = 'home';
  private input: ComposeInput;
  private arrangement: Arrangement | null = null;
  private seed = randomSeed();
  private pot: PotStyle = 'terracotta';
  private gift: Gift | null = null;
  private sealedUrl = '';
  private previewAge: number | null = null;
  private demo = false;
  private garden: GardenHandle | null = null;
  private settings: ProviderSettings = loadSettings();
  private useAI = false;
  private rememberKey = false;
  private fallback = false;
  private fallbackCode: ProviderErrorCode | undefined;
  private request: AbortController | null = null;
  private exportRequest: AbortController | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private playbackTimer: ReturnType<typeof setInterval> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastShowTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly hashListener = () => this.openHash();

  constructor(private readonly root: HTMLElement) {
    this.input = { message: '', recipient: '', sender: '', culture: 'mixed', occasion: 'gratitude', locale: this.locale };
    window.addEventListener('hashchange', this.hashListener);
    this.openHash();
  }

  private text(key: CopyKey, values?: Record<string, string | number>): string { return e(t(this.locale, key, values)); }

  private openHash(): void {
    this.request?.abort();
    this.exportRequest?.abort();
    this.demo = false;
    this.previewAge = null;
    if (location.hash) {
      try {
        this.gift = decodeGift(location.hash);
        this.locale = this.gift.locale;
        this.view = 'receive';
      } catch { this.view = 'invalid'; this.gift = null; }
    } else { this.view = 'home'; }
    this.render();
  }

  private navigate(view: View): void {
    this.request?.abort();
    this.request = null;
    this.exportRequest?.abort();
    this.exportRequest = null;
    if (location.hash) history.replaceState(null, '', `${location.pathname}${location.search}`);
    this.view = view;
    this.previewAge = null;
    this.render();
    query<HTMLElement>('main', this.root).focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  private sampleGift(): Gift {
    const sampleInput: ComposeInput = { message: 'Thank you for kindness, hope and friendship.', recipient: '', sender: t(this.locale, 'previewSender'), culture: 'mixed', occasion: 'gratitude', locale: this.locale };
    const arrangement = matchFlowers(sampleInput, 20261207);
    return { v: 1, flowers: arrangement.flowers, pot: 'terracotta', seed: 20261207, sentAt: Date.now() - 7 * 86400000, note: t(this.locale, 'previewNote'), locale: this.locale, culture: 'mixed', occasion: 'gratitude', recipient: '', sender: sampleInput.sender };
  }

  private currentGift(): Gift {
    if (this.view === 'receive' && this.gift) return this.gift;
    return {
      v: 1, flowers: this.arrangement?.flowers ?? this.sampleGift().flowers, pot: this.pot,
      seed: this.seed, sentAt: this.gift?.sentAt ?? Date.now(), note: this.arrangement?.note ?? t(this.locale, 'previewNote'),
      locale: this.locale, culture: this.input.culture, occasion: this.input.occasion,
      recipient: this.input.recipient, sender: this.input.sender,
    };
  }

  private displayedAge(): number {
    if (this.previewAge !== null) return this.previewAge;
    if (this.view === 'home') return 18;
    if (this.view === 'receive' && this.gift) return ageInDays(this.gift.sentAt);
    return 0;
  }

  private header(): string {
    const languages: Record<Locale, string> = { en: 'EN', 'zh-Hans': '简体', 'zh-Hant': '繁體', ja: '日本語' };
    return `<a class="skip-link" href="#main-content">${this.text('skip')}</a>
      <header class="site-header"><button class="brand" data-action="home" aria-label="${this.text('home')}">${sprig}<span><strong>${this.text('brand')}</strong><small>${this.text('tagline')}</small></span></button>
      <nav aria-label="${this.text('home')}"><button class="text-button library-button" data-action="library" aria-label="${this.text('library')}"><svg class="library-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M12 5v15M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z"/></svg><span class="library-label">${this.text('library')}</span></button><label class="language-picker"><span class="sr-only">${this.text('language')}</span><select id="locale" aria-label="${this.text('language')}">${LOCALES.map((locale) => `<option value="${locale}" ${locale === this.locale ? 'selected' : ''}>${languages[locale]}</option>`).join('')}</select></label></nav></header>`;
  }

  private footer(): string {
    return `<footer class="site-footer"><span>${this.text('footer')}</span><span>${this.text('privacyShort')}</span></footer><div class="toast" id="status" role="status" aria-live="polite" aria-atomic="true"></div><dialog id="library-dialog" aria-labelledby="library-title"></dialog><dialog id="regenerate-dialog" class="regeneration-dialog" aria-labelledby="regenerate-title"></dialog>`;
  }

  private stage(className = ''): string {
    return `<div class="garden-frame ${className} ${isNightHour(new Date().getHours()) ? 'is-night' : ''}"><div id="garden" class="garden-canvas" role="group" tabindex="0" aria-label="${this.text('gardenLabel')}"></div><div class="garden-topline"><span class="tiny-orbit" aria-hidden="true"></span><span>${this.text('brand')}</span><span id="scene-age">${this.text('day', { day: Math.floor(this.displayedAge()) })}</span></div><div class="garden-bottomline"><span id="scene-stage">${this.stageName(this.displayedAge())}</span><span aria-hidden="true">18 / ∞</span></div></div><p class="renderer-fallback" id="renderer-fallback" hidden>${this.text('rendererFallback')}</p>`;
  }

  private stageName(age: number): string { return this.text(age >= 18 ? 'bloom' : age >= 10 ? 'opening' : age >= 4 ? 'bud' : 'sprout'); }

  private landing(): string {
    return `<section class="landing-grid"><div class="hero-copy"><p class="eyebrow">${this.text('heroEyebrow')}</p><h1>${this.text('heroLine1')}<br>${this.text('heroLine2')}<br><em>${this.text('heroLine3')}</em></h1><p class="hero-body">${this.text('heroBody')}</p><div class="hero-actions"><button class="primary" data-action="create">${this.text('create')} ${arrow}</button><button class="text-button" data-action="demo">${this.text('demo')} <span aria-hidden="true">→</span></button></div><p class="quiet-note">${this.text('noKey')}</p></div><div class="hero-garden">${this.stage('hero-stage')}<div class="specimen-caption"><span class="specimen-number">№ 001</span><span><strong>${this.text('specimen')}</strong><small>${this.text('homeCaption')}</small></span><span class="caption-rule" aria-hidden="true"></span></div></div></section>
      <section class="how-it-grows" aria-label="${this.text('stages')}">${[1, 2, 3].map((n) => `<article><span class="number">0${n}</span><h2>${this.text(`feature${n}Title` as CopyKey)}</h2><p>${this.text(`feature${n}Body` as CopyKey)}</p></article>`).join('')}</section>`;
  }

  private steps(): string {
    return `<ol class="steps">${(['stepCompose', 'stepArrange', 'stepShare'] as const).map((key, i) => `<li ${((this.view === 'compose' && i === 0) || (this.view === 'review' && i === (this.sealedUrl ? 2 : 1))) ? 'aria-current="step"' : ''}>${this.text(key)}</li>`).join('')}</ol>`;
  }

  private compose(): string {
    return `${this.steps()}<section class="page-heading"><p class="eyebrow">${this.text('stepCompose')}</p><h1>${this.text('composeTitle')}</h1><p>${this.text('composeIntro')}</p></section>
      <div class="compose-grid"><form id="compose-form" class="paper-panel" novalidate><label for="message">${this.text('message')}</label><textarea id="message" name="message" rows="6" data-limit="${LIMITS.message}" required aria-describedby="message-count" placeholder="${this.text('messagePlaceholder')}">${e(this.input.message)}</textarea><div class="field-meta"><span id="message-count">${codePointLength(this.input.message)} / ${LIMITS.message}</span></div>
      <div class="field-row"><div><label for="recipient">${this.text('recipient')}</label><input id="recipient" name="recipient" data-limit="${LIMITS.name}" autocomplete="off" value="${e(this.input.recipient)}"></div><div><label for="sender">${this.text('sender')}</label><input id="sender" name="sender" data-limit="${LIMITS.name}" autocomplete="off" value="${e(this.input.sender)}"></div></div>
      <div class="field-row"><div><label for="occasion">${this.text('occasion')}</label><select id="occasion" name="occasion">${OCCASIONS.map((item) => `<option value="${item}" ${item === this.input.occasion ? 'selected' : ''}>${this.text(item)}</option>`).join('')}</select></div><div><label for="culture">${this.text('culture')}</label><select id="culture" name="culture">${CULTURES.map((item) => `<option value="${item}" ${item === this.input.culture ? 'selected' : ''}>${this.text(item)}</option>`).join('')}</select></div></div><p class="field-hint">${this.text('cultureHelp')}</p>
      <details class="ai-settings" ${this.useAI ? 'open' : ''}><summary>${this.text('aiOptional')} <span aria-hidden="true">+</span></summary><label class="check-label"><input type="checkbox" id="use-ai" ${this.useAI ? 'checked' : ''}>${this.text('useAI')}</label><div id="ai-fields" ${!this.useAI ? 'hidden' : ''}>
      <div class="field-row"><div><label for="provider">${this.text('provider')}</label><select id="provider">${PROVIDERS.map((provider) => `<option value="${provider.id}" ${provider.id === this.settings.provider ? 'selected' : ''}>${e(provider.label)}</option>`).join('')}</select></div><div><label for="model">${this.text('model')}</label><input id="model" data-limit="160" value="${e(this.settings.model)}" spellcheck="false" autocomplete="off"></div></div><div id="endpoint-field" ${this.settings.provider !== 'custom' ? 'hidden' : ''}><label for="endpoint">${this.text('endpoint')}</label><input id="endpoint" type="url" value="${e(this.settings.baseUrl)}" data-limit="2048" spellcheck="false" placeholder="https://your-provider.example/v1"></div>
      <label for="api-key">${this.text('apiKey')}</label><div class="key-field"><input id="api-key" type="password" data-limit="4096" autocomplete="off" spellcheck="false" autocapitalize="off"><button type="button" class="text-button" id="forget-key">${this.text('forget')}</button></div><label class="check-label"><input id="remember-key" type="checkbox" ${this.rememberKey ? 'checked' : ''}>${this.text('rememberKey')}</label><p class="field-hint">${this.text('aiPrivacy')}</p><details class="request-disclosure"><summary>${this.text('requestPreview')}</summary><pre id="request-preview"></pre></details><label class="check-label consent"><input id="ai-consent" type="checkbox">${this.text('consent')}</label></div></details>
      <p id="compose-error" class="form-error" role="alert" hidden></p><div class="form-actions"><button class="primary" type="submit" id="arrange-button"><span class="btn-label">${this.text('arrange')}</span> ${arrow}</button><button class="text-button" type="button" id="cancel-request" hidden>${this.text('cancel')}</button></div></form>
      <aside class="compose-aside">${this.stage('compose-stage')}<div class="margin-note"><p class="eyebrow">${this.text('offlineBadge')}</p><p>${this.text('offlineBody')}</p><div class="small-divider" aria-hidden="true"></div><p class="serif-note">${this.text('homeCaption')}</p></div></aside></div>`;
  }

  private flowerCards(gift: Gift): string {
    const personalReasons = this.view === 'review' && this.arrangement?.source === 'ai' ? this.arrangement.reasons : null;
    return `<section class="flower-notes" aria-labelledby="flower-heading"><p class="eyebrow" id="flower-heading">${this.text('flowerNotes')}</p><ul>${gift.flowers.map((id, index) => {
      const flower = flowerById(id)!;
      return `<li><span class="flower-swatch" style="--flower-color:${e(flower.color)}" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><div><h3>${e(flower.names[this.locale])}<small>${e(flower.scientific)}</small></h3>${personalReasons ? `<p class="ai-reason"><strong>${this.text('aiReason')}</strong> ${e(personalReasons[index])}</p>` : ''}<p>${e(meaningFor(flower, gift.culture, this.locale))}</p></div></li>`;
    }).join('')}</ul>${personalReasons ? `<p class="ai-reasons-notice field-hint">${this.text('aiReasonsNotice')}</p>` : ''}</section>`;
  }

  private review(): string {
    const gift = this.currentGift();
    return `${this.steps()}<section class="page-heading"><p class="eyebrow">${this.text('stepArrange')}</p><h1>${this.text('reviewTitle')}</h1><p>${this.text('reviewIntro')}</p></section><div class="review-grid"><div class="review-garden">${this.stage('review-stage')}<fieldset class="pot-picker"><legend>${this.text('pot')}</legend>${POTS.map((pot) => `<label class="pot-option"><input type="radio" name="pot" value="${pot}" ${this.pot === pot ? 'checked' : ''}><span class="pot-chip ${pot}" aria-hidden="true"></span><span>${this.text(pot)}</span></label>`).join('')}</fieldset><p class="quiet-note">${this.text(this.arrangement?.source === 'ai' ? 'aiResult' : 'offlineResult')}</p>${this.fallback ? `<p class="notice" role="status"><span>${this.text('fallback')}</span>${this.fallbackCode ? `<span class="fallback-detail" data-error-code="${e(this.fallbackCode)}"> ${this.text(this.providerErrorKey(this.fallbackCode))}</span>` : ''}</p>` : ''}</div><div class="review-letter"><div class="paper-panel note-panel"><label for="note">${this.text('note')}</label><textarea id="note" data-limit="${LIMITS.note}" rows="5" required aria-describedby="note-hint note-count">${e(gift.note)}</textarea><p class="field-meta" id="note-count">${codePointLength(gift.note)} / ${LIMITS.note}</p><p id="note-hint" class="field-hint">${this.text('noteHelp')}</p><div class="letter-signature">${gift.sender ? this.text('fromName', { name: gift.sender }) : this.text('anonymous')}</div></div>${this.flowerCards(gift)}<div class="review-actions"><button class="primary" id="seal">${this.text('share')} ${arrow}</button><div class="sub-actions"><button class="text-button" id="regenerate"><span class="btn-label">${this.text('regenerate')}</span></button><button class="text-button" type="button" id="cancel-request" hidden>${this.text('cancel')}</button><button class="text-button" id="edit-message">${this.text('editMessage')}</button></div></div><section id="share-panel" class="share-panel" ${this.sealedUrl ? '' : 'hidden'} aria-labelledby="share-title"><h2 id="share-title">${this.text('sealed')}</h2><label for="share-url">${this.text('linkLabel')}</label><input id="share-url" readonly value="${e(this.sealedUrl)}"><div class="share-actions"><button class="primary" id="copy-link">${this.text('copy')}</button><a id="open-recipient" class="secondary" href="${e(this.sealedUrl || '#')}" target="_blank" rel="noopener noreferrer">${this.text('openRecipient')} ${arrow}</a></div><p class="field-hint">${this.text('linkPrivacy')}</p></section></div></div>`;
  }

  private growthControls(): string {
    const age = this.displayedAge();
    return `<section class="growth-controls" aria-label="${this.text('stages')}"><div class="growth-heading"><h2>${this.text('stages')}</h2><span id="growth-day">${this.text('day', { day: Math.floor(age) })}</span></div><label for="growth-age" class="sr-only">${this.text('growthSlider')}</label><input id="growth-age" type="range" min="0" max="18" step="0.1" value="${age}" aria-valuetext="${this.text('day', { day: Math.floor(age) })}"><div class="growth-milestones"><button data-age="0">${this.text('day', { day: 0 })}</button><button data-age="7">${this.text('day', { day: 7 })}</button><button data-age="18">${this.text('day', { day: 18 })}</button></div><div class="preview-state"><span id="preview-state">${this.text(this.previewAge === null ? 'realGrowth' : 'previewLabel')}</span><button class="text-button" id="reset-time" ${this.previewAge === null ? 'hidden' : ''}>${this.text('resetTime')}</button></div><p class="field-hint">${this.text('clockNote')}</p></section>`;
  }

  private receive(): string {
    const gift = this.gift!;
    const date = new Intl.DateTimeFormat(this.locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(gift.sentAt);
    return `${this.demo ? `<div class="demo-banner">${this.text('demoBanner')}</div>` : ''}<section class="page-heading recipient-heading"><p class="eyebrow">${gift.recipient ? this.text('forName', { name: gift.recipient }) : this.text('anonymous')}</p><h1>${this.text('recipientTitle')}</h1><p>${this.text('planted', { date })}</p></section><div class="receive-grid"><div class="receive-garden">${this.stage('receive-stage')}${this.growthControls()}${gift.sentAt > Date.now() + 60000 ? `<p class="notice">${this.text('futureClock')}</p>` : ''}</div><div class="receive-letter"><article class="paper-panel received-note"><span class="letter-mark" aria-hidden="true">❧</span><p class="eyebrow">${this.text('note')}</p><blockquote>${e(gift.note)}</blockquote><p class="letter-signature">${gift.sender ? this.text('fromName', { name: gift.sender }) : this.text('anonymous')}</p></article>${this.flowerCards(gift)}</div></div>
      <section class="export-section" aria-labelledby="export-title"><div><p class="eyebrow">${this.text('exportTitle')}</p><h2 id="export-title">${this.text('exportBody')}</h2><p class="field-hint">${this.text('exportPreview')}</p></div><div class="export-controls"><label for="poster-format">${this.text('format')}</label><select id="poster-format"><option value="portrait">${this.text('portrait')}</option><option value="story">${this.text('story')}</option><option value="square">${this.text('square')}</option></select><div class="export-buttons"><button class="primary" id="export-png">${this.text('png')} ${arrow}</button><button class="secondary" id="export-video" ${canRecordWebM() ? '' : 'disabled'}>${this.text('video')}</button><button class="secondary" id="export-frames">${this.text('frames')}</button><button class="text-button" id="play-growth"><span class="btn-label">${this.text('play')}</span> <span aria-hidden="true">▷</span></button></div>${!canRecordWebM() ? `<p class="field-hint">${this.text('webmUnavailable')}</p>` : ''}<p id="export-status" role="status"></p><button class="text-button" id="cancel-export" hidden>${this.text('cancel')}</button></div></section><div class="recipient-cta"><button class="primary" data-action="create">${this.text('create')} ${arrow}</button></div>`;
  }

  private render(): void {
    this.cleanupView();
    document.documentElement.lang = this.locale;
    document.title = `${t(this.locale, 'brand')} · Slow Bloom House`;
    const content = this.view === 'home' ? this.landing() : this.view === 'compose' ? this.compose() : this.view === 'review' ? this.review() : this.view === 'receive' ? this.receive() : `<section class="invalid-link"><span class="letter-mark" aria-hidden="true">❧</span><h1>${this.text('invalidTitle')}</h1><p>${this.text('invalidBody')}</p><button class="primary" data-action="home">${this.text('returnHome')}</button></section>`;
    this.root.innerHTML = `${this.header()}<main id="main-content" tabindex="-1" class="view-${this.view}">${content}</main>${this.footer()}`;
    this.bindShared();
    if (this.view !== 'invalid') {
      const gift = this.view === 'home' || this.view === 'compose' ? this.sampleGift() : this.currentGift();
      this.garden = createGarden(query('#garden', this.root), { flowers: gift.flowers.map((id) => flowerById(id)!), seed: gift.seed, pot: gift.pot, ageDays: this.displayedAge(), hour: new Date().getHours(), reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false });
      this.garden.canvas.setAttribute('aria-hidden', 'true');
      query('#renderer-fallback', this.root).hidden = !this.garden.isFallback;
      this.garden.canvas.addEventListener('webglcontextlost', () => {
        const notice = this.root.querySelector<HTMLElement>('#renderer-fallback');
        if (notice && this.garden?.isFallback) {
          notice.hidden = false;
          this.garden.canvas.setAttribute('aria-hidden', 'true');
        }
      }, { once: true });
    }
    if (this.view === 'compose') this.bindCompose();
    if (this.view === 'review') this.bindReview();
    if (this.view === 'receive') this.bindReceive();
    if (this.garden) this.clockTimer = setInterval(() => {
      if (this.exportRequest) return;
      if (this.view === 'receive' && this.previewAge === null) this.updateGrowth();
      else this.syncLighting();
    }, 30000);
  }

  private bindShared(): void {
    for (const [dialogId, trigger] of [['#library-dialog', '[data-action="library"]'], ['#regenerate-dialog', '#regenerate']]) {
      const dialog = query<HTMLDialogElement>(dialogId, this.root);
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
      });
      dialog.addEventListener('close', () => this.root.querySelector<HTMLElement>(trigger)?.focus({ preventScroll: true }));
    }
    query<HTMLAnchorElement>('.skip-link', this.root).addEventListener('click', (event) => {
      event.preventDefault();
      query<HTMLElement>('main', this.root).focus();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => button.addEventListener('click', () => {
      if (this.exportRequest) return;
      if (button.dataset.action === 'library') return this.openLibrary();
      if (button.dataset.action === 'create') {
        this.demo = false; this.gift = null; this.sealedUrl = ''; this.arrangement = null; this.seed = randomSeed();
        return this.navigate('compose');
      }
      if (button.dataset.action === 'demo') {
        this.demo = true; this.gift = this.sampleGift(); return this.navigate('receive');
      }
      this.navigate('home');
    }));
    query<HTMLSelectElement>('#locale', this.root).addEventListener('change', (event) => {
      if (this.exportRequest) return;
      if (this.view === 'compose' && !this.request) { this.input = this.readInput(); this.readSettings(); }
      this.request?.abort(); this.request = null;
      this.locale = (event.target as HTMLSelectElement).value as Locale;
      this.input.locale = this.locale;
      if (this.view === 'review') this.invalidateLink();
      if (this.demo && this.gift) this.gift = { ...this.gift, note: t(this.locale, 'previewNote'), sender: t(this.locale, 'previewSender'), locale: this.locale };
      this.render();
    });
  }

  private readInput(): ComposeInput {
    const form = query<HTMLFormElement>('#compose-form', this.root);
    const data = new FormData(form);
    return { message: String(data.get('message') ?? ''), recipient: String(data.get('recipient') ?? ''), sender: String(data.get('sender') ?? ''), culture: String(data.get('culture')) as ComposeInput['culture'], occasion: String(data.get('occasion')) as ComposeInput['occasion'], locale: this.locale };
  }

  private readSettings(): void {
    this.settings = { provider: query<HTMLSelectElement>('#provider', this.root).value as ProviderId, model: query<HTMLInputElement>('#model', this.root).value, key: this.useAI ? query<HTMLInputElement>('#api-key', this.root).value : this.settings.key, baseUrl: query<HTMLInputElement>('#endpoint', this.root).value };
    this.rememberKey = query<HTMLInputElement>('#remember-key', this.root).checked;
  }

  private updateLengthValidity(input: HTMLInputElement | HTMLTextAreaElement): void {
    const limit = Number(input.dataset.limit);
    const excessive = !!limit && codePointLength(input.value) > limit;
    input.setCustomValidity(excessive ? t(this.locale, 'maxCharacters', { limit }) : '');
    input.setAttribute('aria-invalid', excessive ? 'true' : 'false');
  }

  private bindCompose(): void {
    const form = query<HTMLFormElement>('#compose-form', this.root);
    const keyInput = query<HTMLInputElement>('#api-key', this.root);
    const updateAIFields = () => {
      const fields = query('#ai-fields', this.root);
      fields.hidden = !this.useAI;
      fields.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((field) => { field.disabled = !this.useAI; });
      keyInput.value = this.useAI ? this.settings.key : '';
    };
    updateAIFields();
    const updatePreview = () => {
      this.input = this.readInput();
      query('#message-count', this.root).textContent = `${codePointLength(this.input.message)} / ${LIMITS.message}`;
      query('#request-preview', this.root).textContent = previewRequest(this.input);
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-limit]').forEach((field) => this.updateLengthValidity(field));
    };
    updatePreview();
    const onEdit = (event: Event) => {
      updatePreview();
      query('#compose-error', this.root).hidden = true;
      const target = event.target as HTMLInputElement;
      if (target.id === 'api-key' && this.useAI) this.settings.key = target.value;
      if (['message', 'culture', 'occasion', 'provider', 'model', 'endpoint', 'api-key'].includes(target.id)) query<HTMLInputElement>('#ai-consent', this.root).checked = false;
    };
    form.addEventListener('input', onEdit);
    form.addEventListener('change', onEdit);
    query<HTMLInputElement>('#use-ai', this.root).addEventListener('change', (event) => {
      if (this.useAI) this.readSettings();
      this.useAI = (event.target as HTMLInputElement).checked;
      updateAIFields();
      query<HTMLInputElement>('#ai-consent', this.root).checked = false;
    });
    query<HTMLInputElement>('#remember-key', this.root).addEventListener('change', (event) => {
      this.rememberKey = (event.target as HTMLInputElement).checked;
      if (!this.rememberKey && !forgetKey()) this.announce('forgetFailed');
    });
    query<HTMLSelectElement>('#provider', this.root).addEventListener('change', (event) => {
      const provider = PROVIDERS.find((item) => item.id === (event.target as HTMLSelectElement).value)!;
      this.settings = { provider: provider.id, key: '', model: provider.defaultModel, baseUrl: provider.baseUrl };
      this.rememberKey = false;
      keyInput.value = '';
      query<HTMLInputElement>('#remember-key', this.root).checked = false;
      query<HTMLInputElement>('#model', this.root).value = provider.defaultModel;
      query<HTMLInputElement>('#endpoint', this.root).value = provider.baseUrl;
      query('#endpoint-field', this.root).hidden = provider.id !== 'custom';
      query<HTMLInputElement>('#ai-consent', this.root).checked = false;
      if (!forgetKey()) this.announce('forgetFailed');
    });
    query('#forget-key', this.root).addEventListener('click', () => {
      this.settings.key = ''; keyInput.value = ''; this.rememberKey = false;
      query<HTMLInputElement>('#remember-key', this.root).checked = false;
      query<HTMLInputElement>('#ai-consent', this.root).checked = false;
      const removed = forgetKey();
      this.announce(removed ? 'forgotten' : 'forgetFailed');
    });
    query('#cancel-request', this.root).addEventListener('click', () => this.request?.abort());
    form.addEventListener('submit', (event) => { event.preventDefault(); void this.generate(); });
  }

  private async generate(regenerate = false, confirmed = false): Promise<void> {
    if (this.request) return;
    if (regenerate && this.useAI && !confirmed) { this.openRegeneration(); return; }
    let persistenceNotice: CopyKey | null = null;
    if (!regenerate) {
      const form = query<HTMLFormElement>('#compose-form', this.root);
      this.input = this.readInput(); this.readSettings();
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-limit]').forEach((field) => this.updateLengthValidity(field));
      if (this.useAI && this.settings.provider === 'custom') {
        try { validateCustomBaseUrl(this.settings.baseUrl); }
        catch { this.formError('errorConfig'); query<HTMLInputElement>('#endpoint', this.root).focus(); return; }
      }
      if (!form.reportValidity()) return;
      try { this.input = validateCompose(this.input); } catch { this.formError('errorInput'); return; }
      if (this.useAI && (!this.settings.key.trim() || !query<HTMLInputElement>('#ai-consent', this.root).checked || !this.settings.model.trim())) { this.formError('keyRequired'); return; }
      if (this.useAI) {
        if (this.rememberKey) { if (!saveSettings(this.settings)) persistenceNotice = 'storageUnavailable'; }
        else if (!forgetKey()) persistenceNotice = 'forgetFailed';
      }
    }
    const nextSeed = randomSeed();
    const controller = new AbortController(); this.request = controller;
    const button = this.root.querySelector<HTMLButtonElement>(regenerate ? '#regenerate' : '#arrange-button');
    const cancel = this.root.querySelector<HTMLElement>('#cancel-request');
    if (button) { button.disabled = true; query('.btn-label', button).textContent = t(this.locale, 'arranging'); }
    if (cancel) cancel.hidden = false;
    const fields = Array.from(this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>(
      '#compose-form input, #compose-form select, #compose-form textarea, #seal, #edit-message, #copy-link, #note, input[name="pot"]',
    ));
    const disabled = fields.map((field) => field.disabled);
    fields.forEach((field) => { field.disabled = true; });
    if (persistenceNotice) this.announce(persistenceNotice);
    try {
      const result = this.useAI
        ? await generateArrangement(this.input, this.settings, nextSeed, { signal: controller.signal })
        : { arrangement: matchFlowers(this.input, nextSeed), fallback: false, errorCode: undefined };
      if (controller.signal.aborted || this.request !== controller) return;
      this.seed = nextSeed;
      this.arrangement = result.arrangement; this.fallback = result.fallback; this.fallbackCode = result.errorCode;
      this.gift = null; this.sealedUrl = ''; this.previewAge = null; this.view = 'review';
      this.request = null; this.render();
      if (persistenceNotice) this.announce(persistenceNotice);
      query<HTMLElement>('main', this.root).focus({ preventScroll: true });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError') && !controller.signal.aborted) this.announce('errorProvider');
    } finally {
      if (this.request === controller) this.request = null;
      fields.forEach((field, index) => { field.disabled = disabled[index]; });
      if (button?.isConnected) { button.disabled = false; query('.btn-label', button).textContent = t(this.locale, regenerate ? 'regenerate' : 'arrange'); }
      if (cancel?.isConnected) cancel.hidden = true;
    }
  }

  private providerErrorKey(code: ProviderErrorCode): CopyKey {
    const keys: Record<ProviderErrorCode, CopyKey> = {
      auth: 'errorAuth', model_not_found: 'errorModel', rate_limit: 'errorRate', cors_or_network: 'errorNetwork',
      timeout: 'errorTimeout', invalid_output: 'errorOutput', invalid_config: 'errorConfig', provider_error: 'errorProvider',
    };
    return keys[code];
  }

  private openRegeneration(): void {
    const dialog = query<HTMLDialogElement>('#regenerate-dialog', this.root);
    const prompt = previewRequest(this.input);
    const destination = JSON.stringify(this.settings);
    const provider = PROVIDERS.find((entry) => entry.id === this.settings.provider)!;
    dialog.innerHTML = `<div class="dialog-heading"><h2 id="regenerate-title">${this.text('regenerateTitle')}</h2><button type="button" class="secondary" id="cancel-regenerate">${this.text('cancel')}</button></div><p>${this.text('regenerateHelp')}</p><p class="field-hint">${e(provider.label)} · ${e(this.settings.model)} · ${e(this.settings.provider === 'custom' ? this.settings.baseUrl : provider.baseUrl)}</p><h3>${this.text('requestPreview')}</h3><pre id="regenerate-preview"></pre><label class="check-label"><input type="checkbox" id="regenerate-consent">${this.text('consent')}</label><button class="primary" id="regenerate-confirm" disabled>${this.text('regenerateConfirm')} ${arrow}</button>`;
    query('#regenerate-preview', dialog).textContent = prompt;
    const consent = query<HTMLInputElement>('#regenerate-consent', dialog);
    const confirm = query<HTMLButtonElement>('#regenerate-confirm', dialog);
    consent.addEventListener('change', () => { confirm.disabled = !consent.checked; });
    query('#cancel-regenerate', dialog).addEventListener('click', () => dialog.close());
    confirm.addEventListener('click', () => {
      if (!dialog.open || !this.root.contains(dialog) || !consent.checked || previewRequest(this.input) !== prompt || JSON.stringify(this.settings) !== destination) return;
      consent.checked = false; confirm.disabled = true; dialog.close();
      void this.generate(true, true);
    });
    dialog.showModal();
  }

  private formError(key: CopyKey): void { const error = query('#compose-error', this.root); error.hidden = false; error.textContent = t(this.locale, key); }

  private invalidateLink(): void {
    this.sealedUrl = ''; this.gift = null;
    const panel = this.root.querySelector<HTMLElement>('#share-panel');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    query('.steps [aria-current]', this.root).removeAttribute('aria-current');
    query('.steps li:nth-child(2)', this.root).setAttribute('aria-current', 'step');
  }

  private bindReview(): void {
    query<HTMLTextAreaElement>('#note', this.root).addEventListener('input', (event) => {
      const note = event.target as HTMLTextAreaElement;
      this.updateLengthValidity(note);
      query('#note-count', this.root).textContent = `${codePointLength(note.value)} / ${LIMITS.note}`;
      if (this.arrangement) this.arrangement.note = note.value;
      this.invalidateLink();
    });
    this.root.querySelectorAll<HTMLInputElement>('input[name="pot"]').forEach((input) => input.addEventListener('change', () => {
      this.pot = input.value as PotStyle; this.invalidateLink(); this.garden?.update({ pot: this.pot });
    }));
    query('#edit-message', this.root).addEventListener('click', () => this.navigate('compose'));
    query('#regenerate', this.root).addEventListener('click', () => { void this.generate(true); });
    query('#cancel-request', this.root).addEventListener('click', () => this.request?.abort());
    query('#seal', this.root).addEventListener('click', () => {
      const note = query<HTMLTextAreaElement>('#note', this.root);
      this.updateLengthValidity(note);
      if (!note.reportValidity()) return;
      if (!note.value.trim()) { note.setCustomValidity(t(this.locale, 'noteHelp')); note.reportValidity(); note.setCustomValidity(''); return; }
      this.arrangement!.note = safeText(note.value, LIMITS.note);
      if (!this.sealedUrl) { this.gift = this.currentGift(); this.gift.sentAt = Date.now(); this.sealedUrl = giftUrl(this.gift); }
      this.render();
      query('#share-panel', this.root).scrollIntoView({ behavior: 'instant', block: 'nearest' });
      query<HTMLInputElement>('#share-url', this.root).focus();
      query<HTMLInputElement>('#share-url', this.root).select();
    });
    query('#copy-link', this.root).addEventListener('click', () => { void this.copyLink(); });
  }

  private async copyLink(): Promise<void> {
    const url = this.sealedUrl;
    const field = query<HTMLInputElement>('#share-url', this.root);
    const success = await copyText(url);
    if (!field.isConnected || url !== this.sealedUrl) return;
    if (!success) { field.focus(); field.select(); }
    this.announce(success ? 'copied' : 'manualCopy');
  }

  private bindReceive(): void {
    query<HTMLInputElement>('#growth-age', this.root).addEventListener('input', (event) => {
      this.stopPlayback(); this.previewAge = Number((event.target as HTMLInputElement).value); this.updateGrowth();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-age]').forEach((button) => button.addEventListener('click', () => { this.stopPlayback(); this.previewAge = Number(button.dataset.age); this.updateGrowth(); }));
    query('#reset-time', this.root).addEventListener('click', () => { this.stopPlayback(); this.previewAge = null; this.updateGrowth(); });
    query('#play-growth', this.root).addEventListener('click', () => {
      if (this.playbackTimer) { this.stopPlayback(); return; }
      this.previewAge = 0; this.updateGrowth();
      query('#play-growth .btn-label', this.root).textContent = t(this.locale, 'stop');
      this.playbackTimer = setInterval(() => {
        this.previewAge = Math.min(18, (this.previewAge ?? 0) + 0.3); this.updateGrowth();
        if (this.previewAge >= 18) this.stopPlayback();
      }, 100);
    });
    query('#export-png', this.root).addEventListener('click', () => { void this.runExport('png'); });
    query('#export-frames', this.root).addEventListener('click', () => { void this.runExport('frames'); });
    query('#export-video', this.root).addEventListener('click', () => { void this.runExport('video'); });
    query('#cancel-export', this.root).addEventListener('click', () => this.exportRequest?.abort());
  }

  private syncLighting(): void {
    const hour = new Date().getHours();
    this.root.querySelector('.garden-frame')?.classList.toggle('is-night', isNightHour(hour));
    this.garden?.update({ hour });
  }

  private updateGrowth(): void {
    const age = this.displayedAge();
    this.syncLighting();
    this.garden?.update({ ageDays: age });
    query('#scene-age', this.root).textContent = t(this.locale, 'day', { day: Math.floor(age) });
    query('#scene-stage', this.root).innerHTML = this.stageName(age);
    query('#growth-day', this.root).textContent = t(this.locale, 'day', { day: Math.floor(age) });
    const slider = query<HTMLInputElement>('#growth-age', this.root);
    slider.value = String(age); slider.setAttribute('aria-valuetext', t(this.locale, 'day', { day: Math.floor(age) }));
    query('#preview-state', this.root).textContent = t(this.locale, this.previewAge === null ? 'realGrowth' : 'previewLabel');
    query('#reset-time', this.root).hidden = this.previewAge === null;
  }

  private stopPlayback(): void {
    if (this.playbackTimer) clearInterval(this.playbackTimer);
    this.playbackTimer = null;
    const button = this.root.querySelector<HTMLElement>('#play-growth');
    if (button) query('.btn-label', button).textContent = t(this.locale, 'play');
  }

  private async runExport(kind: 'png' | 'frames' | 'video'): Promise<void> {
    if (this.exportRequest || !this.garden || !this.gift) return;
    this.stopPlayback();
    const age = this.displayedAge(); const garden = this.garden;
    const format = query<HTMLSelectElement>('#poster-format', this.root).value as PosterFormat;
    const gift = { ...this.gift, locale: this.locale };
    const controller = new AbortController(); this.exportRequest = controller;
    const controls = Array.from(this.root.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('button, select, input[type="range"]'));
    const originalDisabled = controls.map((element) => element.disabled);
    controls.forEach((element) => { element.disabled = true; });
    const cancel = query<HTMLButtonElement>('#cancel-export', this.root); cancel.hidden = false; cancel.disabled = false;
    const status = query('#export-status', this.root);
    const onProgress = (progress: number) => { status.textContent = t(this.locale, 'exporting', { progress: Math.round(progress) }); };
    onProgress(0);
    try {
      const options = { onProgress, signal: controller.signal };
      const blob = kind === 'png' ? await exportPoster(garden, gift, age, format, options) : kind === 'frames' ? await exportFrames(garden, gift, options) : await exportVideo(garden, gift, options);
      if (controller.signal.aborted) return;
      downloadBlob(blob, `slow-bloom-house-${kind === 'png' ? format + '.png' : kind === 'frames' ? 'growth-frames.zip' : 'growth.webm'}`);
      status.textContent = t(this.locale, 'exportDone');
    } catch (error) {
      status.textContent = error instanceof DOMException && error.name === 'AbortError' ? '' : t(this.locale, 'exportError');
    } finally {
      if (this.exportRequest === controller) this.exportRequest = null;
      cancel.hidden = true;
      controls.forEach((element, index) => { element.disabled = originalDisabled[index]; });
      if (this.garden === garden) { garden.update({ ageDays: age }); this.updateGrowth(); }
    }
  }

  private openLibrary(): void {
    const dialog = query<HTMLDialogElement>('#library-dialog', this.root);
    dialog.innerHTML = `<div class="dialog-heading"><p class="eyebrow">${this.text('library')}</p><button class="secondary" id="close-library">${this.text('close')}</button></div><h2 id="library-title">${this.text('libraryTitle')}</h2><p class="library-intro">${this.text('libraryIntro')}</p><div class="library-search"><label for="library-search">${this.text('librarySearch')}</label><input type="search" id="library-search" autocomplete="off"></div><p id="library-empty" role="status"></p><div class="library-grid">${flowers.map((flower) => `<article><span class="flower-dot" style="background:${e(flower.color)}" aria-hidden="true"></span><h3>${e(flower.names[this.locale])}</h3><small><i>${e(flower.scientific)}</i></small>${(['chinese', 'japanese', 'western'] as const).map((culture) => `<p><strong>${this.text(culture)}</strong> ${e(meaningFor(flower, culture, this.locale))}</p>`).join('')}${flower.cautions.map((caution) => `<p class="caution"><strong>${this.text('caution')}</strong> ${e(caution.reason[this.locale])}</p>`).join('')}</article>`).join('')}</div>`;
    const search = query<HTMLInputElement>('#library-search', dialog);
    const empty = query('#library-empty', dialog);
    const cards = dialog.querySelectorAll<HTMLElement>('.library-grid article');
    const names = flowers.map((flower) => [flower.scientific, ...Object.values(flower.names)]
      .map((name) => name.normalize('NFKC').toLowerCase()));
    search.addEventListener('input', () => {
      const term = search.value.trim().normalize('NFKC').toLowerCase();
      let hasMatches = false;
      cards.forEach((card, index) => {
        const matches = names[index].some((name) => name.includes(term));
        card.hidden = !matches;
        hasMatches ||= matches;
      });
      empty.textContent = hasMatches ? '' : t(this.locale, 'libraryEmpty');
    });
    dialog.showModal();
    query('#close-library', dialog).addEventListener('click', () => dialog.close());
  }

  private announce(key: CopyKey): void {
    this.clearToast();
    const status = this.root.querySelector('#status');
    if (!status) return;
    // Separate mutations let an identical message produce another live-region update.
    status.textContent = '';
    this.toastShowTimer = setTimeout(() => {
      this.toastShowTimer = null;
      if (!status.isConnected) return;
      status.textContent = t(this.locale, key);
      this.toastTimer = setTimeout(() => { status.textContent = ''; this.toastTimer = null; }, 5000);
    }, 50);
  }

  private clearToast(): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    if (this.toastShowTimer !== null) clearTimeout(this.toastShowTimer);
    this.toastTimer = null; this.toastShowTimer = null;
    const status = this.root.querySelector('#status');
    if (status) status.textContent = '';
  }

  private cleanupView(): void {
    this.clearToast();
    this.garden?.dispose(); this.garden = null;
    if (this.clockTimer) clearInterval(this.clockTimer); this.clockTimer = null;
    this.stopPlayback();
  }
  dispose(): void {
    this.request?.abort(); this.exportRequest?.abort(); this.cleanupView();
    window.removeEventListener('hashchange', this.hashListener);
  }
}
