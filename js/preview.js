/**
 * Prévia ao vivo do currículo nas cinco famílias estruturais.
 */
const EuGeroPreview = (function () {
  const { getSkillsFromState, getActiveSections } = EuGeroConfig;

  const { escapeHtml, escapeAttr, safeUrl, formatUrlDisplay } = EuGeroUtils;

  function renderUrlLink(url) {
    const href = safeUrl(url);
    // Sem esquema http(s) valido o valor vira texto puro: melhor mostrar o que
    // a pessoa digitou do que entregar um link executavel.
    if (!href) return escapeHtml(url);
    const display = typeof formatUrlDisplay === 'function'
      ? formatUrlDisplay(url)
      : String(url || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
    return `<a class="cv-linkedin-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(display)}</a>`;
  }

  function buildContactParts(personal) {
    const parts = [personal.email, personal.phone, personal.location].filter(Boolean).map(escapeHtml);
    if (personal.linkedinUrl) parts.push(renderUrlLink(personal.linkedinUrl));
    return parts;
  }

  function formatPeriod(start, end, isCurrent) {
    if (typeof EuGeroDates !== 'undefined') {
      return EuGeroDates.formatPeriod(start, end, isCurrent);
    }
    if (!start && !end) return '';
    return `${start || ''}${start && end ? ' - ' : ''}${isCurrent ? 'Atual' : (end || '')}`;
  }

  function fmtDate(value) {
    if (typeof EuGeroDates !== 'undefined') return EuGeroDates.formatDisplayDate(value, false);
    return value || '';
  }

  function renderSection(title, content) {
    if (!content) return '';
    return `<section class="cv-section"><h2>${escapeHtml(title)}</h2>${content}</section>`;
  }

  function renderSkeletonSection(title) {
    return `<section class="cv-section cv-section-skeleton"><h2>${escapeHtml(title)}</h2><div class="cv-skeleton-lines"><span></span><span></span></div></section>`;
  }

  function hasExperienceData(items) {
    return items?.some(e => e.company || e.title || e.description);
  }

  function hasEducationData(items) {
    return items?.some(e => e.institution || e.degree);
  }

  function hasListData(items, keys) {
    return items?.some(item => keys.some(k => item[k]?.trim?.()));
  }

  function renderExperiences(items, showSkeleton) {
    if (hasExperienceData(items)) {
      const html = items.filter(e => e.company || e.title).map(e => `
        <article class="cv-item">
          <div class="cv-item-header">
            <strong>${escapeHtml(e.title || 'Cargo')}</strong>
            <span class="cv-period">${escapeHtml(e.period || formatPeriod(e.startDate, e.endDate, e.endCurrent))}</span>
          </div>
          <div class="cv-item-sub">${escapeHtml(e.company || '')}</div>
          ${e.description ? `<p class="cv-desc">${escapeHtml(e.description).replace(/\n/g, '<br>')}</p>` : ''}
        </article>
      `).join('');
      return renderSection('Experiência', html);
    }
    return showSkeleton ? renderSkeletonSection('Experiência') : '';
  }

  function renderEducation(items, showSkeleton) {
    if (hasEducationData(items)) {
      const html = items.filter(e => e.institution || e.degree).map(e => `
        <article class="cv-item">
          <div class="cv-item-header">
            <strong>${escapeHtml(e.degree || 'Curso')}</strong>
            <span class="cv-period">${escapeHtml(e.period || formatPeriod(e.startDate, e.endDate))}</span>
          </div>
          <div class="cv-item-sub">${escapeHtml(e.institution || '')}</div>
        </article>
      `).join('');
      return renderSection('Formação', html);
    }
    return showSkeleton ? renderSkeletonSection('Formação') : '';
  }

  function renderSkills(state, showSkeleton) {
    const skills = getSkillsFromState(state);
    if (skills.length) {
      // Linha única separada por "·", com non-breaking space para o marcador não orfanar na linha seguinte.
      const html = `<p class="cv-summary">${skills.map(s => escapeHtml(s.name || s)).join('&nbsp;· ')}</p>`;
      return renderSection('Habilidades', html);
    }
    return showSkeleton ? renderSkeletonSection('Habilidades') : '';
  }

  function renderLanguages(items, showSkeleton) {
    if (hasListData(items, ['language'])) {
      const line = items.filter(l => l.language)
        .map(l => `${escapeHtml(l.language)}${l.level ? ` (${escapeHtml(l.level)})` : ''}`)
        .join('&nbsp;· ');
      return renderSection('Idiomas', `<p class="cv-summary">${line}</p>`);
    }
    return showSkeleton ? renderSkeletonSection('Idiomas') : '';
  }

  function renderGenericList(title, items, keys, formatter, showSkeleton) {
    if (hasListData(items, keys)) {
      const html = items.filter(item => keys.some(k => item[k]?.trim?.())).map(formatter).join('');
      return renderSection(title, html);
    }
    return showSkeleton ? renderSkeletonSection(title) : '';
  }

  function buildContent(state, enabledSections, options) {
    const sidebarLayout = options?.sidebarLayout === true;
    const showSkeleton = options?.mode !== 'export';
    const enabled = enabledSections || getActiveSections(state.enabledSections);
    const p = state.personal || {};
    const sectionMarkup = {
      summary: state.summary?.trim()
        ? renderSection('Resumo', `<p class="cv-summary">${escapeHtml(state.summary).replace(/\n/g, '<br>')}</p>`)
        : (showSkeleton ? renderSkeletonSection('Resumo') : ''),
      experiences: renderExperiences(state.experiences, showSkeleton),
      education: renderEducation(state.education, showSkeleton),
      skills: sidebarLayout ? '' : renderSkills(state, showSkeleton),
      languages: sidebarLayout ? '' : renderLanguages(state.languages, showSkeleton),
      certifications: renderGenericList('Certificações', state.certifications, ['name'], c => `
        <article class="cv-item"><strong>${escapeHtml(c.name)}</strong><div class="cv-item-sub">${escapeHtml(c.issuer || '')}${(c.year || c.date) ? ` · ${escapeHtml(c.year || fmtDate(c.date))}` : ''}</div></article>
      `, showSkeleton),
      projects: renderGenericList('Projetos', state.projects, ['name'], p => `
        <article class="cv-item"><strong>${escapeHtml(p.name)}</strong>${safeUrl(p.url) ? `<div class="cv-item-sub">${renderUrlLink(p.url)}</div>` : ''}${p.description ? `<p class="cv-desc">${escapeHtml(p.description).replace(/\n/g, '<br>')}</p>` : ''}</article>
      `, showSkeleton),
      volunteering: renderGenericList('Voluntariado', state.volunteering, ['organization'], v => `
        <article class="cv-item">
          <div class="cv-item-header">
            <strong>${escapeHtml(v.role || 'Função')} · ${escapeHtml(v.organization)}</strong>
            <span class="cv-period">${escapeHtml(formatPeriod(v.startDate, v.endDate, v.endCurrent))}</span>
          </div>
        </article>
      `, showSkeleton),
      publications: renderGenericList('Publicações', state.publications, ['title'], pub => `
        <article class="cv-item"><strong>${escapeHtml(pub.title)}</strong><div class="cv-item-sub">${escapeHtml(pub.publisher || '')}</div></article>
      `, showSkeleton),
      awards: renderGenericList('Prêmios e Honrarias', state.awards, ['title'], a => `
        <article class="cv-item"><strong>${escapeHtml(a.title)}</strong> · ${escapeHtml(a.issuer || '')}</article>
      `, showSkeleton),
      organizations: renderGenericList('Organizações', state.organizations, ['name'], o => `
        <article class="cv-item"><strong>${escapeHtml(o.name)}</strong> · ${escapeHtml(o.role || '')}</article>
      `, showSkeleton),
      courses: renderGenericList('Cursos', state.courses, ['name'], c => `
        <article class="cv-item"><strong>${escapeHtml(c.name)}</strong><div class="cv-item-sub">${escapeHtml(c.institution || '')}</div></article>
      `, showSkeleton)
    };
    const content = enabled.map(section => sectionMarkup[section.id] || '').join('');

    return { personal: p, content };
  }

  function renderSidebarLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: true, mode });
    const showSkeleton = mode !== 'export';
    const skills = getSkillsFromState(state);
    const enabled = enabledSections || getActiveSections(state.enabledSections);
    const enabledSet = new Set(enabled.map(s => s.id));
    const contactLines = [
      personal.email || 'seu@email.com',
      personal.phone || '(00) 00000-0000',
      personal.location || 'Cidade, UF'
    ];
    const showSkillsBlock = enabledSet.has('skills') && (skills.length || showSkeleton);
    const showLanguagesBlock = enabledSet.has('languages') && (state.languages?.length || showSkeleton);

    return `
      <div class="cv cv-sidebar-layout template-${templateId}">
        <aside class="cv-sidebar">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <div class="cv-sidebar-section">
            <h3>Contato</h3>
            ${contactLines.map(c => `<p>${escapeHtml(c)}</p>`).join('')}
            ${personal.linkedinUrl ? `<p class="cv-link">${renderUrlLink(personal.linkedinUrl)}</p>` : ''}
          </div>
          ${showSkillsBlock ? `
            <div class="cv-sidebar-section">
              <h3>Habilidades</h3>
              ${skills.length ? skills.map(s => `<p>${escapeHtml(s.name || s)}</p>`).join('') : '<p class="cv-muted">Suas habilidades</p>'}
            </div>
          ` : ''}
          ${showLanguagesBlock ? `
            <div class="cv-sidebar-section">
              <h3>Idiomas</h3>
              ${state.languages?.some(l => l.language)
                ? state.languages.filter(l => l.language).map(l => `<p>${escapeHtml(l.language)}${l.level ? ` (${escapeHtml(l.level)})` : ''}</p>`).join('')
                : '<p class="cv-muted">Seus idiomas</p>'}
            </div>
          ` : ''}
        </aside>
        <main class="cv-main">${content}</main>
      </div>
    `;
  }

  function renderCenteredLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const contacts = buildContactParts(personal);
    return `
      <div class="cv cv-classic cv-centered template-${templateId}">
        <header class="cv-header-classic">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <p class="cv-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'e-mail · telefone · cidade'}</p>
        </header>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function renderBannerLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const contacts = buildContactParts(personal);

    return `
      <div class="cv cv-executive template-${templateId || 'marinho'}">
        <header class="cv-banner">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <p class="cv-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'e-mail · telefone · cidade'}</p>
        </header>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function renderLeftLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const contacts = buildContactParts(personal);

    return `
      <div class="cv cv-minimal template-${templateId || 'minimal'}">
        <header class="cv-header-left">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <p class="cv-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'contato@email.com · cidade'}</p>
        </header>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function initialsFromName(name) {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    const ini = parts.slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return ini || 'SN';
  }

  function renderCreativeLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const contacts = buildContactParts(personal);
    return `
      <div class="cv cv-creative template-${templateId || 'creative'}">
        <header class="cv-creative-header">
          <div class="cv-creative-badge">${escapeHtml(initialsFromName(personal.fullName))}</div>
          <div class="cv-creative-id">
            <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
            <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
            <p class="cv-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'e-mail · telefone · cidade'}</p>
          </div>
        </header>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function renderEditorialLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const phoneLoc = [personal.phone, personal.location].filter(Boolean).map(escapeHtml).join('&nbsp;· ');

    return `
      <div class="cv cv-editorial template-${templateId || 'editorial'}">
        <header class="cv-editorial-header">
          <div class="cv-editorial-id">
            <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
            <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          </div>
          <div class="cv-editorial-meta">
            <p>${escapeHtml(personal.email) || 'e-mail'}</p>
            <p>${phoneLoc || 'telefone · cidade'}</p>
            ${personal.linkedinUrl ? `<p>${renderUrlLink(personal.linkedinUrl)}</p>` : ''}
          </div>
        </header>
        <div class="cv-editorial-rule" aria-hidden="true"></div>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function renderTopbarLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: false, mode });
    const contacts = buildContactParts(personal);

    return `
      <div class="cv cv-topbar template-${templateId || 'executivo'}">
        <div class="cv-topbar-edge" aria-hidden="true"></div>
        <header class="cv-topbar-header">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <p class="cv-contacts cv-topbar-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'e-mail · telefone · cidade'}</p>
        </header>
        <div class="cv-body">${content}</div>
      </div>
    `;
  }

  function renderSplitHeaderLayout(state, enabledSections, templateId, mode) {
    const { personal, content } = buildContent(state, enabledSections, { sidebarLayout: true, mode });
    const showSkeleton = mode !== 'export';
    const skills = getSkillsFromState(state);
    const enabled = enabledSections || getActiveSections(state.enabledSections);
    const enabledSet = new Set(enabled.map(s => s.id));
    const contacts = buildContactParts(personal);
    const showSkillsBlock = enabledSet.has('skills') && (skills.length || showSkeleton);
    const showLanguagesBlock = enabledSet.has('languages') && (state.languages?.some(l => l.language) || showSkeleton);

    return `
      <div class="cv cv-splitheader template-${templateId || 'moderno'}">
        <header class="cv-splitheader-top">
          <h1 class="cv-name">${escapeHtml(personal.fullName) || 'Seu Nome'}</h1>
          <p class="cv-headline">${escapeHtml(personal.headline) || 'Título profissional'}</p>
          <p class="cv-contacts">${contacts.length ? contacts.join('&nbsp;· ') : 'e-mail · telefone · cidade'}</p>
        </header>
        <div class="cv-splitheader-grid">
          <main class="cv-splitheader-main">${content}</main>
          <aside class="cv-splitheader-rail">
            ${showSkillsBlock ? `
              <div class="cv-rail-section">
                <h3>Habilidades</h3>
                ${skills.length ? skills.map(s => `<p>${escapeHtml(s.name || s)}</p>`).join('') : '<p class="cv-muted">Suas habilidades</p>'}
              </div>
            ` : ''}
            ${showLanguagesBlock ? `
              <div class="cv-rail-section">
                <h3>Idiomas</h3>
                ${state.languages?.some(l => l.language)
                  ? state.languages.filter(l => l.language).map(l => `<p>${escapeHtml(l.language)}${l.level ? ` (${escapeHtml(l.level)})` : ''}</p>`).join('')
                  : '<p class="cv-muted">Seus idiomas</p>'}
              </div>
            ` : ''}
          </aside>
        </div>
      </div>
    `;
  }

  function render(state, templateId, enabledSections, mode) {
    const meta = EuGeroConfig.getTemplateMeta(templateId);
    switch (meta.layout) {
      case 'sidebar': return renderSidebarLayout(state, enabledSections, templateId, mode);
      case 'banner': return renderBannerLayout(state, enabledSections, templateId, mode);
      case 'left': return renderLeftLayout(state, enabledSections, templateId, mode);
      case 'creative': return renderCreativeLayout(state, enabledSections, templateId, mode);
      case 'editorial': return renderEditorialLayout(state, enabledSections, templateId, mode);
      case 'topbar': return renderTopbarLayout(state, enabledSections, templateId, mode);
      case 'splitheader': return renderSplitHeaderLayout(state, enabledSections, templateId, mode);
      default: return renderCenteredLayout(state, enabledSections, templateId, mode);
    }
  }

  const MM_TO_PX = 96 / 25.4;
  const PAGE_HEIGHT_PX = 297 * MM_TO_PX;

  function getPreviewPageLimit(state) {
    if (typeof EuGeroPdfExport !== 'undefined' && typeof EuGeroPdfExport.getPageLimit === 'function') {
      return EuGeroPdfExport.getPageLimit(state);
    }
    return state?.pageMode === 'detailed' ? 2 : 1;
  }

  // Mede a altura real renderizada (DOM) contra a altura fisica de uma
  // pagina A4, em vez de estimar por contagem de caracteres (P0.4). So se
  // aplica ao painel de previa principal (dentro de .preview-a4-wrap), onde
  // o elemento e renderizado na largura fisica real da pagina; miniaturas de
  // template usam outro mecanismo de exibicao e mantem a estimativa por
  // caracteres, mais barata para renderizar em lote.
  function measuresRealPage(container) {
    return !!(container.parentElement && container.parentElement.classList.contains('preview-a4-wrap'));
  }

  function isOverflowing(container, state, sections) {
    const pageLimit = getPreviewPageLimit(state);
    if (measuresRealPage(container) && typeof container.scrollHeight === 'number') {
      container.style.width = '210mm';
      return container.scrollHeight > PAGE_HEIGHT_PX * pageLimit + 1;
    }
    const pageFit = typeof EuGeroScoring !== 'undefined'
      ? EuGeroScoring.scorePageFit(state, sections)
      : { level: 'ok' };
    return pageFit.level === 'overflow' || (pageLimit === 1 && pageFit.level === 'warning');
  }

  function applyTemplateAccent(container, templateId) {
    const meta = EuGeroConfig.getTemplateMeta(templateId);
    const palette = EuGeroConfig.accentPalette(meta.thumbAccent);
    if (!container.style?.setProperty) return;
    const cssRgb = (rgb) => `rgb(${rgb.join(' ')})`;
    container.style.setProperty('--color-accent', meta.thumbAccent);
    container.style.setProperty('--color-accent-700', cssRgb(palette.accent700));
    container.style.setProperty('--color-accent-800', cssRgb(palette.accent800));
    container.style.setProperty('--color-accent-900', cssRgb(palette.accent900));
    container.style.setProperty('--color-accent-100', cssRgb(palette.accent100));
    container.style.setProperty('--color-accent-2-100', cssRgb(palette.accent100));
  }

  function updatePreview(container, state, templateId, enabledSections) {
    if (!container) return;
    const sections = enabledSections || getActiveSections(state.enabledSections);
    const pageLimit = getPreviewPageLimit(state);
    const pageLabel = pageLimit === 1 ? 'página' : 'páginas';
    const mainPreview = measuresRealPage(container);
    if (mainPreview) {
      container.parentElement.classList.toggle('preview-a4-wrap-two-pages', pageLimit === 2);
    }
    const inner = render(state, templateId, sections);
    container.innerHTML = `
      <div class="preview-a4-body">${inner}</div>
      <div class="cv-page-limit" aria-hidden="true"><span>Limite de ${pageLimit} ${pageLabel} A4</span></div>
    `;
    const margin = state.margin || 'padrao';
    const density = state.density || 'normal';
    container.className = `preview-content preview-paper template-${templateId} cv-margin-${margin} cv-density-${density} cv-page-limit-${pageLimit}`;
    applyTemplateAccent(container, templateId);

    const overflows = isOverflowing(container, state, sections);
    const body = container.querySelector('.preview-a4-body');
    if (body) body.classList.toggle('preview-overflow', overflows);
  }

  return {
    render,
    updatePreview,
    applyTemplateAccent,
    buildContent,
    escapeHtml
  };
})();
