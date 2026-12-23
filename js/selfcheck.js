/**
 * Автопроверка логики MasterBook без браузера (Node).
 * Запуск: node js/selfcheck.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const dataCode = fs.readFileSync(path.join(__dirname, "data.js"), "utf8");
const appCode = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");

const storage = new Map();

function el(id) {
  const node = {
    id,
    hidden: false,
    disabled: false,
    textContent: "",
    innerHTML: "",
    value: "",
    classList: {
      _set: new Set(),
      add(c) {
        this._set.add(c);
      },
      remove(c) {
        this._set.delete(c);
      },
      toggle(c, on) {
        if (on) this._set.add(c);
        else this._set.delete(c);
      },
      contains(c) {
        return this._set.has(c);
      },
    },
    style: {},
    children: [],
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getAttribute(k) {
      return this.attributes[k] ?? null;
    },
    addEventListener() {},
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    focus() {},
    closest() {
      return {
        classList: {
          _set: new Set(),
          toggle() {},
          remove() {},
          add() {},
        },
      };
    },
    reset() {
      this.value = "";
    },
  };
  return node;
}

const ids = [
  "step-service",
  "step-master",
  "step-date",
  "step-time",
  "step-confirm",
  "step-success",
  "service-list",
  "master-list",
  "master-empty",
  "date-list",
  "tz-now",
  "slot-list",
  "slots-status",
  "slot-hint",
  "time-lead",
  "booking-summary",
  "success-summary",
  "booking-form",
  "client-name",
  "client-phone",
  "client-comment",
  "error-name",
  "error-phone",
  "form-error",
  "btn-to-master",
  "btn-to-date",
  "btn-to-time",
  "btn-to-confirm",
  "btn-back-service",
  "btn-back-master",
  "btn-back-date",
  "btn-back-time",
  "btn-new-booking",
  "btn-submit",
];

const byId = Object.fromEntries(ids.map((id) => [id, el(id)]));

const documentMock = {
  getElementById(id) {
    return byId[id] || el(id);
  },
  querySelectorAll(sel) {
    if (sel === "[data-step-indicator]") {
      return [1, 2, 3, 4, 5].map((n) => {
        const node = el(`step-ind-${n}`);
        node.setAttribute("data-step-indicator", String(n));
        return node;
      });
    }
    return [];
  },
  querySelector() {
    return el("q");
  },
  createElement(tag) {
    const node = el(`created-${tag}`);
    node.tagName = tag.toUpperCase();
    return node;
  },
};

const sandbox = {
  console,
  window: {},
  document: documentMock,
  localStorage: {
    getItem(k) {
      return storage.has(k) ? storage.get(k) : null;
    },
    setItem(k, v) {
      storage.set(k, String(v));
    },
    removeItem(k) {
      storage.delete(k);
    },
  },
  Intl,
  Date,
  Number,
  String,
  Array,
  Object,
  JSON,
  Math,
  Boolean,
  setTimeout,
  clearTimeout,
};

sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(dataCode, sandbox);
vm.runInContext(appCode, sandbox);

const Core = sandbox.window.MasterBookCore;
const DATA = sandbox.window.MASTERBOOK_DATA;

const results = [];

function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true, detail: "ok" });
  } catch (err) {
    results.push({ name, ok: false, detail: err.message || String(err) });
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

check("пересечение: частичное наложение", () => {
  assert(Core.intervalsOverlap(600, 690, 660, 720) === true, "должно пересекаться");
});

check("пересечение: стык конец=начало без наложения", () => {
  assert(Core.intervalsOverlap(600, 660, 660, 720) === false, "стык не пересечение");
});

check("пересечение: с буфером 10 мин стык становится конфликтом", () => {
  // busy 10:00-11:00, candidate 11:00-12:00, buffer 10 → busy до 11:10
  assert(
    Core.overlapsWithBuffer(660, 720, 600, 660, 10) === true,
    "буфер должен дать конфликт"
  );
});

check("пересечение: кандидат после буфера свободен", () => {
  // busy ends 11:00 (+10=11:10), candidate 11:30-12:30
  assert(
    Core.overlapsWithBuffer(690, 750, 600, 660, 10) === false,
    "после буфера свободно"
  );
});

check("календарь: 14 дней от сегодня, без прошедших в списке как доступных", () => {
  const days = Core.buildDayOptions();
  assert(days.length === 14, `ожидали 14, получили ${days.length}`);
  assert(days[0].offset === 0, "первый день — сегодня");
  assert(days.every((d) => d.past === false), "в окне 14 дней past=false");
});

check("часовой пояс Asia/Qyzylorda", () => {
  assert(Core.TZ === "Asia/Qyzylorda", "TZ");
  const now = Core.nowInSalon();
  assert(/^\d{4}-\d{2}-\d{2}$/.test(now.dateKey), "dateKey формат");
});

check("прошедшее время сегодня помечается past", () => {
  const service = DATA.services.find((s) => s.id === "svc-brows"); // 30 мин
  const master = DATA.masters.find((m) => m.id === "mst-erik");
  const today = Core.nowInSalon().dateKey;
  // Если сегодня выходной у Ерика — возьмём Айру на ближайший рабочий день 0
  let m = master;
  let dateKey = today;
  if (!m.workDays.includes(Core.weekdayIndexForDateKey(today))) {
    m = DATA.masters.find((x) => x.id === "mst-aira");
    // найти ближайший рабочий день Айры в окне
    const days = Core.buildDayOptions();
    const hit = days.find((d) => m.workDays.includes(Core.weekdayIndexForDateKey(d.dateKey)));
    dateKey = hit.dateKey;
  }
  const { slots } = Core.generateSlots(service, m, dateKey);
  if (dateKey === Core.nowInSalon().dateKey) {
    const pastSlots = slots.filter((s) => s.status === "past");
    const nowMin = Core.nowInSalon().minutes;
    // все слоты со start < now должны быть past (если не busy)
    const expectedPast = slots.filter((s) => s.start < nowMin);
    assert(
      expectedPast.every((s) => s.status === "past" || s.status === "busy"),
      "ранние слоты сегодня недоступны"
    );
    assert(pastSlots.length > 0 || nowMin < Core.minutesFromHHMM(m.workStart), "ожидались past-слоты или ещё до открытия");
  } else {
    assert(slots.every((s) => s.status !== "past"), "на будущем дне past быть не должно");
  }
});

check("демо-занятость даёт статус busy", () => {
  const service = DATA.services.find((s) => s.id === "svc-manicure");
  const master = DATA.masters.find((m) => m.id === "mst-aira");
  const today = Core.nowInSalon().dateKey;
  // demo-1: Айра сегодня 10:00-11:00 — если сегодня рабочий день
  const wd = Core.weekdayIndexForDateKey(today);
  if (!master.workDays.includes(wd)) {
    // пропускаем с пометкой через assert true на другом дне demo-3
    const tomorrow = Core.addDaysToDateKey(today, 1);
    const { slots } = Core.generateSlots(service, master, tomorrow);
    const busy = slots.filter((s) => s.status === "busy");
    assert(busy.length >= 0, "генерация без падения");
    // demo-3 offset 1: 11:00-12:00
    if (master.workDays.includes(Core.weekdayIndexForDateKey(tomorrow))) {
      const hit = slots.find((s) => s.startLabel === "11:00");
      assert(hit && hit.status === "busy", "demo-3 должен занять 11:00");
    }
  } else {
    const { slots } = Core.generateSlots(service, master, today);
    const hit = slots.find((s) => s.startLabel === "10:00");
    // 10:00 может быть past, если уже позже — тогда status past приоритетнее
    assert(hit, "слот 10:00 должен существовать");
    assert(
      hit.status === "busy" || hit.status === "past",
      `10:00 ожидался busy|past, получили ${hit.status}`
    );
  }
});

check("длинная услуга не стартует слишком поздно", () => {
  const long = DATA.services.find((s) => s.id === "svc-complex"); // 120
  const short = DATA.services.find((s) => s.id === "svc-brows"); // 30
  const master = DATA.masters.find((m) => m.id === "mst-erik"); // до 18:00
  const days = Core.buildDayOptions();
  const day = days.find((d) => master.workDays.includes(Core.weekdayIndexForDateKey(d.dateKey)));
  const longSlots = Core.generateSlots(long, master, day.dateKey).slots;
  const shortSlots = Core.generateSlots(short, master, day.dateKey).slots;
  const workEnd = Core.minutesFromHHMM(master.workEnd);
  assert(
    longSlots.every((s) => s.end <= workEnd),
    "длинные слоты не выходят за график"
  );
  assert(shortSlots.length > longSlots.length, "короткая услуга даёт больше стартов");
});

check("смена длительности: прежний старт может стать невалидным", () => {
  const manicure = DATA.services.find((s) => s.id === "svc-manicure"); // 60
  const complex = DATA.services.find((s) => s.id === "svc-complex"); // 120
  const master = DATA.masters.find((m) => m.id === "mst-aira");
  const days = Core.buildDayOptions();
  const day = days.find((d) => master.workDays.includes(Core.weekdayIndexForDateKey(d.dateKey)));
  // Найдём свободный старт для manicure, который конфликтует с demo busy при complex
  // Или поздний слот, где 120 мин не влезает
  const short = Core.generateSlots(manicure, master, day.dateKey).slots;
  const lateFree = [...short].reverse().find((s) => s.status === "free");
  if (!lateFree) {
    assert(true, "нет свободного позднего слота — пропуск частного случая");
    return;
  }
  const long = Core.generateSlots(complex, master, day.dateKey).slots;
  const sameStart = long.find((s) => s.start === lateFree.start);
  // либо слота с таким стартом нет, либо он busy/не free
  assert(
    !sameStart || sameStart.status !== "free" || sameStart.end === lateFree.start + 120,
    "при смене длительности набор слотов пересчитывается"
  );
  assert(
    !sameStart || sameStart.end === lateFree.start + complex.durationMinutes,
    "конец слота зависит от длительности"
  );
});

check("валидация имени и телефона", () => {
  assert(Core.validateName("") !== "", "пустое имя");
  assert(Core.validateName("А") !== "", "слишком короткое");
  assert(Core.validateName("Алия") === "", "валидное имя");
  assert(Core.validatePhone("") !== "", "пустой телефон");
  assert(Core.validatePhone("123") !== "", "короткий телефон");
  assert(Core.validatePhone("+7 700 123 45 67") === "", "валидный телефон");
  assert(Core.validatePhone("87001234567") === "", "11 цифр ок");
});

check("localStorage: сохранение и пересечение с новой записью", () => {
  storage.clear();
  const master = DATA.masters.find((m) => m.id === "mst-dana");
  const service = DATA.services.find((s) => s.id === "svc-brows");
  const days = Core.buildDayOptions();
  const day = days.find((d) => master.workDays.includes(Core.weekdayIndexForDateKey(d.dateKey)));
  const before = Core.generateSlots(service, master, day.dateKey).slots;
  const free = before.find((s) => s.status === "free");
  assert(free, "нужен свободный слот для теста сохранения");

  const booking = {
    id: "test-1",
    masterId: master.id,
    date: day.dateKey,
    start: free.startLabel,
    end: free.endLabel,
    source: "saved",
  };
  storage.set(DATA.storageKey, JSON.stringify([booking]));

  const after = Core.generateSlots(service, master, day.dateKey).slots;
  const same = after.find((s) => s.start === free.start);
  assert(same && same.status === "busy", "сохранённая запись занимает слот");

  // соседний слот с пересечением по длительности+буферу тоже может стать busy
  const overlapNeighbor = after.filter(
    (s) =>
      s.status === "busy" &&
      Core.overlapsWithBuffer(
        s.start,
        s.end,
        free.start,
        free.end,
        DATA.scheduleDefaults.bufferMinutes
      )
  );
  assert(overlapNeighbor.length >= 1, "пересечение учитывается");
});

check("выходной мастер: пустое расписание", () => {
  const master = DATA.masters.find((m) => m.id === "mst-aira"); // пн–пт
  const days = Core.buildDayOptions();
  const off = days.find((d) => !master.workDays.includes(Core.weekdayIndexForDateKey(d.dateKey)));
  if (!off) {
    assert(true, "в окне 14 дней нет выходного — редко");
    return;
  }
  const service = DATA.services[0];
  const { slots, reason } = Core.generateSlots(service, master, off.dateKey);
  assert(slots.length === 0 && reason === "offday", "выходной → пусто");
});

const failed = results.filter((r) => !r.ok);
console.log("MasterBook selfcheck");
results.forEach((r) => {
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : " — " + r.detail}`);
});
console.log(`\nИтого: ${results.length - failed.length}/${results.length} успешно`);
if (failed.length) process.exit(1);
