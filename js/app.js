/**
 * Eu Gero Meu Curriculo - aplicacao principal.
 */
(function () {
  'use strict';

  const {
    TEMPLATES, getActiveSections, normalizeEnabledSections, TEMPLATE_IDS,
    PAGE_MARGINS, PAGE_DENSITIES, PAGE_MODES
  } = EuGeroConfig;
  const { escapeHtml, escapeAttr, debounce } = EuGeroUtils;

  let state = EuGeroStorage.load();
  let currentView = 'characters';
  let suppressHash = false;
  let toastTimer = null;
  let pendingImportedDraft = false;
  let pendingValidationIssue = null;

  const els = {};
  const A4_BASE_WIDTH = 210 * 96 / 25.4;
  const A4_ASPECT = 297 / 210;

  // Contexto compartilhado com os módulos de tela (js/screens/*).
  // getState é função porque `state` é reatribuído (import, personagens, limpar).
  function buildScreenContext() {
    return {
      els,
      getState: () => state,
      replaceState: (next) => { state = next; pendingImportedDraft = false; },
      activeSections,
      saveState,
      showToast,
      openModal,
      navigateTo,
      goToStart,
      goToStep,
      goToWizard,
      resumeDraft,
      continueImportedDraft,
      hasPendingImportedDraft: () => pendingImportedDraft,
      updateTemplateIndicators,
      switchTemplate,
      renderSectionChecklist: () => EuGeroStartScreen.renderSectionChecklist(),
      scaleReviewPreviews,
      debouncedUpdatePreviews: (...args) => debouncedUpdatePreviews(...args),
      escapeHtml,
      escapeAttr
    };
  }

  function initScreens() {
    const ctx = buildScreenContext();
    EuGeroStartScreen.init(ctx);
    EuGeroWizardScreen.init(ctx);
    EuGeroReviewScreen.init(ctx);
  }

  function updateThemeToggleLabel(theme) {
    const btn = document.getElementById('btn-theme-toggle');
    if (!btn) return;
    const names = { light: 'Claro', dark: 'Escuro', black: 'Preto' };
    const nextNames = { light: 'Escuro', dark: 'Preto', black: 'Claro' };
    const current = theme || document.documentElement.getAttribute('data-theme') || 'light';
    btn.title = `Tema: ${names[current] || current} - clique para alternar para ${nextNames[current] || 'Claro'}`;
    btn.setAttribute('aria-label', `Alternar tema (atual: ${names[current] || current})`);
  }

  function updateCrossSiteLinks() {
    if (typeof window === 'undefined' || !window.location) return;
    const hostname = window.location.hostname || '';
    const protocol = window.location.protocol || '';
    const isProd = hostname === 'classificavagas.com';
    const isLocalFile = protocol === 'file:';
    const vagasTarget = isProd ? '/#vagas' : (isLocalFile ? '../project-classificavagas-page-jobs/index.html#vagas' : '../#vagas');
    const homeTarget = isProd ? '/#home' : (isLocalFile ? '../project-classificavagas-page-jobs/index.html#home' : '../#home');

    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('a[href*="#vagas"]').forEach((link) => {
        link.href = vagasTarget;
      });
      document.querySelectorAll('a[href*="#home"]').forEach((link) => {
        link.href = homeTarget;
      });
    }
  }

  function init() {
    cacheElements();
    ensureToastStructure();
    initScreens();
    bindGlobalEvents();
    updateThemeToggleLabel();
    updateCrossSiteLinks();

    // Sem hash na URL, sempre abrir na home; deep links por hash continuam valendo.
    const initialRoute = EuGeroRouter.getInitialRoute();
    if (initialRoute) {
      applyRouteState(initialRoute);
    } else {
      currentView = 'characters';
    }

    EuGeroRouter.subscribe((route) => {
      if (suppressHash) return;
      applyRouteState(route);
      render();
    });

    render();
  }

  function cacheElements() {
    els.screenCharacters = document.getElementById('screen-characters');
    els.screenStart = document.getElementById('screen-start');
    els.screenWizard = document.getElementById('screen-wizard');
    els.screenReview = document.getElementById('screen-review');
    els.screenGuide = document.getElementById('screen-guide');
    els.wizardSteps = document.getElementById('wizard-steps');
    els.wizardTimeline = document.getElementById('wizard-timeline');
    els.sectionChecklist = document.getElementById('section-checklist');
    els.reviewContent = document.getElementById('review-content');
    els.guideContent = document.getElementById('guide-content');
    els.modalTemplate = document.getElementById('modal-template');
    els.fileImport = document.getElementById('file-import');
    els.toast = document.getElementById('toast');
    els.previewOverlay = document.getElementById('preview-overlay');
    els.savedIndicator = document.getElementById('saved-indicator');
    els.previewMobileDock = document.getElementById('preview-mobile-dock');
    els.toastMessage = document.getElementById('toast-message');
    els.toastAction = document.getElementById('toast-action');
    els.progressBar = document.getElementById('wizard-progress-bar');
    els.progressText = document.getElementById('wizard-progress-text');
  }

  function ensureToastStructure() {
    if (!els.toast) return;
    if (!els.toastMessage) {
      els.toastMessage = document.createElement('span');
      els.toastMessage.id = 'toast-message';
      els.toast.appendChild(els.toastMessage);
    }
    if (!els.toastAction) {
      els.toastAction = document.createElement('button');
      els.toastAction.type = 'button';
      els.toastAction.id = 'toast-action';
      els.toastAction.className = 'toast-action btn btn-ghost btn-sm';
      els.toastAction.hidden = true;
      els.toast.appendChild(els.toastAction);
    }
  }

  function activeSections() {
    return getActiveSections(state.enabledSections);
  }

  function validateResume() {
    return EuGeroValidation.validateResume(state, activeSections());
  }

  function resolveWizardSectionId(sectionId) {
    const sections = activeSections();
    if (sectionId) {
      const idx = sections.findIndex((s) => s.id === sectionId);
      if (idx >= 0) {
        state.currentStep = idx;
        return sectionId;
      }
    }
    return sections[state.currentStep]?.id || sections[0]?.id || null;
  }

  function applyRouteState(route) {
    currentView = route.view || 'characters';
    if (currentView === 'review') {
      const gate = validateResume();
      if (gate.valid) {
        EuGeroReviewScreen.syncGalleryToTemplate();
        return true;
      }
      const firstIssue = gate.firstIssue;
      state.currentStep = firstIssue?.stepIndex || 0;
      const sectionId = firstIssue?.sectionId || resolveWizardSectionId(null);
      pendingValidationIssue = firstIssue;
      currentView = 'wizard';
      EuGeroRouter.setHash('wizard', sectionId, { replace: true });
      showToast('Revise os campos obrigatórios antes de abrir a revisão.', { error: true });
      return false;
    }
    if (currentView === 'wizard') {
      resolveWizardSectionId(route.sectionId);
    }
    return true;
  }

  function navigateTo(view, sectionId, { replace = false } = {}) {
    currentView = view;
    let hashSectionId = null;
    if (view === 'wizard') {
      hashSectionId = resolveWizardSectionId(sectionId);
    }
    render();
    // Cada tela comeca do topo: sem isso, trocar de passo com a pagina
    // rolada deixa o usuario no meio do conteudo novo, sem ver o titulo.
    window.scrollTo(0, 0);
    suppressHash = true;
    EuGeroRouter.setHash(view, hashSectionId, { replace });
    suppressHash = false;
    saveState();
  }

  function goToStart() {
    navigateTo('start');
  }

  function setRouteWithoutSaving(view, { replace = false } = {}) {
    currentView = view;
    render();
    window.scrollTo(0, 0);
    suppressHash = true;
    EuGeroRouter.setHash(view, null, { replace });
    suppressHash = false;
  }

  function loadDraft() {
    const draft = EuGeroStorage.loadDraft();
    if (!draft || !EuGeroStorage.hasContent(draft)) return null;
    state = draft;
    pendingImportedDraft = false;
    return state;
  }

  function resumeDraft() {
    if (!loadDraft()) {
      showToast('Não há um rascunho disponível para continuar.', { error: true });
      render();
      return false;
    }
    goToWizard();
    return true;
  }

  function clearLocalData() {
    const cleared = EuGeroStorage.clearLocalData();
    if (!cleared) {
      showToast('Não foi possível apagar os dados locais. Tente novamente.', { error: true });
      return false;
    }
    state = EuGeroConfig.createEmptyState();
    pendingImportedDraft = false;
    setRouteWithoutSaving('characters', { replace: true });
    showToast('Dados locais apagados deste navegador.');
    return true;
  }

  function startNewDraft() {
    const confirmed = window.confirm('Começar de novo apagará o rascunho salvo neste navegador. Arquivos JSON já baixados não serão afetados. Deseja continuar?');
    if (!confirmed || !clearLocalData()) return false;
    setRouteWithoutSaving('start', { replace: true });
    return true;
  }

  function startWizard() {
    state.currentStep = 0;
    const sectionId = activeSections()[0]?.id || null;
    navigateTo('wizard', sectionId);
  }

  function continueImportedDraft() {
    if (!pendingImportedDraft) return false;
    pendingImportedDraft = false;
    goToWizard(state.currentStep);
    return true;
  }

  function goToWizard(step) {
    const sections = activeSections();
    if (typeof step === 'number') {
      state.currentStep = Math.min(Math.max(0, step), Math.max(0, sections.length - 1));
    }
    navigateTo('wizard', sections[state.currentStep]?.id || null);
  }

  function goToReview() {
    const gate = validateResume();
    if (!gate.valid) {
      const firstIssue = gate.firstIssue;
      state.currentStep = firstIssue?.stepIndex || 0;
      navigateTo('wizard', firstIssue?.sectionId || activeSections()[0]?.id || null, { replace: true });
      if (firstIssue) EuGeroWizardScreen.revealValidationError(firstIssue.sectionId, firstIssue);
      showToast('Revise os campos obrigatórios antes de abrir a revisão.', { error: true });
      return false;
    }
    EuGeroReviewScreen.syncGalleryToTemplate();
    navigateTo('review');
    return true;
  }

  function goToGuide() {
    navigateTo('guide');
  }

  function bindGlobalEvents() {
    EuGeroStartScreen.renderTemplatePickers();

    document.getElementById('btn-go-home')?.addEventListener('click', (e) => { e.preventDefault(); navigateTo('characters'); });
    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      if (window.cvThemeInit) {
        const next = window.cvThemeInit.cycleTheme();
        updateThemeToggleLabel(next);
      }
    });
    document.getElementById('wizard-form')?.addEventListener('submit', (e) => e.preventDefault());
    document.getElementById('btn-start-new')?.addEventListener('click', startNewDraft);
    document.getElementById('btn-clear-local-data')?.addEventListener('click', () => {
      const confirmed = window.confirm('Isto apagará o rascunho e as preferências salvos localmente neste navegador. Arquivos JSON já baixados não serão afetados e a ação não pode ser desfeita. Deseja apagar os dados locais?');
      if (confirmed) clearLocalData();
    });

    document.getElementById('btn-start-wizard')?.addEventListener('click', startWizard);
    document.getElementById('btn-back-start')?.addEventListener('click', () => navigateTo('characters'));
    document.getElementById('btn-prev-template-start')?.addEventListener('click', () => cycleTemplate(-1));
    document.getElementById('btn-next-template-start')?.addEventListener('click', () => cycleTemplate(1));
    document.getElementById('btn-prev-template')?.addEventListener('click', () => cycleTemplate(-1));
    document.getElementById('btn-next-template')?.addEventListener('click', () => cycleTemplate(1));
    document.getElementById('btn-prev-template-overlay')?.addEventListener('click', () => cycleTemplate(-1));
    document.getElementById('btn-next-template-overlay')?.addEventListener('click', () => cycleTemplate(1));
    document.getElementById('btn-prev')?.addEventListener('click', prevStep);
    document.getElementById('btn-next')?.addEventListener('click', nextStep);
    document.getElementById('btn-finish')?.addEventListener('click', () => goToReview());
    document.getElementById('btn-back-wizard')?.addEventListener('click', () => goToWizard());
    document.getElementById('btn-wizard-to-start')?.addEventListener('click', goToStart);
    document.getElementById('btn-gal-prev')?.addEventListener('click', () => EuGeroReviewScreen.galleryStep(-1));
    document.getElementById('btn-gal-next')?.addEventListener('click', () => EuGeroReviewScreen.galleryStep(1));
    document.getElementById('btn-export-pdf')?.addEventListener('click', () => EuGeroReviewScreen.downloadPdf());
    document.getElementById('btn-print-review')?.addEventListener('click', () => EuGeroReviewScreen.printCv());
    document.getElementById('btn-guide')?.addEventListener('click', goToGuide);
    document.getElementById('btn-back-review')?.addEventListener('click', goToReview);
    document.getElementById('btn-export-json-review')?.addEventListener('click', exportJson);
    els.fileImport?.addEventListener('change', handleImport);

    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.closest('.modal')));
    });

    document.getElementById('modal-template')?.addEventListener('click', (e) => {
      const opt = e.target.closest('.modal-template-option');
      if (opt) {
        switchTemplate(opt.dataset.template);
        closeModal(els.modalTemplate);
      }
    });

    document.getElementById('btn-toggle-preview-start')?.addEventListener('click', (e) => openPreviewOverlay(e.currentTarget));
    document.getElementById('btn-change-template-start')?.addEventListener('click', (e) => {
      EuGeroStartScreen.renderTemplatePickers();
      openModal(els.modalTemplate, e.currentTarget);
    });
    document.querySelectorAll('[data-open-template-modal]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (els.previewOverlay && !els.previewOverlay.hidden) closePreviewOverlay();
        EuGeroStartScreen.renderTemplatePickers();
        openModal(els.modalTemplate, e.currentTarget);
      });
    });
    document.getElementById('btn-expand-mobile-preview')?.addEventListener('click', (e) => openPreviewOverlay(e.currentTarget));
    document.getElementById('btn-close-preview')?.addEventListener('click', () => closePreviewOverlay());
    els.previewOverlay?.addEventListener('click', (e) => {
      if (e.target === els.previewOverlay) {
        closePreviewOverlay();
      }
    });

    window.addEventListener('resize', debounce(scaleReviewPreviews, 100));
    window.addEventListener('beforeprint', () => EuGeroReviewScreen.syncPrintCv());

    document.querySelectorAll('.modal').forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });
  }

  function saveState() {
    state.enabledSections = normalizeEnabledSections(state.enabledSections);
    state.skills = EuGeroConfig.parseSkillsText(state.skillsText);
    const saved = EuGeroStorage.save(state);
    if (saved) {
      flashSavedIndicator();
    } else {
      hideSavedIndicator();
      showToast('Não foi possível salvar neste dispositivo. Baixe um backup antes de fechar a página.', {
        error: true,
        actionLabel: 'Baixar backup',
        onAction: exportJson,
        duration: 8000
      });
    }
    return saved;
  }

  function flashSavedIndicator() {
    const el = els.savedIndicator || document.getElementById('saved-indicator');
    if (!el) return;
    const textEl = el.querySelector('.nav-saved-text');
    if (textEl) textEl.textContent = 'Salvo localmente';
    else el.textContent = 'Salvo';
    el.hidden = false;
    el.classList.add('visible');
    clearTimeout(flashSavedIndicator._timer);
    flashSavedIndicator._timer = setTimeout(() => {
      el.classList.remove('visible');
      el.hidden = true;
    }, 2000);
  }

  function hideSavedIndicator() {
    const el = els.savedIndicator || document.getElementById('saved-indicator');
    clearTimeout(flashSavedIndicator._timer);
    flashSavedIndicator._timer = null;
    if (!el) return;
    el.classList.remove('visible');
    el.hidden = true;
  }

  function setPageOption(key, value, focusedName) {
    state[key] = value;
    saveState();
    renderPageControls();
    if (focusedName) {
      document.querySelector(`input[name="${focusedName}"][value="${value}"]`)?.focus();
    }
    if (els.previewMobileDock) {
      els.previewMobileDock.hidden = (currentView !== 'start' && currentView !== 'wizard');
    }
    if (currentView === 'review') EuGeroReviewScreen.renderReview();
    debouncedUpdatePreviews();
  }

  function renderPageControls() {
    const containers = document.querySelectorAll('[data-page-controls]');
    if (!containers.length) return;
    const seg = (name, title, cur, opts) => `
      <div>
        <div class="cv-pc-label">${title}</div>
        <div class="seg">
          ${opts.map((o) => `<label class="seg-opt"><input type="radio" name="${name}" value="${o.v}" ${cur === o.v ? 'checked' : ''}>${o.l}</label>`).join('')}
        </div>
      </div>`;
    containers.forEach((c, ci) => {
      c.innerHTML = `<div class="cv-page-controls">
        ${seg(`pc-margin-${ci}`, 'Margens', state.margin || 'padrao', PAGE_MARGINS)}
        ${seg(`pc-density-${ci}`, 'Espaçamento', state.density || 'normal', PAGE_DENSITIES)}
        ${seg(`pc-mode-${ci}`, 'Extensão', state.pageMode || 'compact', PAGE_MODES)}
      </div>`;
      c.querySelectorAll(`input[name="pc-margin-${ci}"]`).forEach((inp) => {
        inp.addEventListener('change', () => setPageOption('margin', inp.value, inp.name));
      });
      c.querySelectorAll(`input[name="pc-density-${ci}"]`).forEach((inp) => {
        inp.addEventListener('change', () => setPageOption('density', inp.value, inp.name));
      });
      c.querySelectorAll(`input[name="pc-mode-${ci}"]`).forEach((inp) => {
        inp.addEventListener('change', () => setPageOption('pageMode', inp.value, inp.name));
      });
    });
  }

  function cycleTemplate(dir) {
    const i = TEMPLATE_IDS.indexOf(state.template);
    const next = TEMPLATE_IDS[(i + dir + TEMPLATE_IDS.length) % TEMPLATE_IDS.length];
    switchTemplate(next);
  }

  function switchTemplate(templateId) {
    state.template = templateId;
    document.querySelectorAll('.template-card, .modal-template-option').forEach((card) => {
      const selected = card.dataset.template === templateId;
      card.classList.toggle('selected', selected);
      if (card.hasAttribute('aria-pressed')) card.setAttribute('aria-pressed', String(selected));
    });
    saveState();
    updateTemplateIndicators();
    if (currentView === 'review') {
      EuGeroReviewScreen.syncGalleryToTemplate();
      EuGeroReviewScreen.renderReview();
    }
    debouncedUpdatePreviews();
  }

  function updateTemplateIndicators() {
    document.querySelectorAll('[data-current-template]').forEach((el) => {
      el.textContent = TEMPLATES[state.template]?.name || 'Classico';
    });
    // Contador do preview do start (mesmo formato da galeria da review).
    const startCounter = document.getElementById('start-gallery-counter');
    if (startCounter) {
      const idx = TEMPLATE_IDS.indexOf(state.template);
      startCounter.textContent = `${idx + 1} de ${TEMPLATE_IDS.length}`;
    }
    const startAtsNote = document.getElementById('start-ats-note');
    if (startAtsNote) {
      const meta = TEMPLATES[state.template];
      startAtsNote.textContent = meta?.atsFriendly
        ? 'Estrutura simples, que costuma facilitar a leitura por plataformas de recrutamento.'
        : 'Este visual pode dificultar a leitura automática. Para candidaturas em plataformas de recrutamento, prefira um modelo de uma coluna.';
    }
  }

  function goToStep(stepIndex) {
    const sections = activeSections();
    if (stepIndex < 0 || stepIndex >= sections.length) return;
    state.currentStep = stepIndex;
    navigateTo('wizard', sections[stepIndex].id);
  }

  function prevStep() {
    if (state.currentStep > 0) {
      goToStep(state.currentStep - 1);
    } else {
      goToStart();
    }
  }

  function nextStep() {
    const isValid = EuGeroWizardScreen.validateCurrentStep();
    const sections = activeSections();
    const decision = EuGeroValidation.resolveStepAdvance(isValid, state.currentStep, sections.length);

    if (decision.action === 'advance') {
      goToStep(decision.step);
    } else if (decision.action === 'review') {
      goToReview({ validate: true });
    }
  }

  function showView(view) {
    if (els.screenCharacters) els.screenCharacters.hidden = view !== 'characters';
    els.screenStart.hidden = view !== 'start';
    els.screenWizard.hidden = view !== 'wizard';
    els.screenReview.hidden = view !== 'review';
    els.screenGuide.hidden = view !== 'guide';
    if (els.previewMobileDock) {
      els.previewMobileDock.hidden = (view !== 'start' && view !== 'wizard');
      els.previewMobileDock.style.bottom = view === 'wizard'
        ? 'calc(4.8rem + env(safe-area-inset-bottom))'
        : 'calc(16px + env(safe-area-inset-bottom))';
    }
  }

  function render() {
    showView(currentView);
    updateTemplateIndicators();
    document.querySelectorAll('.template-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.template === state.template);
    });

    if (currentView === 'characters') {
      EuGeroStartScreen.renderCharacterGrid();
    } else if (currentView === 'start') {
      EuGeroStartScreen.renderSectionChecklist();
      EuGeroStartScreen.updateTemplatePreviewMinis();
      debouncedUpdatePreviews();
    } else if (currentView === 'wizard') {
      EuGeroWizardScreen.renderWizardStep();
      if (pendingValidationIssue) {
        const issue = pendingValidationIssue;
        pendingValidationIssue = null;
        EuGeroWizardScreen.revealValidationError(issue.sectionId, issue);
      }
      debouncedUpdatePreviews();
    } else if (currentView === 'review') {
      EuGeroReviewScreen.renderReview();
    } else if (currentView === 'guide') {
      EuGeroLinkedInGuide.renderGuide(els.guideContent, state);
    }
    renderPageControls();
    observeA4Wraps();
    requestAnimationFrame(scaleReviewPreviews);
  }

  let a4Observer = null;

  function observeA4Wraps() {
    if (a4Observer || typeof ResizeObserver === 'undefined') return;
    a4Observer = new ResizeObserver(() => scaleReviewPreviews());
    document.querySelectorAll('.preview-a4-wrap, .preview-stage').forEach((el) => a4Observer.observe(el));
  }

  function scaleReviewPreviews() {
    const isDesktopStudio = typeof window !== 'undefined' && window.innerWidth >= 1024;
    document.querySelectorAll('.preview-a4-wrap > .preview-content').forEach((preview) => {
      const wrap = preview.parentElement;
      const stage = wrap.closest('.preview-stage');
      const wizardStrip = !isDesktopStudio && wrap.closest('#screen-wizard');
      if (wizardStrip && stage && stage.clientWidth > 40) {
        const availW = Math.max(160, stage.clientWidth - 8);
        const scale = Math.min(1, availW / A4_BASE_WIDTH);
        preview.style.width = '210mm';
        preview.style.transform = 'none';
        wrap.style.width = '210mm';
        wrap.style.maxWidth = 'none';
        wrap.style.transform = `scale(${scale})`;
        wrap.style.transformOrigin = 'top center';
        return;
      }
      wrap.style.transform = '';
      wrap.style.transformOrigin = '';
      wrap.style.maxWidth = '';
      if (isDesktopStudio && stage && stage.clientHeight > 60 && stage.clientWidth > 60) {
        const twoPages = wrap.classList.contains('preview-a4-wrap-two-pages');
        stage.classList.toggle('preview-stage-scrollable', twoPages);
        const availW = stage.clientWidth - 16;
        const availH = stage.clientHeight - 16;
        const fitW = twoPages
          ? Math.min(availW - 8, (availH / A4_ASPECT) * 1.18)
          : Math.min(availW, availH / A4_ASPECT);
        const finalW = Math.max(180, Math.floor(fitW));
        wrap.style.width = `${finalW}px`;
        const scale = finalW / A4_BASE_WIDTH;
        preview.style.width = '210mm';
        preview.style.transform = `scale(${scale})`;
        return;
      }
      if (wrap.style) wrap.style.width = '';
      const width = wrap.clientWidth;
      if (width <= 0) return;
      const scale = width / A4_BASE_WIDTH;
      preview.style.width = '210mm';
      preview.style.transform = `scale(${scale})`;
    });
  }

  function updateProgressBar() {
    const bar = els.progressBar || document.getElementById('wizard-progress-bar');
    const text = els.progressText || document.getElementById('wizard-progress-text');
    if (!bar || !text) return;
    const progress = EuGeroScoring.calculateProgress(state);
    bar.style.width = `${progress}%`;
    text.textContent = `${progress}% preenchido`;
  }

  function updateAllPreviews() {
    const sections = activeSections();
    document.querySelectorAll('[data-preview]').forEach((container) => {
      EuGeroPreview.updatePreview(container, state, state.template, sections);
    });
    // A previa da review nao tem [data-preview] (id proprio): atualiza a parte
    // para refletir margem/espacamento e troca de modelo.
    if (currentView === 'review') EuGeroReviewScreen.renderReviewGallery();
    updateMobilePreviewDock();
    EuGeroStartScreen.updateTemplatePreviewMinis();
    updateProgressBar();
    requestAnimationFrame(scaleReviewPreviews);
  }

  const debouncedUpdatePreviews = debounce(updateAllPreviews, 150);

  function updateMobilePreviewDock() {
    const fit = document.getElementById('preview-mobile-fit');
    if (!fit) return;
    const pageFit = EuGeroScoring.scorePageFit(state, activeSections());
    const pageLimit = state.pageMode === 'detailed' ? 2 : 1;
    const requiresReview = pageFit.level === 'overflow' || (pageLimit === 1 && pageFit.level === 'warning');
    fit.textContent = requiresReview ? 'revisar' : pageLimit === 2 ? 'até 2 páginas' : '1 página';
    fit.className = `preview-mobile-fit preview-mobile-fit-${requiresReview ? pageFit.level : pageLimit === 2 ? 'detailed' : 'ok'}`;
  }

  function exportJson() {
    EuGeroStorage.downloadJson(state);
    showToast('Rascunho salvo em arquivo.');
  }

  function exportState() {
    return EuGeroStorage.exportState(state);
  }

  function handleImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      showToast('Selecione um arquivo .json válido.', { error: true });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = EuGeroStorage.deserialize(reader.result);
        if (!result.valid) {
          showToast(result.error, { error: true });
          return;
        }
        state = result.data;
        pendingImportedDraft = true;
        setRouteWithoutSaving('characters', { replace: true });
        showToast('Rascunho carregado. Continue quando estiver pronto.', {
          actionLabel: 'Continuar rascunho',
          onAction: continueImportedDraft,
          duration: 8000
        });
      } catch {
        showToast('Este arquivo está corrompido ou não é válido. Tente outro.', { error: true });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function syncBodyScrollLock() {
    const modalOpen = !!document.querySelector('.modal:not([hidden])');
    const overlayOpen = els.previewOverlay && !els.previewOverlay.hidden;
    document.body.classList.toggle('modal-open', modalOpen || overlayOpen);
  }

  function openModal(modal, trigger) {
    if (!modal) return;
    EuGeroA11y.openDialog(modal, trigger);
    syncBodyScrollLock();
  }

  function closeModal(modal) {
    if (!modal) return;
    EuGeroA11y.closeDialog(modal);
    syncBodyScrollLock();
  }

  function openPreviewOverlay(trigger) {
    if (!els.previewOverlay) return;
    EuGeroA11y.openOverlay(els.previewOverlay, trigger);
    syncBodyScrollLock();
    updateAllPreviews();
  }

  function closePreviewOverlay() {
    if (!els.previewOverlay) return;
    EuGeroA11y.closeOverlay(els.previewOverlay);
    syncBodyScrollLock();
  }

  function showToast(message, options = {}) {
    if (!els.toast) return;
    ensureToastStructure();

    const { error = false, actionLabel = '', onAction = null, duration = 3000 } = options;

    els.toastMessage.textContent = message;
    els.toast.className = 'toast visible' + (error ? ' toast-error' : '');
    els.toast.setAttribute('role', error ? 'alert' : 'status');
    els.toast.setAttribute('aria-live', error ? 'assertive' : 'polite');

    clearTimeout(toastTimer);
    els.toastAction.onclick = null;

    if (actionLabel && typeof onAction === 'function') {
      els.toastAction.textContent = actionLabel;
      els.toastAction.hidden = false;
      els.toastAction.onclick = () => {
        onAction();
        hideToast();
      };
      els.toast.style.pointerEvents = 'auto';
    } else {
      els.toastAction.hidden = true;
      els.toast.style.pointerEvents = 'none';
    }

    toastTimer = setTimeout(hideToast, duration);
  }

  function hideToast() {
    if (!els.toast) return;
    els.toast.className = 'toast';
    els.toast.style.pointerEvents = 'none';
    if (els.toastAction) els.toastAction.hidden = true;
  }

  window.EuGeroApp = {
    getState: () => JSON.parse(JSON.stringify(state)),
    setState: (newState) => {
      state = EuGeroStorage.mergeWithDefaults(newState);
      pendingImportedDraft = false;
      render();
    },
    switchTemplate: (t) => switchTemplate(t),
    getTemplate: () => state.template,
    getActiveSections: () => activeSections(),
    getCurrentView: () => currentView,
    navigateTo,
    goToReview,
    render,
    saveState,
    loadDraft,
    resumeDraft,
    continueImportedDraft,
    hasPendingImportedDraft: () => pendingImportedDraft,
    exportState,
    clearLocalData,
    showToast,
    debouncedUpdatePreviews
  };

  document.addEventListener('DOMContentLoaded', init);
})();
