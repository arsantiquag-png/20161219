/* ============================================================
   이대부속초등학교 · AI·에듀테크 활용 약속
   앱 동작 스크립트 (app.js)
   - 이름, 서명, 진행 상황은 메모리에만 두고 어디에도 저장/전송하지 않습니다.
   - 만화/미션이 비어 있으면 자동으로 건너뛰고 '설명'부터 시작합니다.
   ============================================================ */

(function () {
  "use strict";

  const CONTENT = window.APP_CONTENT;
  const VALUES = CONTENT.values;

  // 순수 메모리 상태 (새로고침하거나 닫으면 모두 초기화됨)
  const state = {
    currentScreen: "start",
    currentValueId: null,
    earnedIds: new Set(),
    checkedPromises: {}, // { valueId: [bool, bool, bool] }
    missionAnswered: {}, // { valueId: number | null }
    missionProgress: {}, // { valueId: { found, rewritten, matches, selectedTag, editingIdx, showHint, hintText, completed } }
    galleryMissionProgress: {}, // 미션 모아보기 전용(학생 진행·배지에 영향 없음)
    hasSignature: false,
    isDrawing: false,
    lastEarnedFlipId: null,
    comicReturnTo: "value", // "value" | "gallery"
    missionReturnTo: "value", // "value" | "gallery"
    certSampleMode: false, // 홈 화면 '인증서 예시보기' 전용(진행·배지 영향 없음)
  };

  VALUES.forEach((v) => {
    state.checkedPromises[v.id] = v.promises.map(() => false);
    state.missionAnswered[v.id] = null;
  });

  // ===== 유틸 =====
  const $ = (id) => document.getElementById(id);

  function getValue(id) {
    return VALUES.find((v) => v.id === id) || VALUES[0];
  }

  function hasComic(value) {
    return Boolean(value.comic && Array.isArray(value.comic.panels) && value.comic.panels.length > 0);
  }

  const SITUATION_MISSION_TYPES = ["select-check", "dismiss-notify", "rewrite-chat", "mask-photo", "drag-source"];

  function hasMission(value) {
    if (!value.mission) return false;
    if (value.mission.type === "drag-source") {
      return Array.isArray(value.mission.cards) && Array.isArray(value.mission.tags);
    }
    if (SITUATION_MISSION_TYPES.includes(value.mission.type)) {
      return Array.isArray(value.mission.items) && value.mission.items.length > 0;
    }
    return Boolean(
      value.mission.question &&
        Array.isArray(value.mission.options) &&
        value.mission.options.length > 0
    );
  }

  function createFreshMissionProgress() {
    return {
      found: new Set(),
      rewritten: {},
      matches: {},
      selectedTag: null,
      editingIdx: null,
      showHint: false,
      hintText: "",
      completed: false,
    };
  }

  function getMissionProgress(valueId) {
    const store = state.missionReturnTo === "gallery" ? state.galleryMissionProgress : state.missionProgress;
    if (!store[valueId]) {
      store[valueId] = createFreshMissionProgress();
    }
    return store[valueId];
  }

  function isMissionComplete(value) {
    if (!hasMission(value)) return true;
    if (SITUATION_MISSION_TYPES.includes(value.mission.type)) {
      const store = state.missionReturnTo === "gallery" ? state.galleryMissionProgress : state.missionProgress;
      return Boolean(store[value.id] && store[value.id].completed);
    }
    const idx = state.missionAnswered[value.id];
    if (idx === null || idx === undefined) return false;
    return Boolean(value.mission.options[idx] && value.mission.options[idx].correct);
  }

  // 가치 안에서의 실제 진행 순서 (비어 있는 만화·미션은 자동 건너뜀)
  function getActiveSteps(value) {
    const steps = [];
    if (hasComic(value)) steps.push("comic");
    steps.push("explain");
    if (hasMission(value)) steps.push("mission");
    steps.push("pledge");
    steps.push("badge");
    return steps;
  }

  function getFirstStepForValue(value) {
    // 만화가 있으면 만화부터, 비어 있으면 설명부터
    return hasComic(value) ? "comic" : "explain";
  }

  function getKoreanToday() {
    const now = new Date();
    return `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2600);
  }

  // 안전한 DOM 생성 헬퍼 (raw HTML 삽입 방지)
  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function createAiCaption(customText) {
    return createEl("p", "ai-caption", customText || "생성형 AI로 제작");
  }

  // 교표 요소 생성 (그림이 있으면 표시 + AI 제작 문구, 없으면 회색 자리)
  function buildEmblemNode(extraClass) {
    const wrap = createEl("span", `emblem-wrap ${extraClass || ""}`.trim());
    const slot = createEl("span", "emblem-slot");
    const emblem = CONTENT.emblem || {};
    if (emblem.src) {
      slot.classList.add("has-image");
      const img = document.createElement("img");
      img.src = emblem.src;
      img.alt = emblem.alt || CONTENT.schoolName + " 교표";
      slot.appendChild(img);
      wrap.appendChild(slot);
      if (emblem.isAiGenerated) wrap.appendChild(createAiCaption());
    } else {
      slot.textContent = emblem.label || "교표";
      wrap.appendChild(slot);
    }
    return wrap;
  }

  // 약속 체크 비율(0, 1/3, 2/3, 1) 계산
  function getBadgeFillRatio(value) {
    if (state.earnedIds.has(value.id)) return 1;
    const checks = state.checkedPromises[value.id] || [];
    if (!checks.length) return 0;
    return checks.filter(Boolean).length / checks.length;
  }

  // 흑백 바탕 + 아래에서 위로 차오르는 Liquid fill 컬러 레이어 생성
  function createLiquidBadge(value, ratio, prevRatio) {
    const pct = Math.max(0, Math.min(100, ratio * 100));
    const startPct = prevRatio !== undefined ? Math.max(0, Math.min(100, prevRatio * 100)) : pct;

    const wrap = createEl("span", "liquid-badge");
    wrap.dataset.liquidId = value.id;
    wrap.style.setProperty("--fill-pct", `${startPct}%`);
    wrap.style.setProperty("--wave-color", value.color || "#2AF598");

    const gray = document.createElement("img");
    gray.className = "lq-gray";
    gray.src = value.badge.src;
    gray.alt = value.badge.alt || value.name + " 배지";

    const colorLayer = createEl("span", "lq-color-layer");
    const colorImg = document.createElement("img");
    colorImg.src = value.badge.src;
    colorImg.alt = "";
    colorImg.setAttribute("aria-hidden", "true");
    colorLayer.appendChild(colorImg);

    const wave = createEl("span", "lq-wave");
    wrap.appendChild(gray);
    wrap.appendChild(colorLayer);
    wrap.appendChild(wave);
    wrap.classList.toggle("is-partial", pct > 0 && pct < 100);
    wrap.classList.toggle("is-full", pct >= 100);

    if (startPct !== pct) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          wrap.style.setProperty("--fill-pct", `${pct}%`);
        });
      });
    }
    return wrap;
  }

  function applyLiquidFillToNode(container, value, ratio) {
    const lq = container.querySelector(".liquid-badge");
    if (!lq) return;
    const pct = Math.max(0, Math.min(100, ratio * 100));
    lq.style.setProperty("--fill-pct", `${pct}%`);
    lq.classList.toggle("is-partial", pct > 0 && pct < 100);
    lq.classList.toggle("is-full", pct >= 100);
  }

  // 배지 요소 생성 (그림이 없으면 회색 자리에 이름만, 못 얻은 배지는 흑백 + Liquid fill)
  function buildBadgeBox(value, earned, className) {
    const wrap = createEl("span", "badge-slot-box");
    const box = createEl("span", className || "badge-placeholder");
    box.style.setProperty("--badge-color", value.color);
    if (earned) box.classList.add("is-earned");

    if (value.badge && value.badge.src) {
      box.classList.add("has-image", "has-liquid");
      const ratio = earned ? 1 : getBadgeFillRatio(value);
      box.appendChild(createLiquidBadge(value, ratio));
      wrap.appendChild(box);
      if (value.badge.isAiGenerated) wrap.appendChild(createAiCaption("배지 그림: 생성형 AI로 제작"));
    } else {
      box.textContent = value.badge?.label || value.name;
      wrap.appendChild(box);
    }
    return wrap;
  }

  // ===== 화면 전환 · 만화 타이머/목소리 정지 =====
  let comicTimerId = null;
  let comicAudio = null;
  let speechDelayTimer = null;
  let activeUtterance = null;
  let cachedLocalKoVoices = [];
  let cachedRemoteKoVoices = [];

  function scoreKoreanVoice(v) {
    const name = String(v.name || "").toLowerCase();
    let score = 0;
    if (/natural|neural|enhanced|premium/.test(name)) score += 30;
    if (/yuna|sunhi|heami|seoyeon|jimin|minji|sora|injoon|hyunsu|bongjin|gookmin|jihoon/.test(name)) score += 15;
    if (/ko[-_]kr/i.test(v.lang)) score += 5;
    return score;
  }

  function refreshKoreanVoices() {
    try {
      if (!window.speechSynthesis || !window.speechSynthesis.getVoices) return;
      const voices = window.speechSynthesis.getVoices() || [];
      const koVoices = voices.filter((v) => /^ko/i.test(v.lang));
      cachedLocalKoVoices = koVoices
        .filter((v) => v.localService)
        .sort((a, b) => scoreKoreanVoice(b) - scoreKoreanVoice(a));
      cachedRemoteKoVoices = koVoices
        .filter((v) => !v.localService)
        .sort((a, b) => scoreKoreanVoice(b) - scoreKoreanVoice(a));
    } catch (_err) {
      // 무시
    }
  }

  try {
    if (window.speechSynthesis) {
      refreshKoreanVoices();
      if (window.speechSynthesis.addEventListener) {
        window.speechSynthesis.addEventListener("voiceschanged", refreshKoreanVoices);
      } else {
        window.speechSynthesis.onvoiceschanged = refreshKoreanVoices;
      }
    }
  } catch (_err) {
    // 무시
  }

  function isMaleKoreanVoice(v) {
    const name = String(v && v.name || "").toLowerCase();
    return /injoon|hyunsu|bongjin|gookmin|jihoon|jinho|male|남성|남자|\bman\b|\bboy\b/.test(name);
  }

  function isFemaleKoreanVoice(v) {
    const name = String(v && v.name || "").toLowerCase();
    return /yuna|sunhi|heami|seoyeon|jimin|minji|sora|sua|yujin|female|여성|여자|\bwoman\b|\bgirl\b/.test(name);
  }

  function pickVoiceForRole(isFriend) {
    if (!cachedLocalKoVoices.length && !cachedRemoteKoVoices.length) {
      refreshKoreanVoices();
    }
    // 버퍼링 방지를 위해 기기에 설치된 로컬 한국어 음성을 최우선으로 사용
    if (cachedLocalKoVoices.length >= 1) {
      if (!isFriend) {
        const maleLocal = cachedLocalKoVoices.find(isMaleKoreanVoice);
        if (maleLocal) return { voice: maleLocal, isMale: true, distinct: true };
        return { voice: cachedLocalKoVoices[0], isMale: false, distinct: false };
      }
      const femaleLocal = cachedLocalKoVoices.find(isFemaleKoreanVoice);
      if (femaleLocal) return { voice: femaleLocal, isMale: false, distinct: true };
      const altLocal = cachedLocalKoVoices[1] || cachedLocalKoVoices[0];
      return { voice: altLocal, isMale: isMaleKoreanVoice(altLocal), distinct: cachedLocalKoVoices.length >= 2 };
    }
    // 로컬 음성이 전혀 없는 브라우저에서만 원격 음성 1개를 공통으로 사용(전환 버퍼링 방지)
    if (cachedRemoteKoVoices.length >= 1) {
      const v = cachedRemoteKoVoices[0];
      return { voice: v, isMale: isMaleKoreanVoice(v), distinct: false };
    }
    return { voice: null, isMale: false, distinct: false };
  }

  function stopComicVoice() {
    if (speechDelayTimer) {
      clearTimeout(speechDelayTimer);
      speechDelayTimer = null;
    }
    activeUtterance = null;
    if (comicAudio) {
      try {
        comicAudio.pause();
        comicAudio.currentTime = 0;
      } catch (_err) {
        // 무시
      }
      comicAudio = null;
    }
    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch (_err) {
      // 무시
    }
  }

  function speakComicLine(panelData) {
    stopComicVoice();
    if (!panelData || !panelData.dialogue) return;

    // 별도 녹음/음성 파일이 있으면 우선 재생 (상대 경로)
    if (panelData.audio) {
      try {
        const audio = new Audio(panelData.audio);
        comicAudio = audio;
        audio.play().catch(() => {
          if (comicAudio === audio) {
            comicAudio = null;
            speakWithBrowserVoice(panelData);
          }
        });
        return;
      } catch (_err) {
        // 폴백으로 진행
      }
    }

    speakWithBrowserVoice(panelData);
  }

  function speakWithBrowserVoice(panelData) {
    try {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
      const synth = window.speechSynthesis;
      const isFriend = panelData.speakerRole === "friend";
      const { voice, isMale } = pickVoiceForRole(isFriend);

      // cancel 직후 바로 speak 호출 시 크롬에서 버퍼링·끊김이 생기는 문제 방지
      speechDelayTimer = setTimeout(() => {
        speechDelayTimer = null;
        if (state.currentScreen !== "comic") return;
        try {
          if (synth.paused) synth.resume();
          const utter = new SpeechSynthesisUtterance(panelData.dialogue);
          utter.lang = "ko-KR";
          if (voice) utter.voice = voice;

          if (isFriend) {
            // 지우: 밝고 경쾌한 여자 어린이 톤
            utter.pitch = isMale ? 1.16 : 1.13;
            utter.rate = 1.02;
          } else {
            // 민준: 남자 음성이 있으면 높여 초등 남학생 톤으로, 기본 여성 음성이면 과하지 않게 낮춰 남자 어린이 톤으로
            utter.pitch = isMale ? 1.15 : 0.88;
            utter.rate = isMale ? 1.03 : 1.02;
          }

          utter.onend = () => {
            if (activeUtterance === utter) activeUtterance = null;
          };
          utter.onerror = () => {
            if (activeUtterance === utter) activeUtterance = null;
          };

          activeUtterance = utter;
          synth.speak(utter);
        } catch (_err) {
          // 무시
        }
      }, 75);
    } catch (_err) {
      // 음성 미지원 환경에서는 조용히 건너뜀
    }
  }

  function clearComicTimer() {
    if (comicTimerId) {
      clearTimeout(comicTimerId);
      comicTimerId = null;
    }
    stopComicVoice();
  }

  function showScreen(screenId) {
    if (screenId !== "comic") {
      clearComicTimer();
    }
    state.currentScreen = screenId;
    document.querySelectorAll(".screen").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.screen === screenId);
    });
    const sheet = $("notebookSheet");
    if (sheet) {
      const fullBg = screenId === "start" || screenId === "hub";
      sheet.classList.toggle("is-soft-bg", !fullBg);
    }
    renderScoreboard();
  }

  // ===== 상단 중계 스코어보드 바 =====
  function renderScoreboard() {
    const crestSlot = $("leagueCrestSlot");
    if (crestSlot) {
      crestSlot.innerHTML = "";
      crestSlot.appendChild(buildEmblemNode());
    }

    const patchesEl = $("scoreboardPatches");
    patchesEl.innerHTML = "";

    VALUES.forEach((v) => {
      const earned = state.earnedIds.has(v.id);
      const ratio = getBadgeFillRatio(v);
      const slot = createEl("button", "sb-patch-slot");
      slot.type = "button";
      slot.dataset.valueId = v.id;
      slot.title = `${v.name} (${earned ? "패치 획득!" : `${Math.round(ratio * 100)}% 채워짐`})`;
      slot.classList.add(earned ? "is-earned" : "is-locked");
      if (ratio > 0 && !earned) slot.classList.add("is-filling");
      slot.style.setProperty("--badge-color", v.color);
      if (state.lastEarnedFlipId === v.id) {
        slot.classList.add("just-flipped");
      }

      const mini = createEl("span", "sb-patch-badge");
      if (v.badge && v.badge.src) {
        mini.classList.add("has-image", "has-liquid");
        mini.appendChild(createLiquidBadge(v, ratio));
      } else {
        mini.textContent = v.shortName;
      }

      const label = createEl("span", "sb-patch-label", v.shortName);
      slot.appendChild(mini);
      slot.appendChild(label);
      slot.addEventListener("click", () => openValue(v.id));
      patchesEl.appendChild(slot);
    });

    if (state.lastEarnedFlipId) {
      const targetId = state.lastEarnedFlipId;
      setTimeout(() => {
        if (state.lastEarnedFlipId === targetId) state.lastEarnedFlipId = null;
      }, 850);
    }

    $("scoreboardCount").textContent = `${state.earnedIds.size} / ${VALUES.length}`;
  }

  // ===== 시작 화면 =====
  function renderStartScreen() {
    const sourceLine = $("sourceLine");
    if (sourceLine) sourceLine.textContent = CONTENT.sourceNotice;

    const startEmblem = $("startEmblemSlot");
    if (startEmblem) {
      startEmblem.innerHTML = "";
      startEmblem.appendChild(buildEmblemNode());
    }

    const schoolNameEl = $("startSchoolName");
    if (schoolNameEl) schoolNameEl.textContent = CONTENT.schoolName;

    const titleEl = $("startTitle");
    if (titleEl) {
      titleEl.innerHTML = "";
      const parts = String(CONTENT.appTitle || "").split(" ");
      if (parts.length >= 2) {
        titleEl.appendChild(document.createTextNode(parts[0]));
        titleEl.appendChild(document.createElement("br"));
        titleEl.appendChild(createEl("span", "hero-accent", parts.slice(1).join(" ")));
      } else {
        titleEl.textContent = CONTENT.appTitle;
      }
    }

    const sbStrong = document.querySelector(".sb-brand-text strong");
    const sbSmall = document.querySelector(".sb-brand-text small");
    if (sbStrong) sbStrong.textContent = CONTENT.schoolName;
    if (sbSmall) sbSmall.textContent = CONTENT.appTitle;

    const privacyEl = $("startPrivacyNote");
    if (privacyEl) privacyEl.textContent = CONTENT.privacyNotice;

    // 축구장 5대 가치 포메이션 배치
    const positions = [
      { left: "50%", top: "22%" }, // 주도성 (공격수)
      { left: "22%", top: "48%" }, // 합목적성 (왼쪽 미드)
      { left: "78%", top: "48%" }, // 포용성 (오른쪽 미드)
      { left: "34%", top: "78%" }, // 안전성 (왼쪽 수비)
      { left: "66%", top: "78%" }, // 투명성 (오른쪽 수비)
    ];

    const pitch = $("startPitchBoard");
    pitch.innerHTML = "";
    VALUES.forEach((v, idx) => {
      const earned = state.earnedIds.has(v.id);
      const pin = createEl("div", "pitch-pin");
      if (earned) pin.classList.add("is-earned");
      pin.style.left = positions[idx].left;
      pin.style.top = positions[idx].top;
      pin.style.setProperty("--pin-color", v.color);

      const badge = createEl("span", "pitch-pin-badge");
      if (v.badge && v.badge.src) {
        badge.classList.add("has-image", "has-liquid");
        badge.appendChild(createLiquidBadge(v, getBadgeFillRatio(v)));
      } else {
        badge.textContent = v.badge?.label || v.name;
      }
      const label = createEl("span", "pitch-pin-label", `${idx + 1}. ${v.name}`);
      pin.appendChild(badge);
      pin.appendChild(label);
      pitch.appendChild(pin);
    });
  }

  // ===== 화면 2: 라커룸(영역 선택) =====
  function renderHub() {
    const grid = $("hubGrid");
    grid.innerHTML = "";

    VALUES.forEach((v) => {
      const earned = state.earnedIds.has(v.id);
      const card = createEl("button", "value-card");
      card.type = "button";
      card.dataset.pos = String(v.order);
      card.style.setProperty("--card-color", v.color);
      if (earned) card.classList.add("is-earned");

      const top = createEl("div", "vc-top");
      top.appendChild(createEl("span", "vc-num", `0${v.order}`));
      top.appendChild(createEl("span", "vc-status", earned ? "패치 획득 ✓" : "미획득 (흑백)"));

      const mid = createEl("div", "vc-mid");
      mid.appendChild(buildBadgeBox(v, earned, "badge-placeholder"));
      const textWrap = createEl("div");
      textWrap.appendChild(createEl("h3", "vc-name", v.name));
      textWrap.appendChild(
        createEl(
          "p",
          "vc-desc-hint",
          hasComic(v) ? "만화부터 시작해요" : "설명부터 바로 시작해요"
        )
      );
      mid.appendChild(textWrap);

      const bottom = createEl("div", "vc-bottom");
      const checkedCount = (state.checkedPromises[v.id] || []).filter(Boolean).length;
      bottom.appendChild(createEl("span", "", `약속 ${checkedCount} / ${v.promises.length}`));
      bottom.appendChild(createEl("span", "", earned ? "다시 보기 →" : "도전하기 →"));

      card.appendChild(top);
      card.appendChild(mid);
      card.appendChild(bottom);
      card.addEventListener("click", () => openValue(v.id));
      grid.appendChild(card);
    });

    // 6번째 카드: 다짐서(선수 계약서)
    const ready = state.earnedIds.size === VALUES.length;
    const certCard = createEl("button", "cert-hub-card");
    certCard.type = "button";
    if (ready) certCard.classList.add("is-ready");

    const top = createEl("div", "vc-top");
    top.appendChild(
      createEl(
        "span",
        "cert-hub-progress",
        ready ? "★ 작성 가능!" : `패치 ${state.earnedIds.size} / ${VALUES.length}`
      )
    );

    const mid = createEl("div");
    mid.appendChild(createEl("h3", "cert-hub-title", "다짐서 (선수 계약서)"));
    mid.appendChild(
      createEl(
        "p",
        "cert-hub-desc",
        ready
          ? "배지 5개를 모두 모았어요! 이름과 서명을 넣고 PNG로 내려받아요."
          : "배지 5개를 모두 모으면 열려요. 약속 15개가 모두 담깁니다."
      )
    );

    const bottom = createEl("div", "vc-bottom");
    bottom.style.color = ready ? "#2AF598" : "#5e6570";
    bottom.appendChild(createEl("span", "", ready ? "계약서 쓰기 →" : "5개 모으면 잠금 해제"));

    certCard.appendChild(top);
    certCard.appendChild(mid);
    certCard.appendChild(bottom);
    certCard.addEventListener("click", () => {
      if (!ready) {
        showToast("배지 5개를 모두 모으면 다짐서를 쓸 수 있어요!");
        return;
      }
      openCertificate();
    });
    grid.appendChild(certCard);
  }

  // ===== 가치 내부 상단 단계 바 =====
  function renderValueTopbar(targetId, value, activeStep) {
    const bar = $(targetId);
    bar.innerHTML = "";

    const titleGroup = createEl("div", "vt-title-group");
    const num = createEl("span", "vt-num", `0${value.order}`);
    num.style.setProperty("--value-color", value.color);
    titleGroup.appendChild(num);
    titleGroup.appendChild(createEl("h2", "vt-name", value.name));

    const stepper = createEl("div", "stepper");
    const allSteps = [
      { key: "comic", label: "만화", enabled: hasComic(value) },
      { key: "explain", label: "설명", enabled: true },
      { key: "mission", label: "미션", enabled: hasMission(value) },
      { key: "pledge", label: "약속", enabled: true },
      { key: "badge", label: "배지", enabled: true },
    ];

    const orderKeys = allSteps.map((s) => s.key);
    const activeIdx = orderKeys.indexOf(activeStep);

    allSteps.forEach((step, idx) => {
      const pill = createEl("span", "step-pill", step.label);
      if (!step.enabled) {
        pill.classList.add("is-empty");
        pill.title = "아직 비어 있어서 자동으로 건너뜁니다";
      } else if (step.key === activeStep) {
        pill.classList.add("is-active");
      } else if (idx < activeIdx) {
        pill.classList.add("is-done");
      }
      stepper.appendChild(pill);
      if (idx < allSteps.length - 1) {
        stepper.appendChild(createEl("span", "step-arrow", "›"));
      }
    });

    bar.appendChild(titleGroup);
    bar.appendChild(stepper);
  }

  // ===== 가치 진입 / 이전·다음 이동 =====
  function openValue(valueId) {
    state.comicReturnTo = "value";
    state.missionReturnTo = "value";
    state.currentValueId = valueId;
    const value = getValue(valueId);
    const first = getFirstStepForValue(value);
    goToValueStep(first);
  }

  function getMissionKindLabel(type) {
    const map = {
      "select-check": "골라 누르기",
      "dismiss-notify": "✕ 닫기",
      "rewrite-chat": "고쳐 쓰기",
      "mask-photo": "찾아 누르기",
      "drag-source": "끌어다 놓기",
    };
    return map[type] || "체험 미션";
  }

  function openMissionFromGallery(valueId) {
    state.missionReturnTo = "gallery";
    state.galleryMissionProgress[valueId] = createFreshMissionProgress();
    state.currentValueId = valueId;
    const value = getValue(valueId);
    if (!hasMission(value)) {
      showToast("아직 미션이 준비되지 않았어요.");
      return;
    }
    renderMission(value);
    showScreen("mission");
  }

  function renderMissionsGallery() {
    const grid = $("missionsGalleryGrid");
    if (!grid) return;
    grid.innerHTML = "";

    VALUES.forEach((v) => {
      const card = createEl("button", "mission-gallery-card");
      card.type = "button";
      card.style.setProperty("--card-color", v.color);
      const m = v.mission || {};

      const preview = createEl("div", "mg-preview");
      const previewEmojis = m.items
        ? m.items.slice(0, 3).map((x) => x.emoji)
        : m.cards
          ? m.cards.slice(0, 3).map((x) => x.emoji)
          : ["✨"];
      const emojiRow = createEl("div", "mg-emoji-row");
      emojiRow.setAttribute("aria-hidden", "true");
      previewEmojis.forEach((em) => {
        emojiRow.appendChild(createEl("span", "mg-preview-emoji", em));
      });
      preview.appendChild(emojiRow);
      card.appendChild(preview);

      const meta = createEl("div", "mg-meta-line");
      meta.appendChild(createEl("span", "mg-meta-order", `0${v.order} ${v.name}`));
      meta.appendChild(createEl("span", "mg-meta-sep", "·"));
      meta.appendChild(createEl("span", "mg-meta-kind", getMissionKindLabel(m.type)));
      card.appendChild(meta);

      card.appendChild(createEl("h3", "mg-title", m.title || `${v.name} 상황 미션`));
      card.appendChild(createEl("p", "mg-sit", m.situation || ""));

      const foot = createEl("div", "mg-foot");
      foot.appendChild(createEl("span", "cg-play", "바로 해 보기 →"));
      card.appendChild(foot);

      card.addEventListener("click", () => openMissionFromGallery(v.id));
      grid.appendChild(card);
    });
  }

  function openMissionsGallery() {
    renderMissionsGallery();
    showScreen("missions");
  }

  function openComicFromGallery(valueId) {
    state.comicReturnTo = "gallery";
    state.currentValueId = valueId;
    const value = getValue(valueId);
    if (!hasComic(value)) {
      showToast("아직 만화가 준비되지 않았어요.");
      return;
    }
    renderComic(value);
    showScreen("comic");
  }

  function renderComicsGallery() {
    const grid = $("comicsGalleryGrid");
    if (!grid) return;
    grid.innerHTML = "";

    VALUES.forEach((v) => {
      const card = createEl("button", "comic-gallery-card");
      card.type = "button";
      card.style.setProperty("--card-color", v.color);
      const firstPanel = v.comic && Array.isArray(v.comic.panels) ? v.comic.panels[0] : null;

      const thumb = createEl("div", "cg-thumb");
      if (firstPanel && firstPanel.src) {
        const img = document.createElement("img");
        img.src = firstPanel.src;
        img.alt = `${v.name} 4컷 만화 미리보기`;
        thumb.appendChild(img);
      }
      card.appendChild(thumb);

      const meta = createEl("div", "cg-meta");
      const titleRow = createEl("div", "cg-title-row");
      titleRow.appendChild(createEl("span", "cg-order", `0${v.order}`));
      titleRow.appendChild(createEl("strong", "cg-name", v.name));
      meta.appendChild(titleRow);
      meta.appendChild(createEl("span", "cg-play", "바로 보기 →"));
      card.appendChild(meta);

      card.addEventListener("click", () => openComicFromGallery(v.id));
      grid.appendChild(card);
    });
  }

  function openComicsGallery() {
    renderComicsGallery();
    showScreen("comics");
  }

  function goToValueStep(step) {
    const value = getValue(state.currentValueId);
    if (step === "comic" && hasComic(value)) {
      renderComic(value);
      showScreen("comic");
    } else if (step === "mission" && hasMission(value)) {
      renderMission(value);
      showScreen("mission");
    } else if (step === "pledge") {
      renderPledge(value);
      showScreen("pledge");
    } else if (step === "badge") {
      renderBadge(value);
      showScreen("badge");
    } else {
      renderExplain(value);
      showScreen("explain");
    }
  }

  function moveStep(direction) {
    const value = getValue(state.currentValueId);
    const activeSteps = getActiveSteps(value);
    const currentIdx = activeSteps.indexOf(state.currentScreen);
    const nextIdx = currentIdx + direction;
    if (nextIdx < 0) {
      renderHub();
      showScreen("hub");
      return;
    }
    if (nextIdx >= activeSteps.length) {
      renderHub();
      showScreen("hub");
      return;
    }
    goToValueStep(activeSteps[nextIdx]);
  }

  // ===== 화면 3-①: 만화 (한 컷씩 5초 자동 재생 · 건너뛰기 불가 · 인물별 목소리) =====
  const COMIC_PANEL_MS = 5000;

  function renderComic(value) {
    clearComicTimer();
    renderValueTopbar("comicTopbar", value, "comic");
    const backBtn = $("btnComicBack");
    if (backBtn) {
      backBtn.textContent = state.comicReturnTo === "gallery" ? "← 만화 모아보기" : "← 라커룸";
    }

    const stage = $("comicGrid");
    stage.innerHTML = "";

    const panels = (value.comic?.panels || []).filter((p) => p && p.src);
    if (!panels.length) {
      if (state.comicReturnTo === "gallery") openComicsGallery();
      else goToValueStep("explain");
      return;
    }

    // 다음 컷 미리 불러오기 (넘어갈 때 깜빡임 방지)
    panels.forEach((p) => {
      const preload = new Image();
      preload.src = p.src;
    });

    const player = createEl("div", "comic-player");
    player.style.setProperty("--value-color", value.color);

    // 진행 바 (컷 번호 · 컷 설명 · 컷 고르기 버튼 없음)
    const progressTrack = createEl("div", "comic-progress-track");
    progressTrack.setAttribute("role", "progressbar");
    progressTrack.setAttribute("aria-label", "만화 재생 진행 바");
    progressTrack.setAttribute("aria-valuemin", "0");
    progressTrack.setAttribute("aria-valuemax", "100");
    progressTrack.setAttribute("aria-valuenow", "0");
    const progressFill = createEl("div", "comic-progress-fill");
    progressTrack.appendChild(progressFill);

    // 한 컷씩 크게 표시되는 액자 + 얼굴을 가리지 않는 하단 자막 말풍선
    const frame = createEl("div", "comic-viewer-frame");
    const img = document.createElement("img");
    img.className = "comic-viewer-img";
    frame.appendChild(img);

    const subBar = createEl("div", "comic-subtitle-bar");
    const subPill = createEl("div", "comic-subtitle-pill");
    const subSpeaker = createEl("span", "comic-sub-speaker");
    const subText = createEl("span", "comic-sub-text");
    subPill.appendChild(subSpeaker);
    subPill.appendChild(subText);
    subBar.appendChild(subPill);
    frame.appendChild(subBar);

    const aiCaption = createAiCaption("그림: 생성형 AI로 제작");
    aiCaption.classList.add("comic-ai-caption");

    player.appendChild(progressTrack);
    player.appendChild(frame);
    player.appendChild(aiCaption);
    stage.appendChild(player);

    function showPanel(idx) {
      const panelData = panels[idx];
      img.classList.remove("is-cut-in");
      void img.offsetWidth;
      img.src = panelData.src;
      img.alt = panelData.caption || `${value.name} 만화 장면`;
      img.classList.add("is-cut-in");

      if (panelData.dialogue) {
        subBar.style.display = "";
        subPill.classList.toggle("is-friend", panelData.speakerRole === "friend");
        if (panelData.speaker) {
          subSpeaker.style.display = "";
          subSpeaker.textContent = panelData.speaker;
          subSpeaker.classList.toggle("is-friend", panelData.speakerRole === "friend");
        } else {
          subSpeaker.style.display = "none";
        }
        subText.textContent = panelData.dialogue;
      } else {
        subBar.style.display = "none";
      }

      const pct = Math.round(((idx + 1) / panels.length) * 100);
      progressTrack.setAttribute("aria-valuenow", String(pct));
      speakComicLine(panelData);
    }

    function scheduleNext(nextIdx) {
      comicTimerId = setTimeout(() => {
        if (state.currentScreen !== "comic" || state.currentValueId !== value.id) {
          clearComicTimer();
          return;
        }
        if (nextIdx < panels.length) {
          showPanel(nextIdx);
          scheduleNext(nextIdx + 1);
        } else {
          clearComicTimer();
          if (state.comicReturnTo === "gallery") {
            openComicsGallery();
          } else {
            goToValueStep("explain");
          }
        }
      }, COMIC_PANEL_MS);
    }

    // 첫 컷 표시 + 전체(컷 수 × 5초) 진행 바 부드럽게 재생
    showPanel(0);
    progressFill.style.transition = "none";
    progressFill.style.width = "0%";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        progressFill.style.transition = `width ${panels.length * COMIC_PANEL_MS}ms linear`;
        progressFill.style.width = "100%";
      });
    });

    scheduleNext(1);
  }

  // ===== 화면 3-②: 설명 =====
  function renderExplain(value) {
    renderValueTopbar("explainTopbar", value, "explain");
    const box = $("explainContent");
    box.innerHTML = "";

    const card = createEl("div", "explain-card");
    card.style.setProperty("--value-color", value.color);

    const badgeCol = createEl("div", "explain-badge-col");
    badgeCol.appendChild(buildBadgeBox(value, state.earnedIds.has(value.id), "badge-placeholder"));
    badgeCol.appendChild(
      createEl(
        "span",
        "explain-badge-caption",
        state.earnedIds.has(value.id) ? `${value.name} 배지 획득!` : `${value.name} 배지`
      )
    );

    const textCol = createEl("div", "explain-text-col");
    textCol.appendChild(createEl("span", "explain-label", `${CONTENT.schoolName} · ${value.name}`));
    textCol.appendChild(createEl("p", "explain-main-text", value.description || "(설명 자리)"));
    textCol.appendChild(
      createEl(
        "p",
        "explain-note",
        hasComic(value)
          ? "내용을 다 읽었으면 다음 단계로 이동해요."
          : "※ 만화와 미션이 비어 있어 설명부터 시작합니다."
      )
    );

    card.appendChild(badgeCol);
    card.appendChild(textCol);
    box.appendChild(card);

    // 이전/다음 버튼 문구 갱신
    $("btnExplainBack").textContent = hasComic(value) ? "← 만화 보기" : "← 라커룸";
    $("btnExplainNext").textContent = hasMission(value) ? "다음: 미션 →" : "다음: 약속 체크 →";
  }

  // ===== 화면 3-③: 미션 (5가지 상황 미션 통합 렌더러) =====
  function triggerShake(el) {
    if (!el) return;
    el.classList.remove("is-wrong-shake");
    void el.offsetWidth;
    el.classList.add("is-wrong-shake");
    setTimeout(() => {
      el.classList.remove("is-wrong-shake");
    }, 600);
  }

  function isKindRewrite(text) {
    const clean = String(text || "").trim();
    if (clean.length < 4) return { ok: false, reason: "조금 더 길게 다정한 말을 써 보세요! (예시 문장을 눌러도 돼요)" };
    const harsh = ["못 눌러", "비켜", "내가 다", "너 때문", "늦게 따라와", "바보", "짜증", "싫어", "답답"];
    if (harsh.some((word) => clean.includes(word))) {
      return { ok: false, reason: "친구가 속상할 수 있는 말이 아직 남아 있어요. 따뜻한 말로 바꿔 보세요!" };
    }
    return { ok: true };
  }

  function renderMission(value) {
    renderValueTopbar("missionTopbar", value, "mission");
    const wrap = $("missionContent");
    wrap.innerHTML = "";

    const m = value.mission;
    const footerHint = $("missionHint");
    const footerNext = $("btnMissionNext");
    const backBtn = $("btnMissionBack");
    const isGallery = state.missionReturnTo === "gallery";

    if (backBtn) {
      backBtn.textContent = isGallery ? "← 미션 모아보기" : "← 설명 보기";
    }

    if (SITUATION_MISSION_TYPES.includes(m.type)) {
      const prog = getMissionProgress(value.id);
      const totalTargets =
        m.type === "drag-source"
          ? m.cards.length
          : m.items.filter((item) => item.correct).length;
      const doneCount =
        m.type === "drag-source"
          ? Object.keys(prog.matches).length
          : m.type === "rewrite-chat"
            ? Object.keys(prog.rewritten).length
            : prog.found.size;

      if (footerHint) {
        footerHint.textContent = prog.completed
          ? isGallery
            ? "미션을 마쳤어요! 모아보기로 돌아갈 수 있어요."
            : "미션을 마쳤어요! 약속을 보러 가요."
          : isGallery
            ? "자유 체험 중이에요. 배지 진행에는 영향이 없어요."
            : "미션을 모두 마치면 약속 단계가 열려요.";
      }
      if (footerNext) {
        footerNext.disabled = !prog.completed;
        footerNext.style.visibility = "hidden";
      }

      const shell = createEl("div", "sm-shell");
      shell.style.setProperty("--value-color", value.color);

      // 1. '미션' 꼬리표 + 제목 + 한눈에 보이는 진행 동그라미
      const head = createEl("div", "sm-head");
      head.appendChild(createEl("span", "sm-tag", m.tag || "미션"));
      head.appendChild(createEl("h3", "sm-title", m.title));

      const pips = createEl("div", "sm-head-pips");
      pips.setAttribute("aria-label", `진행 ${doneCount} / ${totalTargets}`);
      for (let i = 0; i < totalTargets; i++) {
        const pip = createEl("span", "sm-pip");
        if (i < doneCount) pip.classList.add("is-filled");
        pips.appendChild(pip);
      }
      pips.appendChild(createEl("span", "sm-pip-num", `${doneCount}/${totalTargets}`));
      head.appendChild(pips);
      shell.appendChild(head);

      // 2. 상황 한 문장 + 굵고 눈에 띄는 지시 한 문장
      const guide = createEl("div", "sm-guide");
      guide.appendChild(createEl("p", "sm-situation", m.situation));
      const instrRow = createEl("div", "sm-instruction-bar");
      instrRow.appendChild(createEl("span", "sm-instr-icon", "👉"));
      instrRow.appendChild(createEl("p", "sm-instruction", m.instruction));
      guide.appendChild(instrRow);
      shell.appendChild(guide);

      // 3. 조작 화면: 각 가치의 실제 디벗 화면처럼 보이는 카드
      const device = createEl("div", `sm-device is-type-${m.type}`);
      const winBar = createEl("div", "sm-winbar");
      const dots = createEl("span", "sm-dots");
      dots.setAttribute("aria-hidden", "true");
      dots.appendChild(createEl("i", "sm-dot"));
      dots.appendChild(createEl("i", "sm-dot"));
      dots.appendChild(createEl("i", "sm-dot"));
      winBar.appendChild(dots);

      const winIconMap = {
        "select-check": "🤖",
        "dismiss-notify": "🔔",
        "rewrite-chat": "💬",
        "mask-photo": "🖼️",
        "drag-source": "📑",
      };
      const winTitle = createEl("span", "sm-wintitle");
      const winIcon = createEl("span", "sm-winicon", winIconMap[m.type] || "💻");
      winIcon.setAttribute("aria-hidden", "true");
      winTitle.appendChild(winIcon);
      winTitle.appendChild(document.createTextNode(` ${m.windowTitle || "디벗 화면"}`));
      winBar.appendChild(winTitle);

      const countWord =
        m.type === "dismiss-notify"
          ? "닫은 알림"
          : m.type === "rewrite-chat"
            ? "고친 말풍선"
            : m.type === "mask-photo"
              ? "가린 정보"
              : m.type === "drag-source"
                ? "붙인 딱지"
                : "찾은 문장";
      const countBadge = createEl("span", "sm-count", `${countWord} ${doneCount} / ${totalTargets}`);
      if (prog.completed) countBadge.classList.add("is-done");
      winBar.appendChild(countBadge);
      device.appendChild(winBar);

      // 4. 결과 칸
      const resultBox = createEl("div", "sm-result");
      function updateResultBox(animateHint) {
        resultBox.innerHTML = "";
        resultBox.classList.remove("is-hint", "is-done", "is-pop");
        if (prog.completed) {
          resultBox.classList.add("is-done");
          const msg = createEl("div", "sm-result-copy");
          msg.appendChild(createEl("strong", "sm-result-title", "🎉 미션 완료!"));
          msg.appendChild(createEl("span", "sm-result-desc", m.learned));
          const goBtn = createEl(
            "button",
            "btn btn-primary sm-go-btn",
            isGallery ? "미션 모아보기로 →" : "약속 보러 가기 →"
          );
          goBtn.type = "button";
          goBtn.addEventListener("click", () => {
            if (isGallery) openMissionsGallery();
            else moveStep(1);
          });
          resultBox.appendChild(msg);
          resultBox.appendChild(goBtn);
        } else if (prog.showHint) {
          resultBox.classList.add("is-hint");
          resultBox.appendChild(createEl("strong", "sm-hint-label", "💡 힌트"));
          resultBox.appendChild(createEl("span", "sm-result-desc", prog.hintText || m.hint));
          if (animateHint) {
            void resultBox.offsetWidth;
            resultBox.classList.add("is-pop");
          }
        } else {
          const remain = Math.max(0, totalTargets - doneCount);
          const remainChip = createEl("span", "sm-remain-chip", `남은 ${remain}개`);
          const idleMsg =
            m.type === "dismiss-notify"
              ? "공부와 상관없는 알림의 [✕ 닫기] 버튼을 눌러 보세요."
              : m.type === "rewrite-chat"
                ? "속상할 수 있는 말풍선을 눌러 다정한 말로 바꿔 써 보세요."
                : m.type === "mask-photo"
                  ? "개인정보·계정 정보가 보이는 곳을 눌러 모자이크로 가려 보세요."
                  : m.type === "drag-source"
                    ? "아래 딱지를 알맞은 카드로 끌어다 놓거나, 누른 뒤 카드를 누르세요."
                    : "그대로 믿기 어려운 문장을 눌러 표시해 보세요.";
          resultBox.appendChild(remainChip);
          resultBox.appendChild(createEl("span", "sm-result-idle", idleMsg));
        }
      }

      const body = createEl("div", "sm-chat-body");

      // ① 주도성: AI 도우미 답변 창 (골라 누르기)
      if (m.type === "select-check") {
        const qRow = createEl("div", "sm-q-row");
        qRow.appendChild(createEl("span", "sm-q-bubble", m.promptText));
        qRow.appendChild(createEl("span", "sm-q-avatar", "내 질문"));
        body.appendChild(qRow);

        const aiHead = createEl("div", "sm-ai-head");
        aiHead.appendChild(createEl("span", "sm-ai-avatar", "🤖"));
        aiHead.appendChild(createEl("span", "sm-ai-label", "AI 도우미의 답변 — 다시 확인할 문장을 눌러 표시하세요"));
        body.appendChild(aiHead);

        const list = createEl("div", "sm-item-list");
        m.items.forEach((item, idx) => {
          const isFound = prog.found.has(idx);
          const btn = createEl("button", "sm-item-btn");
          btn.type = "button";
          if (isFound) btn.classList.add("is-correct");
          btn.setAttribute("aria-pressed", isFound ? "true" : "false");

          const iconTile = createEl("span", "sm-icon-tile");
          iconTile.setAttribute("aria-hidden", "true");
          iconTile.textContent = item.emoji;
          btn.appendChild(iconTile);

          btn.appendChild(createEl("span", "sm-item-text", item.text));

          const checkBadge = createEl("span", "sm-item-badge");
          checkBadge.appendChild(createEl("span", "sm-check-circle", isFound ? "✓" : ""));
          checkBadge.appendChild(document.createTextNode(isFound ? "확인 필요" : "표시하기"));
          btn.appendChild(checkBadge);

          btn.addEventListener("click", () => {
            if (prog.completed || prog.found.has(idx)) return;
            if (item.correct) {
              prog.found.add(idx);
              prog.showHint = false;
              prog.hintText = "";
              if (prog.found.size >= totalTargets) prog.completed = true;
              renderMission(value);
            } else {
              prog.showHint = true;
              prog.hintText = m.hint;
              triggerShake(btn);
              updateResultBox(true);
            }
          });
          list.appendChild(btn);
        });
        body.appendChild(list);
      }

      // ② 합목적성: 알림 센터 (✕ 닫기 버튼)
      else if (m.type === "dismiss-notify") {
        const list = createEl("div", "sm-item-list sm-notify-list");
        m.items.forEach((item, idx) => {
          const isClosed = prog.found.has(idx);
          const row = createEl("div", "sm-notify-card");
          if (isClosed) row.classList.add("is-closed");

          const iconTile = createEl("span", "sm-icon-tile is-notify");
          iconTile.setAttribute("aria-hidden", "true");
          iconTile.textContent = item.emoji;
          row.appendChild(iconTile);

          const textWrap = createEl("div", "sm-notify-copy");
          textWrap.appendChild(createEl("span", "sm-item-text", item.text));
          textWrap.appendChild(createEl("span", "sm-notify-meta", isClosed ? "닫은 알림" : "방금 전 도착 · 수업 시간"));
          row.appendChild(textWrap);

          if (isClosed) {
            row.appendChild(createEl("span", "sm-closed-badge", "닫음 ✓"));
          } else {
            const closeBtn = createEl("button", "sm-close-x", "✕ 닫기");
            closeBtn.type = "button";
            closeBtn.setAttribute("aria-label", `${item.text} 알림 닫기`);
            closeBtn.addEventListener("click", () => {
              if (prog.completed || prog.found.has(idx)) return;
              if (item.correct) {
                prog.found.add(idx);
                prog.showHint = false;
                prog.hintText = "";
                if (prog.found.size >= totalTargets) prog.completed = true;
                renderMission(value);
              } else {
                prog.showHint = true;
                prog.hintText = m.hint;
                triggerShake(row);
                updateResultBox(true);
              }
            });
            row.appendChild(closeBtn);
          }
          list.appendChild(row);
        });
        body.appendChild(list);
      }

      // ③ 포용성: 모둠 채팅방 (고쳐 쓰기)
      else if (m.type === "rewrite-chat") {
        body.classList.add("is-chat-layout");
        const list = createEl("div", "sm-chat-list");
        m.items.forEach((item, idx) => {
          const rewritten = prog.rewritten[idx];
          const isEditing = prog.editingIdx === idx;
          const isAlt = idx % 2 === 1;

          const rowWrap = createEl("div", `sm-chat-row${isAlt ? " is-alt" : ""}`);
          const avatar = createEl("span", "sm-chat-avatar", rewritten ? "💛" : item.emoji);
          avatar.setAttribute("aria-hidden", "true");

          const btn = createEl("button", "sm-bubble-btn");
          btn.type = "button";
          if (isAlt) btn.classList.add("is-alt");
          if (rewritten) btn.classList.add("is-correct");
          if (isEditing) btn.classList.add("is-editing");

          btn.appendChild(createEl("span", "sm-item-text", rewritten || item.text));
          btn.appendChild(
            createEl(
              "span",
              "sm-item-badge",
              rewritten ? "고침 완료 ✓" : isEditing ? "아래에서 수정" : "눌러서 고치기"
            )
          );

          btn.addEventListener("click", () => {
            if (prog.completed || rewritten) return;
            if (item.correct) {
              prog.editingIdx = idx;
              prog.showHint = false;
              prog.hintText = "";
              renderMission(value);
              const inputEl = $("smRewriteInput");
              if (inputEl) inputEl.focus();
            } else {
              prog.showHint = true;
              prog.hintText = m.hint;
              triggerShake(btn);
              updateResultBox(true);
            }
          });

          if (isAlt) {
            rowWrap.appendChild(btn);
            rowWrap.appendChild(avatar);
          } else {
            rowWrap.appendChild(avatar);
            rowWrap.appendChild(btn);
          }
          list.appendChild(rowWrap);
        });
        body.appendChild(list);

        if (prog.editingIdx !== null && !prog.completed) {
          const targetItem = m.items[prog.editingIdx];
          const editor = createEl("div", "sm-editor-bar");
          const editorHead = createEl("div", "sm-editor-head");
          editorHead.appendChild(createEl("span", "sm-editor-label", "✏️ 다정한 말로 바꿔 쓰기"));

          const suggestBtn = createEl("button", "sm-suggest-chip", `예시 넣기: "${targetItem.suggestion}"`);
          suggestBtn.type = "button";
          editorHead.appendChild(suggestBtn);
          editor.appendChild(editorHead);

          const inputRow = createEl("div", "sm-editor-row");
          const input = document.createElement("input");
          input.type = "text";
          input.id = "smRewriteInput";
          input.className = "sm-editor-input";
          input.maxLength = 60;
          input.placeholder = "친구가 기분 좋을 따뜻한 말로 써 보세요";
          input.autocomplete = "off";

          suggestBtn.addEventListener("click", () => {
            input.value = targetItem.suggestion;
            input.focus();
          });

          const saveBtn = createEl("button", "btn btn-primary sm-save-btn", "바꾸기 ✓");
          saveBtn.type = "button";
          const submitRewrite = () => {
            const check = isKindRewrite(input.value);
            if (!check.ok) {
              prog.showHint = true;
              prog.hintText = check.reason;
              triggerShake(editor);
              updateResultBox(true);
              return;
            }
            prog.rewritten[prog.editingIdx] = input.value.trim();
            prog.editingIdx = null;
            prog.showHint = false;
            prog.hintText = "";
            if (Object.keys(prog.rewritten).length >= totalTargets) prog.completed = true;
            renderMission(value);
          };
          saveBtn.addEventListener("click", submitRewrite);
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitRewrite();
            }
          });

          inputRow.appendChild(input);
          inputRow.appendChild(saveBtn);
          editor.appendChild(inputRow);
          body.appendChild(editor);
        }
      }

      // ④ 안전성: 학급 앨범 사진 미리보기 (찾아 눌러 가리기)
      else if (m.type === "mask-photo") {
        body.classList.add("is-photo-layout");
        const photoFrame = createEl("div", "sm-photo-frame");
        const photoScene = createEl("div", "sm-photo-scene");

        // 교실 사진 느낌의 은은한 배경 도형 (기존 색조만 사용)
        photoScene.insertAdjacentHTML(
          "afterbegin",
          `<svg class="sm-photo-bg" viewBox="0 0 800 340" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="800" height="205" fill="#0E8A4F" fill-opacity="0.08"/>
            <rect x="44" y="28" width="230" height="122" rx="10" fill="#096338" fill-opacity="0.14"/>
            <rect x="52" y="36" width="214" height="106" rx="6" fill="none" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="3"/>
            <rect x="560" y="24" width="196" height="128" rx="10" fill="#FFFFFF" fill-opacity="0.65" stroke="#D8CFB8" stroke-width="4"/>
            <line x1="658" y1="24" x2="658" y2="152" stroke="#D8CFB8" stroke-width="4"/>
            <line x1="560" y1="88" x2="756" y2="88" stroke="#D8CFB8" stroke-width="4"/>
            <rect x="0" y="205" width="800" height="135" fill="#D8CFB8" fill-opacity="0.34"/>
            <line x1="0" y1="205" x2="800" y2="205" stroke="#C7BBA0" stroke-width="3"/>
          </svg>
          <span class="sm-cam-corner tl" aria-hidden="true"></span>
          <span class="sm-cam-corner tr" aria-hidden="true"></span>
          <span class="sm-cam-corner bl" aria-hidden="true"></span>
          <span class="sm-cam-corner br" aria-hidden="true"></span>`
        );

        m.items.forEach((item, idx) => {
          const isMasked = prog.found.has(idx);
          const spot = createEl("button", `sm-photo-spot area-${item.area || idx}`);
          spot.type = "button";
          if (isMasked) spot.classList.add("is-masked");

          const emoji = createEl("span", "sm-spot-emoji", isMasked ? "🔒" : item.emoji);
          emoji.setAttribute("aria-hidden", "true");
          spot.appendChild(emoji);
          spot.appendChild(
            createEl("span", "sm-spot-label", isMasked ? "모자이크 가림 완료" : item.text)
          );
          spot.appendChild(
            createEl("span", "sm-spot-action", isMasked ? "가림 ✓" : "눌러서 가리기")
          );

          spot.addEventListener("click", () => {
            if (prog.completed || prog.found.has(idx)) return;
            if (item.correct) {
              prog.found.add(idx);
              prog.showHint = false;
              prog.hintText = "";
              if (prog.found.size >= totalTargets) prog.completed = true;
              renderMission(value);
            } else {
              prog.showHint = true;
              prog.hintText = m.hint;
              triggerShake(spot);
              updateResultBox(true);
            }
          });
          photoScene.appendChild(spot);
        });

        photoFrame.appendChild(photoScene);
        const capBar = createEl("div", "sm-photo-caption");
        capBar.appendChild(createEl("span", "sm-photo-cap-text", "📷 동아리 활동 단체 사진 · 올리기 전 점검 중"));
        photoFrame.appendChild(capBar);
        body.appendChild(photoFrame);
      }

      // ⑤ 투명성: 발표 슬라이드 출처 딱지 (끌어다 놓기 · 마우스/손가락 터치 + 눌러서 붙이기 지원)
      else if (m.type === "drag-source") {
        body.classList.add("is-drag-layout");
        const cardGrid = createEl("div", "sm-drop-grid");
        const cardEls = {};
        const helperText = createEl(
          "div",
          "sm-drag-helper",
          prog.selectedTag
            ? "선택한 딱지를 붙일 위 자료 카드를 눌러 주세요!"
            : "↓ 아래 출처 딱지를 위 자료 카드로 끌어다 놓거나, 눌러서 선택하세요"
        );
        if (prog.selectedTag) helperText.classList.add("is-picking");

        function tryAssignTag(tagId, cardId, targetEl) {
          if (prog.completed || prog.matches[cardId]) return;
          const tag = m.tags.find((t) => t.id === tagId);
          if (!tag) return;
          if (tag.target === cardId) {
            prog.matches[cardId] = tag;
            prog.selectedTag = null;
            prog.showHint = false;
            prog.hintText = "";
            if (Object.keys(prog.matches).length >= m.cards.length) {
              prog.completed = true;
            }
            renderMission(value);
          } else {
            prog.selectedTag = null;
            prog.showHint = true;
            prog.hintText = m.hint;
            body.querySelectorAll(".sm-drag-tag.is-selected").forEach((el) => el.classList.remove("is-selected"));
            body.querySelectorAll(".sm-drop-card.is-target-ready").forEach((el) => el.classList.remove("is-target-ready"));
            helperText.textContent = "↓ 아래 출처 딱지를 위 자료 카드로 끌어다 놓거나, 눌러서 선택하세요";
            helperText.classList.remove("is-picking");
            updateResultBox(true);
            triggerShake(targetEl || cardEls[cardId]);
          }
        }

        m.cards.forEach((c, idx) => {
          const matchedTag = prog.matches[c.id];
          const dropCard = createEl("div", "sm-drop-card");
          dropCard.dataset.cardId = c.id;
          if (matchedTag) dropCard.classList.add("is-matched");
          if (prog.selectedTag && !matchedTag) dropCard.classList.add("is-target-ready");

          dropCard.appendChild(createEl("span", "sm-slide-idx", `자료 ${idx + 1}`));
          const emoji = createEl("span", "sm-drop-emoji", c.emoji);
          emoji.setAttribute("aria-hidden", "true");
          dropCard.appendChild(emoji);
          dropCard.appendChild(createEl("strong", "sm-drop-title", c.text));

          const slot = createEl(
            "div",
            "sm-drop-slot",
            matchedTag ? `${matchedTag.emoji} ${matchedTag.text} ✓` : "여기에 딱지 놓기"
          );
          dropCard.appendChild(slot);

          dropCard.addEventListener("click", () => {
            if (prog.selectedTag && !matchedTag) {
              tryAssignTag(prog.selectedTag, c.id, dropCard);
            }
          });

          cardEls[c.id] = dropCard;
          cardGrid.appendChild(dropCard);
        });
        body.appendChild(cardGrid);
        body.appendChild(helperText);

        const usedIds = new Set(Object.values(prog.matches).map((t) => t.id));
        const tray = createEl("div", "sm-tag-tray");
        m.tags.forEach((tag) => {
          if (usedIds.has(tag.id)) return;
          const chip = createEl("button", "sm-drag-tag");
          chip.type = "button";
          if (prog.selectedTag === tag.id) chip.classList.add("is-selected");
          const grip = createEl("span", "sm-drag-grip", "⋮⋮");
          grip.setAttribute("aria-hidden", "true");
          chip.appendChild(grip);
          chip.appendChild(createEl("span", "sm-tag-emoji", tag.emoji));
          chip.appendChild(createEl("span", "sm-tag-text", tag.text));

          let startX = 0;
          let startY = 0;
          let moved = false;
          let ghost = null;
          let hoverCard = null;

          chip.addEventListener("pointerdown", (e) => {
            if (prog.completed) return;
            startX = e.clientX;
            startY = e.clientY;
            moved = false;
            chip.setPointerCapture(e.pointerId);

            ghost = chip.cloneNode(true);
            ghost.classList.add("sm-drag-ghost");
            ghost.style.left = `${e.clientX}px`;
            ghost.style.top = `${e.clientY}px`;
            document.body.appendChild(ghost);
          });

          chip.addEventListener("pointermove", (e) => {
            if (!ghost) return;
            if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) moved = true;
            ghost.style.left = `${e.clientX}px`;
            ghost.style.top = `${e.clientY}px`;

            const under = document.elementsFromPoint(e.clientX, e.clientY);
            const foundCard = under.find((el) => el.classList && el.classList.contains("sm-drop-card"));
            if (hoverCard && hoverCard !== foundCard) hoverCard.classList.remove("is-hover-drop");
            hoverCard = foundCard || null;
            if (hoverCard && !hoverCard.classList.contains("is-matched")) {
              hoverCard.classList.add("is-hover-drop");
            }
          });

          const endDrag = (e) => {
            if (!ghost) return;
            if (hoverCard) hoverCard.classList.remove("is-hover-drop");
            const droppedEl = ghost;
            ghost = null;
            droppedEl.remove();

            if (moved) {
              const under = document.elementsFromPoint(e.clientX, e.clientY);
              const foundCard = under.find((el) => el.classList && el.classList.contains("sm-drop-card"));
              if (foundCard && !foundCard.classList.contains("is-matched")) {
                tryAssignTag(tag.id, foundCard.dataset.cardId, foundCard);
                return;
              }
            } else {
              // 가볍게 눌렀을 때는 선택 모드로도 동작 (어린 학생 배려)
              prog.selectedTag = prog.selectedTag === tag.id ? null : tag.id;
              renderMission(value);
            }
          };

          chip.addEventListener("pointerup", endDrag);
          chip.addEventListener("pointercancel", endDrag);
          tray.appendChild(chip);
        });
        body.appendChild(tray);
      }

      device.appendChild(body);
      shell.appendChild(device);

      updateResultBox(false);
      shell.appendChild(resultBox);
      wrap.appendChild(shell);
      return;
    }

    // 기존 선택형 미션 호환
    if (footerNext) {
      footerNext.style.visibility = "";
      footerNext.disabled = false;
    }
    if (footerHint) footerHint.textContent = "상황 미션은 추후 문항이 추가될 예정이에요";

    const card = createEl("div", "mission-card");
    card.appendChild(createEl("h3", "mission-question", m.question));

    const opts = createEl("div", "mission-options");
    const feedback = createEl("p", "mission-feedback", "");
    const selectedIdx = state.missionAnswered[value.id];

    m.options.forEach((opt, idx) => {
      const btn = createEl("button", "mission-opt-btn", opt.label);
      btn.type = "button";
      if (selectedIdx === idx) {
        btn.classList.add(opt.correct ? "is-correct" : "is-wrong");
        feedback.textContent = opt.feedback || (opt.correct ? "정답이에요!" : "다시 생각해 보아요!");
      }
      btn.addEventListener("click", () => {
        state.missionAnswered[value.id] = idx;
        renderMission(value);
      });
      opts.appendChild(btn);
    });

    card.appendChild(opts);
    card.appendChild(feedback);
    wrap.appendChild(card);
  }

  // ===== 화면 3-④: 약속 체크 (가치별 3개) =====
  function renderPledge(value) {
    renderValueTopbar("pledgeTopbar", value, "pledge");
    const list = $("pledgeList");
    list.innerHTML = "";

    const checks = state.checkedPromises[value.id];

    value.promises.forEach((item, idx) => {
      const checked = Boolean(checks[idx]);
      const btn = createEl("button", "pledge-item");
      btn.type = "button";
      btn.style.setProperty("--value-color", value.color);
      if (checked) btn.classList.add("is-checked");

      const box = createEl("span", "pledge-check", "✓");
      const copy = createEl("span", "pledge-copy");
      copy.appendChild(createEl("span", "pledge-num", `${value.name} 약속 ${idx + 1}`));
      copy.appendChild(createEl("span", "pledge-text", item.text || "(약속 자리)"));
      if (item.ref) copy.appendChild(createEl("span", "pledge-ref", item.ref));

      btn.appendChild(box);
      btn.appendChild(copy);
      btn.addEventListener("click", () => {
        checks[idx] = !checks[idx];
        renderPledge(value);
        // 상단 스코어보드 배지도 즉시 부드럽게 Liquid fill 갱신
        const sbSlot = document.querySelector(`.sb-patch-slot[data-value-id="${value.id}"]`);
        if (sbSlot) {
          const newRatio = getBadgeFillRatio(value);
          sbSlot.classList.toggle("is-filling", newRatio > 0 && !state.earnedIds.has(value.id));
          applyLiquidFillToNode(sbSlot, value, newRatio);
        }
      });
      list.appendChild(btn);
    });

    // 약속 화면 실시간 Liquid fill 배지 갱신 (기존 노드를 유지해 물이 부드럽게 차오름)
    const preview = $("pledgeBadgePreview");
    if (preview) {
      const ratio = getBadgeFillRatio(value);
      const existing = preview.querySelector(".liquid-badge");
      if (existing && existing.dataset.liquidId === value.id) {
        applyLiquidFillToNode(preview, value, ratio);
      } else {
        preview.innerHTML = "";
        preview.appendChild(buildBadgeBox(value, ratio >= 1, "badge-placeholder pledge-lq-box"));
      }
    }

    const doneCount = checks.filter(Boolean).length;
    const allDone = doneCount === value.promises.length;
    const status = $("pledgeStatus");
    status.textContent = `${doneCount} / ${value.promises.length} 체크 완료`;
    status.classList.toggle("is-complete", allDone);

    $("btnGetBadge").disabled = !allDone;
    $("btnPledgeBack").textContent = hasMission(value) ? "← 미션 보기" : "← 설명 보기";
  }

  function createSoccerBallSvg() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("aria-hidden", "true");
    svg.style.width = "100%";
    svg.style.height = "100%";

    const add = (tag, attrs) => {
      const node = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      svg.appendChild(node);
    };

    add("circle", { cx: "32", cy: "32", r: "30", fill: "#ffffff", stroke: "#1f1c24", "stroke-width": "3.2" });
    add("polygon", { points: "32,20 42,27 38,39 26,39 22,27", fill: "#1f1c24" });
    add("path", { d: "M32 20 L32 8 M42 27 L54 22 M38 39 L47 50 M26 39 L17 50 M22 27 L10 22", stroke: "#1f1c24", "stroke-width": "2.8", "stroke-linecap": "round" });
    add("polygon", { points: "25,4 39,4 32,10", fill: "#1f1c24" });
    add("polygon", { points: "55,15 61,27 53,24", fill: "#1f1c24" });
    add("polygon", { points: "9,15 3,27 11,24", fill: "#1f1c24" });
    add("polygon", { points: "41,58 53,51 46,49", fill: "#1f1c24" });
    add("polygon", { points: "23,58 11,51 18,49", fill: "#1f1c24" });
    return svg;
  }

  // ===== 종이 꽃가루 + 날아다니는 축구공 연출 =====
  function launchConfetti() {
    const layer = $("confettiLayer");
    layer.innerHTML = "";
    const colors = ["#0E8A4F", "#2AF598", "#38003C", "#F5BE2E", "#FFFFFF", "#7B2C8A"];
    for (let i = 0; i < 42; i++) {
      const piece = createEl("span", "confetti-piece");
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty("--dur", `${1.3 + Math.random() * 1.1}s`);
      piece.style.setProperty("--rot", `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 360)}deg`);
      piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 14}cqw`);
      piece.style.animationDelay = `${Math.random() * 0.25}s`;
      layer.appendChild(piece);
    }

    // 날아다니는 축구공 9개 (좌·우에서 포물선으로 회전하며 날아감)
    const flights = [
      { sx: "-8cqw", sy: "76cqh", mx: "42cqw", my: "-50cqh", ex: "108cqw", ey: "-16cqh", size: "7.2cqh", dur: "1.95s", delay: "0s" },
      { sx: "102cqw", sy: "74cqh", mx: "-44cqw", my: "-46cqh", ex: "-112cqw", ey: "-10cqh", size: "6.8cqh", dur: "2.05s", delay: "0.08s" },
      { sx: "-6cqw", sy: "32cqh", mx: "46cqw", my: "-22cqh", ex: "106cqw", ey: "34cqh", size: "5.4cqh", dur: "1.75s", delay: "0.18s" },
      { sx: "100cqw", sy: "28cqh", mx: "-42cqw", my: "-18cqh", ex: "-108cqw", ey: "38cqh", size: "5.8cqh", dur: "1.85s", delay: "0.26s" },
      { sx: "16cqw", sy: "88cqh", mx: "12cqw", my: "-64cqh", ex: "36cqw", ey: "-98cqh", size: "6.2cqh", dur: "1.7s", delay: "0.12s" },
      { sx: "82cqw", sy: "88cqh", mx: "-10cqw", my: "-62cqh", ex: "-34cqw", ey: "-98cqh", size: "6.2cqh", dur: "1.75s", delay: "0.22s" },
      { sx: "-8cqw", sy: "56cqh", mx: "52cqw", my: "-34cqh", ex: "110cqw", ey: "12cqh", size: "5cqh", dur: "1.65s", delay: "0.34s" },
      { sx: "102cqw", sy: "54cqh", mx: "-50cqw", my: "-36cqh", ex: "-110cqw", ey: "8cqh", size: "5cqh", dur: "1.7s", delay: "0.4s" },
      { sx: "48cqw", sy: "92cqh", mx: "-4cqw", my: "-68cqh", ex: "6cqw", ey: "-108cqh", size: "7.8cqh", dur: "1.9s", delay: "0.04s" },
    ];

    flights.forEach((f) => {
      const ball = createEl("span", "flying-soccer-ball");
      ball.style.setProperty("--start-x", f.sx);
      ball.style.setProperty("--start-y", f.sy);
      ball.style.setProperty("--mid-x", f.mx);
      ball.style.setProperty("--mid-y", f.my);
      ball.style.setProperty("--end-x", f.ex);
      ball.style.setProperty("--end-y", f.ey);
      ball.style.setProperty("--ball-size", f.size);
      ball.style.setProperty("--ball-dur", f.dur);
      ball.style.setProperty("--ball-delay", f.delay);
      ball.appendChild(createSoccerBallSvg());
      layer.appendChild(ball);
    });

    setTimeout(() => {
      layer.innerHTML = "";
    }, 3000);
  }

  // ===== 관중 환호 + 박수 효과음 (Web Audio API · 외부 파일 없음) =====
  let audioCtx = null;
  function playCrowdCheer() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === "suspended") audioCtx.resume();

      const now = audioCtx.currentTime;
      const duration = 2.9;

      // 핑크 노이즈 버퍼 생성 (부드러운 경기장 함성 질감)
      const sampleRate = audioCtx.sampleRate;
      const frameCount = Math.floor(sampleRate * duration);
      const buffer = audioCtx.createBuffer(2, frameCount, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < frameCount; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.18) * 0.7;
        }
      }

      // 저·중음 함성 층 ("와아아아—!")
      const roarLow = audioCtx.createBufferSource();
      roarLow.buffer = buffer;
      const fLow = audioCtx.createBiquadFilter();
      fLow.type = "bandpass";
      fLow.frequency.setValueAtTime(520, now);
      fLow.frequency.linearRampToValueAtTime(840, now + 0.55);
      fLow.frequency.linearRampToValueAtTime(620, now + duration);
      fLow.Q.value = 1.1;

      const gLow = audioCtx.createGain();
      gLow.gain.setValueAtTime(0.001, now);
      gLow.gain.exponentialRampToValueAtTime(0.32, now + 0.25);
      gLow.gain.setValueAtTime(0.28, now + 1.25);
      gLow.gain.exponentialRampToValueAtTime(0.001, now + duration);

      roarLow.connect(fLow).connect(gLow).connect(audioCtx.destination);
      roarLow.start(now);
      roarLow.stop(now + duration);

      // 고음 환호 층 (아이들/관중 밝은 함성)
      const roarHigh = audioCtx.createBufferSource();
      roarHigh.buffer = buffer;
      const fHigh = audioCtx.createBiquadFilter();
      fHigh.type = "bandpass";
      fHigh.frequency.setValueAtTime(1250, now);
      fHigh.frequency.linearRampToValueAtTime(1850, now + 0.45);
      fHigh.frequency.linearRampToValueAtTime(1150, now + duration);
      fHigh.Q.value = 1.6;

      const gHigh = audioCtx.createGain();
      gHigh.gain.setValueAtTime(0.001, now);
      gHigh.gain.exponentialRampToValueAtTime(0.2, now + 0.3);
      gHigh.gain.setValueAtTime(0.16, now + 1.15);
      gHigh.gain.exponentialRampToValueAtTime(0.001, now + duration);

      roarHigh.connect(fHigh).connect(gHigh).connect(audioCtx.destination);
      roarHigh.start(now);
      roarHigh.stop(now + duration);

      // 가벼운 박수 소리 버스트
      for (let i = 0; i < 26; i++) {
        const t = now + 0.1 + Math.random() * 2.1;
        const clapLen = 0.045;
        const clapBuf = audioCtx.createBuffer(1, Math.floor(sampleRate * clapLen), sampleRate);
        const cd = clapBuf.getChannelData(0);
        for (let j = 0; j < cd.length; j++) {
          cd[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / cd.length, 2.2);
        }
        const clapSrc = audioCtx.createBufferSource();
        clapSrc.buffer = clapBuf;
        const clapFilter = audioCtx.createBiquadFilter();
        clapFilter.type = "bandpass";
        clapFilter.frequency.value = 1400 + Math.random() * 1400;
        clapFilter.Q.value = 1.2;
        const clapGain = audioCtx.createGain();
        clapGain.gain.setValueAtTime(0.09 + Math.random() * 0.06, t);
        clapSrc.connect(clapFilter).connect(clapGain).connect(audioCtx.destination);
        clapSrc.start(t);
      }

      // 짧은 축하 팡파르 화음 (도-미-솔-높은도)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const ng = audioCtx.createGain();
        const st = now + idx * 0.08;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, st);
        ng.gain.setValueAtTime(0.001, st);
        ng.gain.exponentialRampToValueAtTime(0.09, st + 0.04);
        ng.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
        osc.connect(ng).connect(audioCtx.destination);
        osc.start(st);
        osc.stop(st + 0.6);
      });
    } catch (_err) {
      // 오디오 미지원 환경에서는 조용히 건너뜀
    }
  }

  // ===== 화면 3-⑤: 배지 획득 연출 =====
  function awardBadge(value) {
    state.earnedIds.add(value.id);
    state.lastEarnedFlipId = value.id;
    renderBadge(value);
    showScreen("badge");
    launchConfetti();
    playCrowdCheer();
  }

  function renderBadge(value) {
    const large = $("badgePatchLarge");
    large.innerHTML = "";
    large.style.borderColor = value.color;
    large.appendChild(buildBadgeBox(value, true, "badge-placeholder"));
    const badgeRibbon = document.querySelector(".badge-ribbon");
    if (badgeRibbon) badgeRibbon.style.background = value.color;

    const flipCard = $("badgeFlipCard");
    flipCard.classList.remove("is-flipping");
    void flipCard.offsetWidth; // 애니메이션 재시작
    flipCard.classList.add("is-flipping");

    $("badgeAwardTitle").textContent = `${value.name} 배지를 얻었어요!`;
    const total = state.earnedIds.size;
    if (total === VALUES.length) {
      $("badgeAwardSub").textContent = "5개 배지를 모두 모았어요! 이제 다짐서를 써 볼까요?";
      $("btnBadgeNext").textContent = "다짐서(선수 계약서) 쓰기 →";
    } else {
      $("badgeAwardSub").textContent = `상단 스코어보드에 패치가 착 붙었어요! (${total} / ${VALUES.length})`;
      $("btnBadgeNext").textContent = "라커룸으로 돌아가기 →";
    }
  }

  // ===== 화면 4: 다짐서(가로 상장형 선수 계약서) =====
  function openCertificate() {
    state.certSampleMode = false;
    renderCertificate();
    showScreen("certificate");
    setupSignaturePad();
  }

  function openCertificateSample() {
    state.certSampleMode = true;
    renderCertificate();
    showScreen("certificate");
  }

  function renderCertificate() {
    const isSample = Boolean(state.certSampleMode);
    const paper = $("certPaper");
    if (paper) paper.classList.toggle("is-sample-mode", isSample);

    const emblemSlot = $("certEmblemSlot");
    if (emblemSlot) {
      emblemSlot.innerHTML = "";
      emblemSlot.appendChild(buildEmblemNode());
    }
    $("certKicker").textContent = CONTENT.certificate.kicker;
    $("certTitle").textContent = CONTENT.certificate.title;
    $("certMotto").textContent = CONTENT.certificate.motto;
    $("certDateText").textContent = getKoreanToday();

    const sampleTag = $("certSampleTag");
    if (sampleTag) sampleTag.hidden = !isSample;

    const nameInput = $("studentNameInput");
    const sampleName = $("certSampleName");
    if (nameInput) nameInput.hidden = isSample;
    if (sampleName) sampleName.hidden = !isSample;

    const signCanvas = $("signatureCanvas");
    const signPlaceholder = $("signPlaceholder");
    const sampleSign = $("certSampleSign");
    const clearSignBtn = $("btnClearSign");
    if (signCanvas) signCanvas.hidden = isSample;
    if (signPlaceholder) signPlaceholder.style.display = isSample ? "none" : "";
    if (sampleSign) sampleSign.hidden = !isSample;
    if (clearSignBtn) clearSignBtn.hidden = isSample;

    const backBtn = $("btnCertBack");
    if (backBtn) backBtn.textContent = isSample ? "← 시작 화면" : "← 라커룸";

    const footerHint = $("certFooterHint");
    if (footerHint) {
      footerHint.textContent = isSample
        ? "예시 화면이에요. 배지 5개를 모두 모으면 나만의 다짐서를 저장할 수 있어요!"
        : CONTENT.privacyNotice;
    }

    const resetBtn = $("btnResetAll");
    const downloadBtn = $("btnDownloadPng");
    const startChallengeBtn = $("btnCertStartChallenge");
    if (resetBtn) resetBtn.hidden = isSample;
    if (downloadBtn) downloadBtn.hidden = isSample;
    if (startChallengeBtn) startChallengeBtn.hidden = !isSample;

    const badgesRow = $("certBadgesRow");
    badgesRow.innerHTML = "";
    VALUES.forEach((v) => {
      const earned = isSample || state.earnedIds.has(v.id);
      const wrap = createEl("div", "cert-badge-mini");
      const circle = createEl("span", "cert-badge-circle");
      circle.style.setProperty("--badge-color", v.color);
      if (earned) circle.classList.add("is-earned");
      if (v.badge && v.badge.src) {
        const img = document.createElement("img");
        img.src = v.badge.src;
        img.alt = v.name;
        circle.appendChild(img);
      } else {
        circle.textContent = v.shortName;
      }
      wrap.appendChild(circle);
      badgesRow.appendChild(wrap);
    });

    const grid = $("certPromisesGrid");
    grid.innerHTML = "";
    VALUES.forEach((v) => {
      const col = createEl("div", "cert-col");
      col.style.setProperty("--col-color", v.color);
      col.appendChild(createEl("div", "cert-col-head", `${v.order}. ${v.name}`));

      const ul = createEl("ul", "cert-col-list");
      v.promises.forEach((p) => {
        ul.appendChild(createEl("li", "", p.text || "(약속 자리)"));
      });
      col.appendChild(ul);
      grid.appendChild(col);
    });
  }

  // ===== 자필 서명 패드 =====
  let signatureBound = false;
  function setupSignaturePad() {
    const canvas = $("signatureCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const placeholder = $("signPlaceholder");

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.clientX;
      const clientY = e.clientY;
      return {
        x: ((clientX - rect.left) / rect.width) * canvas.width,
        y: ((clientY - rect.top) / rect.height) * canvas.height,
      };
    }

    if (!signatureBound) {
      signatureBound = true;
      canvas.addEventListener("pointerdown", (e) => {
        state.isDrawing = true;
        canvas.setPointerCapture(e.pointerId);
        const pos = getPos(e);
        ctx.strokeStyle = "#38003C";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
      });

      canvas.addEventListener("pointermove", (e) => {
        if (!state.isDrawing) return;
        const pos = getPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        if (!state.hasSignature) {
          state.hasSignature = true;
          placeholder.classList.add("is-hidden");
        }
      });

      const stop = () => {
        state.isDrawing = false;
      };
      canvas.addEventListener("pointerup", stop);
      canvas.addEventListener("pointercancel", stop);
      canvas.addEventListener("pointerleave", stop);
    }
  }

  function clearSignature() {
    const canvas = $("signatureCanvas");
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    state.hasSignature = false;
    $("signPlaceholder").classList.remove("is-hidden");
  }

  // ===== PNG 내려받기 (순수 Canvas 2D API · 1920x1080 16:9) =====
  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text).split(/\s+/);
    let line = "";
    let lines = [];
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + "…";
    }
    lines.forEach((l, idx) => ctx.fillText(l, x, y + idx * lineHeight));
    return lines.length;
  }

  async function downloadCertificatePng() {
    const nameInput = $("studentNameInput");
    const studentName = nameInput.value.trim();

    if (!studentName) {
      showToast("선수 이름을 먼저 입력해 주세요!");
      nameInput.focus();
      return;
    }
    if (!state.hasSignature) {
      showToast("서명 칸에 자필 서명을 해 주세요!");
      return;
    }

    if (document.fonts && document.fonts.ready) {
      try {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
      } catch (_err) {
        // 폰트 대기 실패 시 기본 폰트로 진행
      }
    }

    const canvas = $("exportCanvas");
    const ctx = canvas.getContext("2d");
    const W = 1920;
    const H = 1080;

    // 1. 나무 클립보드 바탕
    const woodGrad = ctx.createLinearGradient(0, 0, W, H);
    woodGrad.addColorStop(0, "#b8703b");
    woodGrad.addColorStop(0.5, "#9f5a2b");
    woodGrad.addColorStop(1, "#7e441d");
    ctx.fillStyle = woodGrad;
    ctx.fillRect(0, 0, W, H);

    // 나무 결
    ctx.strokeStyle = "rgba(255, 224, 185, 0.08)";
    ctx.lineWidth = 4;
    for (let y = 0; y < H; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y + 18);
      ctx.stroke();
    }

    // 2. 크림색 줄 공책 상장 종이
    const px = 64;
    const py = 56;
    const pw = W - 128;
    const ph = H - 112;

    ctx.save();
    ctx.shadowColor = "rgba(25, 10, 0, 0.35)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, px, py, pw, ph, 24);
    ctx.fillStyle = "#fffef9";
    ctx.fill();
    ctx.restore();

    // 테두리(초록 + 민트 이중)
    drawRoundedRect(ctx, px, py, pw, ph, 24);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#096338";
    ctx.stroke();

    drawRoundedRect(ctx, px + 14, py + 14, pw - 28, ph - 28, 16);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#2af598";
    ctx.stroke();

    // 모서리 마스킹 테이프
    const drawTape = (tx, ty, angle, color) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.fillRect(-70, -18, 140, 36);
      ctx.restore();
    };
    drawTape(px + 20, py + 18, -0.55, "rgba(154,224,184,0.82)");
    drawTape(px + pw - 20, py + 18, 0.55, "rgba(209,179,222,0.82)");
    drawTape(px + 20, py + ph - 18, 0.55, "rgba(242,234,185,0.82)");
    drawTape(px + pw - 20, py + ph - 18, -0.55, "rgba(154,224,184,0.82)");

    // 3. 상단 리그 헤더 바
    const hx = px + 44;
    const hy = py + 44;
    const hw = pw - 88;
    const hh = 152;
    const headGrad = ctx.createLinearGradient(hx, hy, hx + hw, hy);
    headGrad.addColorStop(0, "#38003c");
    headGrad.addColorStop(0.65, "#4f1358");
    headGrad.addColorStop(1, "#096338");
    drawRoundedRect(ctx, hx, hy, hw, hh, 16);
    ctx.fillStyle = headGrad;
    ctx.fill();

    // 교표 자리 (또는 이미지)
    const emblemImg = await loadImageSafe(CONTENT.emblem?.src);
    const ex = hx + 76;
    const ey = hy + hh / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, 48, 0, Math.PI * 2);
    ctx.fillStyle = emblemImg ? "#ffffff" : "#d9dce0";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = emblemImg ? "#2af598" : "#9da4ad";
    if (!emblemImg) ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.restore();

    if (emblemImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, ey, 44, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(emblemImg, ex - 44, ey - 44, 88, 88);
      ctx.restore();
    } else {
      ctx.fillStyle = "#4d535c";
      ctx.font = '24px "Do Hyeon", "Malgun Gothic", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CONTENT.emblem?.label || "교표", ex, ey);
    }

    // 헤더 제목
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#2af598";
    ctx.font = '700 24px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.certificate.kicker, hx + 146, hy + 56);

    ctx.fillStyle = "#ffffff";
    ctx.font = '56px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.certificate.title, hx + 146, hy + 118);

    // 모은 배지 5개 (오른쪽)
    const badgeImgs = await Promise.all(VALUES.map((v) => loadImageSafe(v.badge?.src)));
    VALUES.forEach((v, i) => {
      const bx = hx + hw - 430 + i * 82;
      const by = hy + 28;
      const bw = 72;
      const bh = 72;
      const earned = state.earnedIds.has(v.id);
      ctx.save();
      if (!earned) ctx.filter = "grayscale(100%)";

      if (badgeImgs[i]) {
        ctx.drawImage(badgeImgs[i], bx, by, bw, bh);
      } else {
        drawRoundedRect(ctx, bx, by, bw, bh, 12);
        ctx.fillStyle = earned ? "#ffffff" : "#d9dce0";
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = earned ? v.color : "#9da4ad";
        if (!earned) ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.fillStyle = earned ? v.color : "#4d535c";
        ctx.font = '18px "Do Hyeon", "Malgun Gothic", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(v.shortName, bx + bw / 2, by + bh / 2);
      }
      ctx.restore();
    });

    // 배지 줄 아래 AI 제작 표시
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#d9dde4";
    ctx.font = '600 16px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText("배지 그림: 생성형 AI로 제작", hx + hw - 30, hy + 108);

    // 4. 다짐 문구
    ctx.fillStyle = "#38003c";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 34px "Gaegu", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.certificate.motto, W / 2, hy + hh + 56);

    // 5. 약속 15개 (5열 × 3개)
    const gx = hx;
    const gy = hy + hh + 104;
    const gap = 18;
    const colW = (hw - gap * 4) / 5;
    const colH = 445;

    VALUES.forEach((v, idx) => {
      const cx = gx + idx * (colW + gap);
      drawRoundedRect(ctx, cx, gy, colW, colH, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#d5ccb7";
      ctx.stroke();

      // 열 제목
      ctx.save();
      drawRoundedRect(ctx, cx, gy, colW, 60, 12);
      ctx.fillStyle = v.color;
      ctx.fill();
      ctx.fillRect(cx, gy + 42, colW, 18);
      ctx.restore();

      ctx.fillStyle = "#ffffff";
      ctx.font = '30px "Do Hyeon", "Malgun Gothic", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${v.order}. ${v.name}`, cx + colW / 2, gy + 31);

      // 약속 3개
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      v.promises.forEach((p, pIdx) => {
        const ty = gy + 88 + pIdx * 116;
        ctx.fillStyle = "#0e8a4f";
        ctx.font = '28px "Do Hyeon", "Malgun Gothic", sans-serif';
        ctx.fillText("✓", cx + 18, ty);

        ctx.fillStyle = "#221c29";
        ctx.font = '700 23px "Gaegu", "Malgun Gothic", sans-serif';
        wrapCanvasText(ctx, p.text || "(약속 자리)", cx + 48, ty + 2, colW - 64, 27, 4);
      });
    });

    // 6. 하단 날짜 · 이름 · 자필 서명
    const sy = gy + colH + 34;
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "#c9beaa";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, sy);
    ctx.lineTo(hx + hw, sy);
    ctx.stroke();
    ctx.setLineDash([]);

    const fy = sy + 24;
    // 날짜
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#38003c";
    ctx.font = '24px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText("약속 날짜", hx + 12, fy);
    ctx.fillStyle = "#221c29";
    ctx.font = '700 44px "Gaegu", "Malgun Gothic", sans-serif';
    ctx.fillText(getKoreanToday(), hx + 12, fy + 48);

    // 이름
    ctx.fillStyle = "#38003c";
    ctx.font = '24px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText("선수 이름", hx + 460, fy);
    drawRoundedRect(ctx, hx + 460, fy + 38, 420, 86, 12);
    ctx.fillStyle = "#fffdf5";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#b8b09c";
    ctx.stroke();
    ctx.fillStyle = "#221c29";
    ctx.font = '700 46px "Gaegu", "Malgun Gothic", sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillText(studentName, hx + 486, fy + 82);

    // 서명
    ctx.textBaseline = "top";
    ctx.fillStyle = "#38003c";
    ctx.font = '24px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText("자필 서명", hx + 930, fy);
    drawRoundedRect(ctx, hx + 930, fy + 38, hw - 930, 108, 12);
    ctx.fillStyle = "#fffdf5";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#b8b09c";
    ctx.stroke();

    const sigCanvas = $("signatureCanvas");
    ctx.drawImage(sigCanvas, hx + 940, fy + 42, hw - 950, 100);

    // 출처 표기
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#6e6577";
    ctx.font = '600 18px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.sourceNotice, px + pw - 28, py + ph - 18);

    // PNG 다운로드 트리거
    const link = document.createElement("a");
    link.download = CONTENT.certificate.downloadFileName || "AI에듀테크_활용약속_다짐서.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("다짐서 PNG를 내려받았어요!");
  }

  // ===== 전체 초기화 =====
  function resetAll() {
    state.earnedIds.clear();
    VALUES.forEach((v) => {
      state.checkedPromises[v.id] = v.promises.map(() => false);
      state.missionAnswered[v.id] = null;
    });
    const nameInput = $("studentNameInput");
    if (nameInput) nameInput.value = "";
    clearSignature();
    renderStartScreen();
    showScreen("start");
    showToast("처음 상태로 깨끗하게 초기화했어요.");
  }

  // ===== 이벤트 연결 =====
  function bindEvents() {
    $("btnGoHome").addEventListener("click", () => {
      renderStartScreen();
      showScreen("start");
    });

    $("btnStart").addEventListener("click", () => {
      renderHub();
      showScreen("hub");
    });

    $("btnHubToStart").addEventListener("click", () => {
      renderStartScreen();
      showScreen("start");
    });

    $("btnComicBack").addEventListener("click", () => {
      clearComicTimer();
      if (state.comicReturnTo === "gallery") {
        openComicsGallery();
      } else {
        moveStep(-1);
      }
    });

    const btnOpenComics = $("btnOpenComics");
    if (btnOpenComics) {
      btnOpenComics.addEventListener("click", openComicsGallery);
    }
    const btnComicsBack = $("btnComicsBack");
    if (btnComicsBack) {
      btnComicsBack.addEventListener("click", () => {
        renderStartScreen();
        showScreen("start");
      });
    }

    const btnOpenMissions = $("btnOpenMissions");
    if (btnOpenMissions) {
      btnOpenMissions.addEventListener("click", openMissionsGallery);
    }
    const btnMissionsBack = $("btnMissionsBack");
    if (btnMissionsBack) {
      btnMissionsBack.addEventListener("click", () => {
        renderStartScreen();
        showScreen("start");
      });
    }

    $("btnExplainBack").addEventListener("click", () => moveStep(-1));
    $("btnExplainNext").addEventListener("click", () => moveStep(1));

    $("btnMissionBack").addEventListener("click", () => {
      if (state.missionReturnTo === "gallery") {
        openMissionsGallery();
      } else {
        moveStep(-1);
      }
    });
    $("btnMissionNext").addEventListener("click", () => {
      const value = getValue(state.currentValueId);
      if (!isMissionComplete(value)) {
        showToast("미션을 먼저 완료해 주세요!");
        return;
      }
      moveStep(1);
    });

    $("btnPledgeBack").addEventListener("click", () => moveStep(-1));
    $("btnGetBadge").addEventListener("click", () => {
      const value = getValue(state.currentValueId);
      const allDone = state.checkedPromises[value.id].every(Boolean);
      if (!allDone) return;
      awardBadge(value);
    });

    $("btnBadgeNext").addEventListener("click", () => {
      if (state.earnedIds.size === VALUES.length) {
        openCertificate();
      } else {
        renderHub();
        showScreen("hub");
      }
    });

    $("btnCertBack").addEventListener("click", () => {
      if (state.certSampleMode) {
        state.certSampleMode = false;
        renderStartScreen();
        showScreen("start");
      } else {
        renderHub();
        showScreen("hub");
      }
    });

    const btnOpenCertSample = $("btnOpenCertSample");
    if (btnOpenCertSample) {
      btnOpenCertSample.addEventListener("click", openCertificateSample);
    }
    const btnCertStartChallenge = $("btnCertStartChallenge");
    if (btnCertStartChallenge) {
      btnCertStartChallenge.addEventListener("click", () => {
        state.certSampleMode = false;
        renderHub();
        showScreen("hub");
      });
    }

    $("btnClearSign").addEventListener("click", clearSignature);
    $("btnDownloadPng").addEventListener("click", downloadCertificatePng);
    $("btnResetAll").addEventListener("click", resetAll);

    // 스티커 인쇄 화면
    $("btnOpenStickers").addEventListener("click", openStickersScreen);
    $("btnStickersBack").addEventListener("click", () => {
      renderStartScreen();
      showScreen("start");
    });
    $("tabNameTag").addEventListener("click", () => switchStickerTab("nametag"));
    $("tabCheckSheet").addEventListener("click", () => switchStickerTab("sheet"));
    $("btnPrintStickers").addEventListener("click", printStickers);
    $("btnSaveStickersPng").addEventListener("click", downloadBothStickersPng);
  }

  // ===== 인쇄용 스티커 2종 =====
  function openStickersScreen() {
    renderStickersPreview();
    renderPrintRoot();
    switchStickerTab("nametag");
    showScreen("stickers");
  }

  function switchStickerTab(tab) {
    const isName = tab === "nametag";
    $("tabNameTag").classList.toggle("is-active", isName);
    $("tabNameTag").setAttribute("aria-selected", String(isName));
    $("tabCheckSheet").classList.toggle("is-active", !isName);
    $("tabCheckSheet").setAttribute("aria-selected", String(!isName));
    $("panelNameTag").classList.toggle("is-active", isName);
    $("panelCheckSheet").classList.toggle("is-active", !isName);
  }

  function renderStickersPreview() {
    // 1. 디벗 부착용 이름표 미리보기
    const nt = $("nametagPreview");
    nt.innerHTML = "";

    const topRow = createEl("div", "nt-top-row");
    const brand = createEl("div", "nt-brand");
    if (CONTENT.emblem?.src) {
      const em = document.createElement("img");
      em.className = "nt-emblem";
      em.src = CONTENT.emblem.src;
      em.alt = CONTENT.emblem.alt || CONTENT.schoolName;
      brand.appendChild(em);
    }
    const sw = createEl("div", "nt-school-wrap");
    sw.appendChild(createEl("span", "nt-school", CONTENT.schoolName));
    sw.appendChild(createEl("span", "nt-title", CONTENT.appTitle));
    brand.appendChild(sw);

    const blank = createEl("div", "nt-blank", "__학년 __반 __번 이름______");
    topRow.appendChild(brand);
    topRow.appendChild(blank);

    const badgesRow = createEl("div", "nt-badges-row");
    VALUES.forEach((v) => {
      const item = createEl("div", "nt-badge-item");
      const img = document.createElement("img");
      img.src = v.badge.src;
      img.alt = v.name;
      item.appendChild(img);
      item.appendChild(createEl("span", "nt-badge-name", v.name));
      badgesRow.appendChild(item);
    });

    nt.appendChild(topRow);
    nt.appendChild(badgesRow);

    // 2. 실천 점검용 스티커 A4 시트 (5x6 = 30개)
    const sheet = $("checkSheetPreview");
    sheet.innerHTML = "";
    const grid = createEl("div", "a4-badges-grid");
    for (let r = 0; r < 6; r++) {
      VALUES.forEach((v) => {
        const img = document.createElement("img");
        img.src = v.badge.src;
        img.alt = v.name;
        grid.appendChild(img);
      });
    }
    sheet.appendChild(grid);
    sheet.appendChild(createEl("p", "a4-sheet-caption", "배지 그림: 생성형 AI로 제작"));
  }

  function renderPrintRoot() {
    const root = $("printRoot");
    root.innerHTML = "";

    // 페이지 1: 디벗 부착용 이름표
    const page1 = createEl("div", "print-page");
    const pnt = createEl("div", "print-nametag");
    const pTop = createEl("div", "print-nt-top");
    const pBrand = createEl("div", "print-nt-brand");
    if (CONTENT.emblem?.src) {
      const em = document.createElement("img");
      em.src = CONTENT.emblem.src;
      em.alt = CONTENT.schoolName;
      pBrand.appendChild(em);
    }
    const pText = createEl("div");
    pText.appendChild(createEl("div", "print-nt-school", CONTENT.schoolName));
    pText.appendChild(createEl("div", "print-nt-title", CONTENT.appTitle));
    pBrand.appendChild(pText);
    pTop.appendChild(pBrand);
    pTop.appendChild(createEl("div", "print-nt-blank", "__학년 __반 __번 이름______"));

    const pBadges = createEl("div", "print-nt-badges");
    VALUES.forEach((v) => {
      const item = createEl("div", "print-nt-badge-item");
      const img = document.createElement("img");
      img.src = v.badge.src;
      img.alt = v.name;
      item.appendChild(img);
      item.appendChild(createEl("span", "", v.name));
      pBadges.appendChild(item);
    });

    pnt.appendChild(pTop);
    pnt.appendChild(pBadges);
    page1.appendChild(pnt);
    page1.appendChild(createEl("p", "print-caption", "배지 그림: 생성형 AI로 제작"));

    // 페이지 2: 실천 점검용 스티커 A4 한 장 (5x6 = 30개)
    const page2 = createEl("div", "print-page");
    const pSheet = createEl("div", "print-sheet");
    const pGrid = createEl("div", "print-sheet-grid");
    for (let r = 0; r < 6; r++) {
      VALUES.forEach((v) => {
        const img = document.createElement("img");
        img.src = v.badge.src;
        img.alt = v.name;
        pGrid.appendChild(img);
      });
    }
    pSheet.appendChild(pGrid);
    pSheet.appendChild(createEl("p", "print-caption", "배지 그림: 생성형 AI로 제작"));
    page2.appendChild(pSheet);

    root.appendChild(page1);
    root.appendChild(page2);
  }

  function printStickers() {
    renderPrintRoot();
    window.print();
  }

  async function waitFontsSafe() {
    if (document.fonts && document.fonts.ready) {
      try {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
      } catch (_err) {
        // 기본 폰트로 계속 진행
      }
    }
  }

  function triggerDataUrlDownload(dataUrl, filename) {
    const link = document.createElement("a");
    link.download = filename;
    link.href = dataUrl;
    link.click();
  }

  async function renderNameTagPng() {
    await waitFontsSafe();
    const canvas = document.createElement("canvas");
    const W = 1800;
    const H = 680;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 흰 바탕 + 점선 절취 테두리
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 36);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#8b939e";
    ctx.setLineDash([14, 10]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 상단 키컬러 띠
    const stripeGrad = ctx.createLinearGradient(24, 0, W - 24, 0);
    stripeGrad.addColorStop(0, "#1DB96E");
    stripeGrad.addColorStop(0.25, "#8B5CF6");
    stripeGrad.addColorStop(0.5, "#38BDF8");
    stripeGrad.addColorStop(0.75, "#FF7A59");
    stripeGrad.addColorStop(1, "#F5B700");
    ctx.save();
    drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 36);
    ctx.clip();
    ctx.fillStyle = stripeGrad;
    ctx.fillRect(24, 24, W - 48, 22);
    ctx.restore();

    // 위 줄: 교표 · 학교명 · 약속 이름 · 손글씨 빈칸
    const emblemImg = await loadImageSafe(CONTENT.emblem?.src);
    if (emblemImg) {
      ctx.drawImage(emblemImg, 84, 92, 118, 118);
    }

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#096338";
    ctx.font = '56px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.schoolName, 224, 98);

    ctx.fillStyle = "#38003c";
    ctx.font = '40px "Do Hyeon", "Malgun Gothic", sans-serif';
    ctx.fillText(CONTENT.appTitle, 224, 162);

    // 빈칸 박스
    drawRoundedRect(ctx, 900, 102, 816, 102, 18);
    ctx.fillStyle = "#f8faf8";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#cbd5d0";
    ctx.stroke();

    ctx.fillStyle = "#221c29";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 44px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText("__학년 __반 __번 이름______", 900 + 408, 154);

    // 구분선
    ctx.strokeStyle = "#e2e8e4";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(84, 248);
    ctx.lineTo(W - 84, 248);
    ctx.stroke();

    // 아래 줄: 배지 5개 + 가치 이름
    const badgeImgs = await Promise.all(VALUES.map((v) => loadImageSafe(v.badge?.src)));
    const slotW = (W - 168) / 5;
    VALUES.forEach((v, i) => {
      const cx = 84 + slotW * i + slotW / 2;
      const bSize = 216;
      if (badgeImgs[i]) {
        ctx.drawImage(badgeImgs[i], cx - bSize / 2, 276, bSize, bSize);
      }
      ctx.fillStyle = "#221c29";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = '44px "Do Hyeon", "Malgun Gothic", sans-serif';
      ctx.fillText(v.name, cx, 506);
    });

    // 맨 아래 AI 표시
    ctx.fillStyle = "#5c636e";
    ctx.font = '600 24px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("배지 그림: 생성형 AI로 제작", W - 76, H - 46);

    return canvas.toDataURL("image/png");
  }

  async function renderCheckSheetPng() {
    await waitFontsSafe();
    const canvas = document.createElement("canvas");
    const W = 1488; // A4 세로 비율 (210:297)
    const H = 2105;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 흰 칼선이 잘 보이도록 연한 회색 한 가지 색
    ctx.fillStyle = "#e6e8ec";
    ctx.fillRect(0, 0, W, H);

    const badgeImgs = await Promise.all(VALUES.map((v) => loadImageSafe(v.badge?.src)));
    const cols = 5;
    const rows = 6;
    const padX = 56;
    const padTop = 64;
    const padBottom = 110;
    const cellW = (W - padX * 2) / cols;
    const cellH = (H - padTop - padBottom) / rows;
    const bSize = Math.min(cellW, cellH) * 0.9;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!badgeImgs[c]) continue;
        const cx = padX + c * cellW + cellW / 2;
        const cy = padTop + r * cellH + cellH / 2;
        ctx.drawImage(badgeImgs[c], cx - bSize / 2, cy - bSize / 2, bSize, bSize);
      }
    }

    // 시트 맨 아래 작은 회색 글씨
    ctx.fillStyle = "#5c636e";
    ctx.font = '600 28px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("배지 그림: 생성형 AI로 제작", W / 2, H - 38);

    return canvas.toDataURL("image/png");
  }

  async function downloadBothStickersPng() {
    showToast("스티커 PNG 2종을 만들고 있어요...");
    const tagUrl = await renderNameTagPng();
    triggerDataUrlDownload(tagUrl, `${CONTENT.schoolName}_디벗부착용_이름표.png`);

    const sheetUrl = await renderCheckSheetPng();
    setTimeout(() => {
      triggerDataUrlDownload(sheetUrl, `${CONTENT.schoolName}_실천점검용_스티커_A4.png`);
      showToast("스티커 PNG 2종을 모두 내려받았어요!");
    }, 350);
  }

  // ===== 초기화 =====
  function init() {
    document.title = `${CONTENT.schoolName} ${CONTENT.appTitle}`;
    bindEvents();
    renderStartScreen();
    renderScoreboard();
  }

  init();
})();
