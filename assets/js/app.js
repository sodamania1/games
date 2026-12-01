(() => {
  const CACHE_BUST = `?v=${Date.now()}`;

  // 안전한 HTML 이스케이프
  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  async function fetchJson(relativePath) {
    const res = await fetch(`${relativePath}${CACHE_BUST}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} - ${relativePath}`);
    }
    return res.json();
  }

  // ==========================================
  // 1. 메인 페이지 (index.html) 로직
  // ==========================================
  async function initIndexPage() {
    const gridEl = document.getElementById("game-grid");
    const tagFiltersEl = document.getElementById("tag-filters");
    const searchInputEl = document.getElementById("search-input");
    const countEl = document.getElementById("game-count");

    let allGames = [];
    let selectedTag = "ALL";
    let searchQuery = "";

    try {
      allGames = await fetchJson("./data/games.json");
    } catch (err) {
      gridEl.innerHTML = `<div class="empty-state">게임 목록(data/games.json)을 불러오지 못했습니다.<br><small>${escapeHtml(err.message)}</small></div>`;
      countEl.textContent = "0 Games";
      return;
    }

    // 태그 목록 추출 및 필터 버튼 렌더링
    const tagSet = new Set();
    allGames.forEach((g) => (g.tags || []).forEach((t) => tagSet.add(t)));

    const renderTags = () => {
      const tags = ["ALL", ...Array.from(tagSet)];
      tagFiltersEl.innerHTML = tags
        .map(
          (tag) => `
          <button type="button" class="tag-btn ${selectedTag === tag ? "active" : ""}" data-tag="${escapeHtml(tag)}">
            ${tag === "ALL" ? "전체" : escapeHtml(tag)}
          </button>`
        )
        .join("");

      tagFiltersEl.querySelectorAll(".tag-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedTag = btn.dataset.tag;
          renderTags();
          renderCards();
        });
      });
    };

    // 게임 카드 렌더링
    const renderCards = () => {
      const q = searchQuery.trim().toLowerCase();
      const filtered = allGames.filter((game) => {
        const matchTag = selectedTag === "ALL" || (game.tags || []).includes(selectedTag);
        const matchQuery =
          !q ||
          (game.title || "").toLowerCase().includes(q) ||
          (game.tagline || "").toLowerCase().includes(q) ||
          (game.tags || []).some((t) => t.toLowerCase().includes(q));
        return matchTag && matchQuery;
      });

      countEl.textContent = `${filtered.length} / ${allGames.length} Games`;

      if (filtered.length === 0) {
        gridEl.innerHTML = `<div class="empty-state">조건에 일치하는 게임이 없습니다.</div>`;
        return;
      }

      gridEl.innerHTML = filtered
        .map((game) => {
          const hasDetail = Boolean(game.hasDetail);
          const href = hasDetail
            ? `./detail.html?id=${encodeURIComponent(game.id)}`
            : escapeHtml(game.itchUrl || "#");
          const targetAttr = hasDetail ? "" : `target="_blank" rel="noopener noreferrer"`;
          const statusClass = `status-${(game.status || "playable").toLowerCase()}`;
          const statusLabel = escapeHtml(game.status || "playable");

          const thumbHtml = game.thumb
            ? `<img src="./${escapeHtml(game.thumb.replace(/^\.?\//, ""))}" alt="${escapeHtml(game.title)}" loading="lazy"
                 onerror="this.outerHTML='<div class=\'thumb-placeholder\'>${escapeHtml(game.title)}</div>'" />`
            : `<div class="thumb-placeholder">${escapeHtml(game.title)}</div>`;

          const tagsHtml = (game.tags || [])
            .map((t) => `<span class="mini-tag">${escapeHtml(t)}</span>`)
            .join("");

          return `
            <a class="game-card" href="${href}" ${targetAttr}>
              <div class="thumb-wrap">
                ${thumbHtml}
                <span class="status-badge ${statusClass}">${statusLabel}</span>
              </div>
              <div class="card-body">
                <div class="card-title-row">
                  <h2 class="card-title">${escapeHtml(game.title)}</h2>
                  ${hasDetail ? "" : `<span class="ext-icon" title="itch.io 바로 열기">&#8599;</span>`}
                </div>
                <p class="card-tagline">${escapeHtml(game.tagline || "")}</p>
                <div class="card-meta">
                  <div class="card-tags">${tagsHtml}</div>
                  <span class="card-date">${escapeHtml(game.updatedAt || "")}</span>
                </div>
              </div>
            </a>
          `;
        })
        .join("");
    };

    searchInputEl.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderCards();
    });

    renderTags();
    renderCards();
  }

  // ==========================================
  // 2. 상세 페이지 (detail.html) 로직
  // ==========================================
  async function initDetailPage() {
    const containerEl = document.getElementById("detail-container");
    const itchBtnEl = document.getElementById("external-itch-btn");
    const params = new URLSearchParams(window.location.search);
    const gameId = params.get("id");

    if (!gameId) {
      containerEl.innerHTML = `<div class="empty-state">잘못된 접근입니다. 게임 ID가 지정되지 않았습니다.</div>`;
      return;
    }

    let baseGame = null;
    try {
      const allGames = await fetchJson("./data/games.json");
      baseGame = allGames.find((g) => g.id === gameId);
    } catch (err) {
      containerEl.innerHTML = `<div class="empty-state">기본 데이터를 불러오지 못했습니다.</div>`;
      return;
    }

    if (!baseGame) {
      containerEl.innerHTML = `<div class="empty-state">존재하지 않는 게임 ID(${escapeHtml(gameId)})입니다.</div>`;
      return;
    }

    document.title = `${baseGame.title} - Indie Game Arcade`;
    if (baseGame.itchUrl) {
      itchBtnEl.href = baseGame.itchUrl;
    }

    // 상세 JSON 로드 (없으면 빈 객체로 폴백)
    let detail = {};
    try {
      detail = await fetchJson(`./data/details/${encodeURIComponent(gameId)}.json`);
    } catch (_) {
      detail = {
        overview: baseGame.tagline || "상세 설명이 아직 등록되지 않았습니다."
      };
    }

    const tagsHtml = (baseGame.tags || [])
      .map((t) => `<span class="mini-tag">${escapeHtml(t)}</span>`)
      .join("");

    // itch.io 임베드 플레이어 영역
    const embedHtml =
      detail.itchEmbed && detail.itchEmbed.enabled && detail.itchEmbed.embedUrl
        ? `
        <section class="embed-section">
          <div class="embed-frame-wrap" id="embed-wrap">
            <iframe
              src="${escapeHtml(detail.itchEmbed.embedUrl)}"
              allowfullscreen
              loading="lazy"
              title="${escapeHtml(baseGame.title)} Web Player">
            </iframe>
          </div>
          <small style="color: var(--text-muted);">화면이 잘리거나 전체화면이 필요하면 우상단 'itch.io에서 열기'를 이용하세요.</small>
        </section>`
        : "";

    // 주요 특징
    const featuresHtml =
      detail.features && detail.features.length
        ? `
        <div class="detail-box">
          <h2>주요 특징</h2>
          <ul class="feature-list">
            ${detail.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
          </ul>
        </div>`
        : "";

    // 조작법
    const controlsHtml =
      detail.controls && detail.controls.length
        ? `
        <div class="detail-box">
          <h2>조작법</h2>
          <table class="control-table">
            <tbody>
              ${detail.controls
                .map(
                  (c) => `
                <tr>
                  <td><span class="key-badge">${escapeHtml(c.key)}</span></td>
                  <td>${escapeHtml(c.action)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
        : "";

    // 패치노트
    const changelogHtml =
      detail.changelog && detail.changelog.length
        ? `
        <div class="detail-box">
          <h2>업데이트 내역</h2>
          ${detail.changelog
            .map(
              (log) => `
            <div class="changelog-item">
              <div class="changelog-head">
                <span>${escapeHtml(log.version)}</span>
                <span>${escapeHtml(log.date)}</span>
              </div>
              <p style="font-size: 0.88rem; color: #cbd5e1;">${escapeHtml(log.notes)}</p>
            </div>`
            )
            .join("")}
        </div>`
        : "";

    // 스크린샷
    const screenshotsHtml =
      detail.screenshots && detail.screenshots.length
        ? `
        <div class="detail-box">
          <h2>스크린샷</h2>
          <div class="screenshot-grid">
            ${detail.screenshots
              .map(
                (src) =>
                  `<img src="./${escapeHtml(src.replace(/^\.?\//, ""))}" alt="Screenshot" loading="lazy" />`
              )
              .join("")}
          </div>
        </div>`
        : "";

    containerEl.innerHTML = `
      <section class="detail-hero">
        <h1>${escapeHtml(baseGame.title)}</h1>
        <p class="detail-tagline">${escapeHtml(baseGame.tagline || "")}</p>
        <div class="card-tags">${tagsHtml}</div>
      </section>

      ${embedHtml}

      <div class="detail-grid">
        <div>
          <div class="detail-box">
            <h2>게임 소개</h2>
            <p class="overview-text">${escapeHtml(detail.overview || baseGame.tagline || "")}</p>
          </div>
          ${featuresHtml}
          ${screenshotsHtml}
        </div>
        <aside>
          ${controlsHtml}
          ${changelogHtml}
        </aside>
      </div>
    `;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    if (page === "index") initIndexPage();
    if (page === "detail") initDetailPage();
  });
})();
