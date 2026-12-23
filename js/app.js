(() => {
  "use strict";

  const DATA = window.MASTERBOOK_DATA;
  if (!DATA) {
    console.error("MASTERBOOK_DATA не загружен");
    return;
  }

  const TZ = DATA.timezone || "Asia/Qyzylorda";
  const WEEKDAYS_RU = [
    "воскресенье",
    "понедельник",
    "вторник",
    "среда",
    "четверг",
    "пятница",
    "суббота",
  ];
  const MONTHS_RU = [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ];

  const state = {
    step: 1,
    serviceId: null,
    masterId: null,
    dateKey: null,
    slotStart: null,
    slots: [],
    loadingSlots: false,
  };

  const els = {
    panels: {
      1: document.getElementById("step-service"),
      2: document.getElementById("step-master"),
      3: document.getElementById("step-date"),
      4: document.getElementById("step-time"),
      5: document.getElementById("step-confirm"),
    },
    success: document.getElementById("step-success"),
    steps: document.querySelectorAll("[data-step-indicator]"),
    serviceList: document.getElementById("service-list"),
    masterList: document.getElementById("master-list"),
    masterEmpty: document.getElementById("master-empty"),
    dateList: document.getElementById("date-list"),
    tzNow: document.getElementById("tz-now"),
    slotList: document.getElementById("slot-list"),
    slotsStatus: document.getElementById("slots-status"),
    slotHint: document.getElementById("slot-hint"),
    timeLead: document.getElementById("time-lead"),
    summary: document.getElementById("booking-summary"),
    successSummary: document.getElementById("success-summary"),
    form: document.getElementById("booking-form"),
    name: document.getElementById("client-name"),
    phone: document.getElementById("client-phone"),
    comment: document.getElementById("client-comment"),
    errorName: document.getElementById("error-name"),
    errorPhone: document.getElementById("error-phone"),
    formError: document.getElementById("form-error"),
    btnToMaster: document.getElementById("btn-to-master"),
    btnToDate: document.getElementById("btn-to-date"),
    btnToTime: document.getElementById("btn-to-time"),
    btnToConfirm: document.getElementById("btn-to-confirm"),
    btnBackService: document.getElementById("btn-back-service"),
    btnBackMaster: document.getElementById("btn-back-master"),
    btnBackDate: document.getElementById("btn-back-date"),
    btnBackTime: document.getElementById("btn-back-time"),
    btnNew: document.getElementById("btn-new-booking"),
  };

  /* ---------- время / часовой пояс ---------- */

  function partsInTz(date = new Date(), timeZone = TZ) {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    });
    const map = {};
    for (const p of fmt.formatToParts(date)) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return map;
  }

  function dateKeyFromParts(p) {
    return `${p.year}-${p.month}-${p.day}`;
  }

  function nowInSalon() {
    const p = partsInTz(new Date());
    return {
      dateKey: dateKeyFromParts(p),
      minutes: Number(p.hour) * 60 + Number(p.minute),
      parts: p,
    };
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    return { y, m, d };
  }

  function weekdayIndexForDateKey(dateKey) {
    // Полдень UTC+5 ≈ 07:00 UTC — стабильный weekday для календарной даты салона.
    const { y, m, d } = parseDateKey(dateKey);
    const noonApprox = new Date(Date.UTC(y, m - 1, d, 7, 0, 0));
    const weekdayName = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      weekday: "short",
    }).format(noonApprox);
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return map[weekdayName];
  }

  function addDaysToDateKey(dateKey, days) {
    const { y, m, d } = parseDateKey(dateKey);
    const utc = new Date(Date.UTC(y, m - 1, d + days, 7, 0, 0));
    const p = partsInTz(utc);
    return dateKeyFromParts(p);
  }

  function compareDateKeys(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  function formatDateRu(dateKey) {
    const { y, m, d } = parseDateKey(dateKey);
    const wd = weekdayIndexForDateKey(dateKey);
    return {
      weekday: WEEKDAYS_RU[wd],
      dayLine: `${d} ${MONTHS_RU[m - 1]} ${y}`,
      short: `${d} ${MONTHS_RU[m - 1]}`,
    };
  }

  function minutesFromHHMM(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  }

  function hhmmFromMinutes(total) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  /* ---------- пересечение интервалов ---------- */

  /**
   * Два полуинтервала [aStart, aEnd) и [bStart, bEnd) пересекаются,
   * если aStart < bEnd && bStart < aEnd (минуты от полуночи).
   * Буфер после существующей записи расширяет её конец.
   */
  function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
  }

  function overlapsWithBuffer(candidateStart, candidateEnd, busyStart, busyEnd, bufferMinutes) {
    const busyEndWithBuffer = busyEnd + bufferMinutes;
    return intervalsOverlap(candidateStart, candidateEnd, busyStart, busyEndWithBuffer);
  }

  /* ---------- хранение ---------- */

  function loadSavedBookings() {
    try {
      const raw = localStorage.getItem(DATA.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveBooking(booking) {
    const list = loadSavedBookings();
    list.push(booking);
    localStorage.setItem(DATA.storageKey, JSON.stringify(list));
  }

  function resolveDemoBusy() {
    const today = nowInSalon().dateKey;
    return DATA.demoBusy.map((item) => {
      const date =
        item.date ||
        addDaysToDateKey(today, Number.isFinite(item.offsetDays) ? item.offsetDays : 0);
      return {
        id: item.id,
        masterId: item.masterId,
        date,
        start: item.start,
        end: item.end,
        source: "demo",
        clientName: item.clientName || "Демо",
      };
    });
  }

  function getBusyIntervals(masterId, dateKey) {
    const demo = resolveDemoBusy().filter(
      (b) => b.masterId === masterId && b.date === dateKey
    );
    const saved = loadSavedBookings().filter(
      (b) => b.masterId === masterId && b.date === dateKey
    );
    return [...demo, ...saved].map((b) => ({
      start: minutesFromHHMM(b.start),
      end: minutesFromHHMM(b.end),
      source: b.source || "saved",
      id: b.id,
    }));
  }

  /* ---------- слоты ---------- */

  function getService(id) {
    return DATA.services.find((s) => s.id === id) || null;
  }

  function getMaster(id) {
    return DATA.masters.find((m) => m.id === id) || null;
  }

  function mastersForService(serviceId) {
    return DATA.masters.filter((m) => m.serviceIds.includes(serviceId));
  }

  function isMasterWorkingOn(master, dateKey) {
    const wd = weekdayIndexForDateKey(dateKey);
    return master.workDays.includes(wd);
  }

  function buildDayOptions() {
    const today = nowInSalon().dateKey;
    const days = [];
    for (let i = 0; i < 14; i += 1) {
      const key = addDaysToDateKey(today, i);
      const past = compareDateKeys(key, today) < 0;
      days.push({
        dateKey: key,
        offset: i,
        past,
        ...formatDateRu(key),
      });
    }
    return days;
  }

  /**
   * Генерация слотов:
   * start ∈ [workStart … workEnd - duration], шаг slotStepMinutes.
   * Слот «занят», если пересекается с занятым интервалом (с буфером).
   * Слот «прошёл», если дата = сегодня и start < сейчас.
   */
  function generateSlots(service, master, dateKey) {
    const defaults = DATA.scheduleDefaults;
    const duration = service.durationMinutes;
    const step = defaults.slotStepMinutes;
    const buffer = defaults.bufferMinutes;
    const workStart = minutesFromHHMM(master.workStart || defaults.workStart);
    const workEnd = minutesFromHHMM(master.workEnd || defaults.workEnd);
    const now = nowInSalon();
    const isToday = dateKey === now.dateKey;
    const busy = getBusyIntervals(master.id, dateKey);

    if (!isMasterWorkingOn(master, dateKey)) {
      return { slots: [], reason: "offday" };
    }

    const slots = [];
    for (let start = workStart; start + duration <= workEnd; start += step) {
      const end = start + duration;
      let status = "free";
      let reason = "";

      if (isToday && start < now.minutes) {
        status = "past";
        reason = "Это время уже прошло (Asia/Qyzylorda).";
      } else {
        const hit = busy.find((b) =>
          overlapsWithBuffer(start, end, b.start, b.end, buffer)
        );
        if (hit) {
          status = "busy";
          reason =
            hit.source === "demo"
              ? "Интервал занят демонстрационной записью."
              : "Интервал пересекается с уже сохранённой записью.";
        }
      }

      slots.push({
        start,
        end,
        startLabel: hhmmFromMinutes(start),
        endLabel: hhmmFromMinutes(end),
        status,
        reason,
      });
    }

    return { slots, reason: slots.length ? null : "empty" };
  }

  function selectedSlotStillValid() {
    if (state.slotStart == null) return false;
    const slot = state.slots.find((s) => s.start === state.slotStart);
    return Boolean(slot && slot.status === "free");
  }

  function maybeResetSlot(reasonText) {
    if (state.slotStart == null) return;
    if (!selectedSlotStillValid()) {
      state.slotStart = null;
      if (reasonText && els.slotHint) {
        els.slotHint.hidden = false;
        els.slotHint.textContent = reasonText;
      }
    }
  }

  /* ---------- валидация ---------- */

  function validateName(value) {
    const v = String(value || "").trim();
    if (!v) return "Укажите имя.";
    if (v.length < 2) return "Имя должно содержать не менее 2 символов.";
    return "";
  }

  function validatePhone(value) {
    const raw = String(value || "").trim();
    if (!raw) return "Укажите телефон.";
    const digits = raw.replace(/\D/g, "");
    // Разумный формат: 10–11 цифр (KZ/RU), допускается +7 / 8 / локальный.
    if (digits.length < 10 || digits.length > 11) {
      return "Введите телефон из 10–11 цифр, например +7 700 123 45 67.";
    }
    if (!/^[+0-9()\s-]+$/.test(raw)) {
      return "Телефон содержит недопустимые символы.";
    }
    return "";
  }

  /* ---------- UI ---------- */

  function setStep(step) {
    state.step = step;
    Object.entries(els.panels).forEach(([key, panel]) => {
      if (!panel) return;
      panel.hidden = Number(key) !== step;
    });
    if (els.success) els.success.hidden = true;

    els.steps.forEach((node) => {
      const n = Number(node.getAttribute("data-step-indicator"));
      node.classList.toggle("is-active", n === step);
      node.classList.toggle("is-done", n < step);
    });

    const focusTitle = document.querySelector(
      `[data-panel="${step}"] h2`
    );
    if (focusTitle) focusTitle.focus?.();
  }

  function showSuccess(booking) {
    Object.values(els.panels).forEach((p) => {
      if (p) p.hidden = true;
    });
    els.steps.forEach((node) => {
      node.classList.remove("is-active");
      node.classList.add("is-done");
    });
    els.success.hidden = false;
    els.successSummary.innerHTML = summaryHtml(booking, true);
    els.success.focus?.();
  }

  function moneyDemo(amount) {
    return `${amount.toLocaleString("ru-RU")} ₸`;
  }

  function renderServices() {
    els.serviceList.innerHTML = "";
    DATA.services.forEach((svc) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-card";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(state.serviceId === svc.id));
      if (state.serviceId === svc.id) btn.classList.add("is-selected");
      btn.innerHTML = `
        <p class="title">${escapeHtml(svc.name)}</p>
        <p class="meta">${escapeHtml(svc.description)}</p>
        <p class="meta">Длительность: <strong>${svc.durationMinutes} мин</strong></p>
        <div class="price">
          ${moneyDemo(svc.priceDemo)}
          <span class="badge-demo">учебная цена</span>
        </div>
      `;
      btn.addEventListener("click", () => selectService(svc.id));
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectService(svc.id);
        }
      });
      els.serviceList.appendChild(btn);
    });
    els.btnToMaster.disabled = !state.serviceId;
  }

  function selectService(id) {
    const prev = state.serviceId;
    state.serviceId = id;
    if (prev && prev !== id) {
      const master = getMaster(state.masterId);
      if (master && !master.serviceIds.includes(id)) {
        state.masterId = null;
        state.dateKey = null;
      }
      state.slotStart = null;
    }
    renderServices();
    renderMasters();
  }

  function renderMasters() {
    const list = mastersForService(state.serviceId);
    els.masterList.innerHTML = "";
    els.masterEmpty.hidden = list.length > 0;

    list.forEach((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-card";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(state.masterId === m.id));
      if (state.masterId === m.id) btn.classList.add("is-selected");
      const days = m.workDays
        .slice()
        .sort((a, b) => a - b)
        .map((d) => WEEKDAYS_RU[d].slice(0, 2))
        .join(", ");
      btn.innerHTML = `
        <p class="title">${escapeHtml(m.name)}</p>
        <p class="meta">${escapeHtml(m.specialty)}</p>
        <p class="meta">График: ${escapeHtml(m.workStart)}–${escapeHtml(m.workEnd)} · ${escapeHtml(days)}</p>
      `;
      btn.addEventListener("click", () => selectMaster(m.id));
      els.masterList.appendChild(btn);
    });

    if (state.masterId && !list.some((m) => m.id === state.masterId)) {
      state.masterId = null;
      state.slotStart = null;
    }
    els.btnToDate.disabled = !state.masterId;
  }

  function selectMaster(id) {
    if (state.masterId !== id) {
      state.slotStart = null;
    }
    state.masterId = id;
    renderMasters();
    renderDates();
  }

  function renderDates() {
    const master = getMaster(state.masterId);
    const days = buildDayOptions();
    const now = nowInSalon();
    els.tzNow.textContent = `Сейчас в салоне: ${now.parts.day}.${now.parts.month}.${now.parts.year}, ${now.parts.hour}:${now.parts.minute} (${TZ})`;

    els.dateList.innerHTML = "";
    days.forEach((day) => {
      const working = master ? isMasterWorkingOn(master, day.dateKey) : true;
      const disabled = day.past || !working;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "date-card";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(state.dateKey === day.dateKey));
      if (state.dateKey === day.dateKey) btn.classList.add("is-selected");
      if (day.past) btn.classList.add("is-disabled");
      if (!working) btn.classList.add("is-off");
      btn.disabled = disabled;
      btn.title = day.past
        ? "Прошедшая дата недоступна"
        : !working
          ? "Выходной у выбранного мастера"
          : day.dayLine;
      btn.innerHTML = `
        <span class="weekday">${escapeHtml(day.weekday)}</span>
        <span class="dayline">${escapeHtml(day.short)}</span>
        <span class="weekday">${day.past ? "прошло" : !working ? "выходной" : day.offset === 0 ? "сегодня" : ""}</span>
      `;
      if (!disabled) {
        btn.addEventListener("click", () => selectDate(day.dateKey));
      }
      els.dateList.appendChild(btn);
    });

    if (state.dateKey) {
      const stillOk = days.some(
        (d) => d.dateKey === state.dateKey && !d.past && master && isMasterWorkingOn(master, d.dateKey)
      );
      if (!stillOk) {
        state.dateKey = null;
        state.slotStart = null;
      }
    }
    els.btnToTime.disabled = !state.dateKey;
  }

  function selectDate(dateKey) {
    if (state.dateKey !== dateKey) {
      state.slotStart = null;
    }
    state.dateKey = dateKey;
    renderDates();
  }

  function renderSlots() {
    const service = getService(state.serviceId);
    const master = getMaster(state.masterId);
    if (!service || !master || !state.dateKey) return;

    els.slotHint.hidden = true;
    els.slotsStatus.hidden = false;
    els.slotsStatus.innerHTML =
      '<span class="spinner" aria-hidden="true"></span> Загрузка расписания…';
    els.slotList.hidden = true;
    state.loadingSlots = true;
    els.btnToConfirm.disabled = true;

    // Короткая задержка — учебное состояние загрузки.
    window.setTimeout(() => {
      const result = generateSlots(service, master, state.dateKey);
      state.slots = result.slots;
      state.loadingSlots = false;

      const buffer = DATA.scheduleDefaults.bufferMinutes;
      els.timeLead.textContent = `${master.name} · ${formatDateRu(state.dateKey).dayLine} · услуга ${service.durationMinutes} мин · перерыв ${buffer} мин`;

      maybeResetSlot(
        "Выбранное время сброшено: слот больше недоступен после смены услуги, мастера или даты."
      );

      if (!result.slots.length) {
        els.slotsStatus.hidden = false;
        els.slotsStatus.textContent =
          result.reason === "offday"
            ? "В этот день мастер не работает. Выберите другую дату."
            : "Нет подходящих интервалов: услуга не умещается в график.";
        els.slotList.hidden = true;
        els.btnToConfirm.disabled = true;
        return;
      }

      const freeCount = result.slots.filter((s) => s.status === "free").length;
      els.slotsStatus.hidden = false;
      els.slotsStatus.textContent =
        freeCount === 0
          ? "Свободных слотов нет — все интервалы заняты или уже прошли."
          : `Доступно свободных слотов: ${freeCount}`;

      els.slotList.hidden = false;
      els.slotList.innerHTML = "";

      result.slots.forEach((slot) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `slot-btn is-${slot.status}`;
        btn.setAttribute("role", "radio");
        const selected = state.slotStart === slot.start && slot.status === "free";
        if (selected) btn.classList.add("is-selected");
        btn.setAttribute("aria-checked", String(selected));
        btn.setAttribute(
          "aria-label",
          `${slot.startLabel}, ${
            slot.status === "free"
              ? "свободно"
              : slot.status === "busy"
                ? "занято"
                : "прошло"
          }`
        );
        btn.textContent = slot.startLabel;
        btn.title =
          slot.status === "free"
            ? `Свободно · до ${slot.endLabel}`
            : slot.reason || slot.status;
        btn.setAttribute("aria-disabled", String(slot.status !== "free"));

        btn.addEventListener("click", () => {
          if (slot.status !== "free") {
            els.slotHint.hidden = false;
            els.slotHint.textContent =
              slot.reason ||
              (slot.status === "busy"
                ? "Слот занят и недоступен для выбора."
                : "Слот уже в прошлом и недоступен.");
            return;
          }
          state.slotStart = slot.start;
          els.slotHint.hidden = true;
          renderSlotsStaticHighlight();
          els.btnToConfirm.disabled = false;
        });
        btn.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          btn.click();
        });
        els.slotList.appendChild(btn);
      });

      els.btnToConfirm.disabled = !selectedSlotStillValid();
    }, 280);
  }

  function renderSlotsStaticHighlight() {
    const buttons = els.slotList.querySelectorAll(".slot-btn");
    buttons.forEach((btn) => {
      const label = btn.textContent.trim();
      const slot = state.slots.find((s) => s.startLabel === label);
      if (!slot) return;
      const selected = state.slotStart === slot.start && slot.status === "free";
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-checked", String(selected));
    });
  }

  function summaryHtml(booking, withContacts = false) {
    const dateRu = formatDateRu(booking.date);
    const rows = [
      ["Услуга", booking.serviceName],
      ["Длительность", `${booking.durationMinutes} мин`],
      ["Мастер", booking.masterName],
      ["Дата", `${dateRu.weekday}, ${dateRu.dayLine}`],
      ["Время", `${booking.start} – ${booking.end}`],
      ["Стоимость", `${moneyDemo(booking.priceDemo)} (учебная)`],
    ];
    if (withContacts) {
      rows.push(["Имя", booking.clientName]);
      rows.push(["Телефон", booking.clientPhone]);
      if (booking.comment) rows.push(["Комментарий", booking.comment]);
      rows.push(["Код записи", booking.id]);
    }
    return `<dl>${rows
      .map(
        ([k, v]) =>
          `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd></div>`
      )
      .join("")}</dl>`;
  }

  function renderSummary() {
    const service = getService(state.serviceId);
    const master = getMaster(state.masterId);
    const slot = state.slots.find((s) => s.start === state.slotStart);
    if (!service || !master || !slot) {
      els.summary.innerHTML = "<p>Не хватает данных для сводки.</p>";
      return;
    }
    els.summary.innerHTML = summaryHtml({
      serviceName: service.name,
      durationMinutes: service.durationMinutes,
      masterName: master.name,
      date: state.dateKey,
      start: slot.startLabel,
      end: slot.endLabel,
      priceDemo: service.priceDemo,
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildBookingPayload() {
    const service = getService(state.serviceId);
    const master = getMaster(state.masterId);
    const slot = state.slots.find((s) => s.start === state.slotStart);
    return {
      id: `mb-${Date.now()}`,
      createdAt: new Date().toISOString(),
      timezone: TZ,
      serviceId: service.id,
      serviceName: service.name,
      durationMinutes: service.durationMinutes,
      priceDemo: service.priceDemo,
      masterId: master.id,
      masterName: master.name,
      date: state.dateKey,
      start: slot.startLabel,
      end: slot.endLabel,
      clientName: els.name.value.trim(),
      clientPhone: els.phone.value.trim(),
      comment: els.comment.value.trim(),
      source: "saved",
    };
  }

  function resetFlow() {
    state.step = 1;
    state.serviceId = null;
    state.masterId = null;
    state.dateKey = null;
    state.slotStart = null;
    state.slots = [];
    els.form.reset();
    els.errorName.textContent = "";
    els.errorPhone.textContent = "";
    els.formError.hidden = true;
    els.name.closest(".field").classList.remove("is-invalid");
    els.phone.closest(".field").classList.remove("is-invalid");
    renderServices();
    setStep(1);
  }

  /* ---------- события ---------- */

  function wireEvents() {
    els.btnToMaster.addEventListener("click", () => {
      if (!state.serviceId) return;
      renderMasters();
      setStep(2);
    });
    els.btnBackService.addEventListener("click", () => setStep(1));

    els.btnToDate.addEventListener("click", () => {
      if (!state.masterId) return;
      renderDates();
      setStep(3);
    });
    els.btnBackMaster.addEventListener("click", () => setStep(2));

    els.btnToTime.addEventListener("click", () => {
      if (!state.dateKey) return;
      setStep(4);
      renderSlots();
    });
    els.btnBackDate.addEventListener("click", () => setStep(3));

    els.btnToConfirm.addEventListener("click", () => {
      if (!selectedSlotStillValid()) {
        els.slotHint.hidden = false;
        els.slotHint.textContent =
          "Выберите свободный слот. Занятые и прошедшие недоступны.";
        return;
      }
      // Повторная проверка пересечения перед подтверждением.
      const service = getService(state.serviceId);
      const master = getMaster(state.masterId);
      const regen = generateSlots(service, master, state.dateKey);
      state.slots = regen.slots;
      if (!selectedSlotStillValid()) {
        state.slotStart = null;
        renderSlots();
        els.slotHint.hidden = false;
        els.slotHint.textContent =
          "Слот стал недоступен. Выберите другое время.";
        return;
      }
      renderSummary();
      setStep(5);
    });
    els.btnBackTime.addEventListener("click", () => {
      setStep(4);
      renderSlots();
    });

    els.form.addEventListener("submit", (e) => {
      e.preventDefault();
      els.formError.hidden = true;

      const nameErr = validateName(els.name.value);
      const phoneErr = validatePhone(els.phone.value);
      els.errorName.textContent = nameErr;
      els.errorPhone.textContent = phoneErr;
      els.name.closest(".field").classList.toggle("is-invalid", Boolean(nameErr));
      els.phone.closest(".field").classList.toggle("is-invalid", Boolean(phoneErr));
      if (nameErr || phoneErr) return;

      if (!selectedSlotStillValid()) {
        els.formError.hidden = false;
        els.formError.textContent =
          "Выбранное время больше недоступно. Вернитесь и выберите другой слот.";
        return;
      }

      // Финальная проверка пересечения с учётом только что сохранённых.
      const service = getService(state.serviceId);
      const master = getMaster(state.masterId);
      const slot = state.slots.find((s) => s.start === state.slotStart);
      const buffer = DATA.scheduleDefaults.bufferMinutes;
      const busy = getBusyIntervals(master.id, state.dateKey);
      const conflict = busy.some((b) =>
        overlapsWithBuffer(slot.start, slot.end, b.start, b.end, buffer)
      );
      if (conflict) {
        els.formError.hidden = false;
        els.formError.textContent =
          "Интервал пересекается с существующей записью. Выберите другое время.";
        return;
      }

      const booking = buildBookingPayload();
      saveBooking(booking);
      showSuccess(booking);
    });

    els.btnNew.addEventListener("click", resetFlow);
  }

  /* ---------- экспорт для автопроверок (Node / консоль) ---------- */

  window.MasterBookCore = {
    TZ,
    intervalsOverlap,
    overlapsWithBuffer,
    minutesFromHHMM,
    hhmmFromMinutes,
    generateSlots,
    getBusyIntervals,
    validateName,
    validatePhone,
    nowInSalon,
    buildDayOptions,
    addDaysToDateKey,
    weekdayIndexForDateKey,
    compareDateKeys,
    resolveDemoBusy,
  };

  /* ---------- старт ---------- */

  renderServices();
  wireEvents();
  setStep(1);
})();
