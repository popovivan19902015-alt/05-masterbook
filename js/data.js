/**
 * MasterBook — демонстрационные данные (учебная версия).
 * Часовой пояс салона: Asia/Qyzylorda (UTC+5).
 */
window.MASTERBOOK_DATA = {
  timezone: "Asia/Qyzylorda",
  storageKey: "masterbook-bookings-v1",

  /** График по умолчанию и шаг сетки слотов (минуты). */
  scheduleDefaults: {
    workStart: "09:00",
    workEnd: "20:00",
    slotStepMinutes: 30,
    /** Перерыв после окончания услуги перед следующей записью. */
    bufferMinutes: 10,
  },

  services: [
    {
      id: "svc-manicure",
      name: "Маникюр классический",
      durationMinutes: 60,
      priceDemo: 4500,
      description: "Обработка ногтей и покрытие базой (демо).",
    },
    {
      id: "svc-gel",
      name: "Покрытие гель-лак",
      durationMinutes: 90,
      priceDemo: 7000,
      description: "Маникюр с цветным покрытием (демо).",
    },
    {
      id: "svc-brows",
      name: "Оформление бровей",
      durationMinutes: 30,
      priceDemo: 3000,
      description: "Коррекция и окрашивание (демо).",
    },
    {
      id: "svc-complex",
      name: "Комплекс: маникюр + брови",
      durationMinutes: 120,
      priceDemo: 9500,
      description: "Длинная услуга для проверки занятых интервалов (демо).",
    },
  ],

  masters: [
    {
      id: "mst-aira",
      name: "Айра Н.",
      specialty: "Маникюр и покрытие",
      serviceIds: ["svc-manicure", "svc-gel", "svc-complex"],
      /** Дни недели 0=вс … 6=сб; пустой массив = выходной каждый день не указан. */
      workDays: [1, 2, 3, 4, 5],
      workStart: "09:00",
      workEnd: "20:00",
    },
    {
      id: "mst-dana",
      name: "Дана К.",
      specialty: "Брови и маникюр",
      serviceIds: ["svc-manicure", "svc-brows", "svc-complex"],
      workDays: [2, 3, 4, 5, 6],
      workStart: "10:00",
      workEnd: "19:00",
    },
    {
      id: "mst-erik",
      name: "Ерик С.",
      specialty: "Все услуги",
      serviceIds: [
        "svc-manicure",
        "svc-gel",
        "svc-brows",
        "svc-complex",
      ],
      workDays: [0, 1, 3, 5, 6],
      workStart: "09:00",
      workEnd: "18:00",
    },
  ],

  /**
   * Демонстрационные занятые интервалы.
   * date — календарная дата YYYY-MM-DD в Asia/Qyzylorda.
   * start/end — локальное время салона HH:MM.
   * Имена клиентов вымышленные.
   */
  demoBusy: [
    {
      id: "demo-1",
      masterId: "mst-aira",
      date: null,
      offsetDays: 0,
      start: "10:00",
      end: "11:00",
      clientName: "Клиент Демо-1",
    },
    {
      id: "demo-2",
      masterId: "mst-aira",
      date: null,
      offsetDays: 0,
      start: "14:00",
      end: "15:30",
      clientName: "Клиент Демо-2",
    },
    {
      id: "demo-3",
      masterId: "mst-aira",
      date: null,
      offsetDays: 1,
      start: "11:00",
      end: "12:00",
      clientName: "Клиент Демо-3",
    },
    {
      id: "demo-4",
      masterId: "mst-dana",
      date: null,
      offsetDays: 0,
      start: "12:00",
      end: "13:00",
      clientName: "Клиент Демо-4",
    },
    {
      id: "demo-5",
      masterId: "mst-dana",
      date: null,
      offsetDays: 2,
      start: "15:00",
      end: "17:00",
      clientName: "Клиент Демо-5",
    },
    {
      id: "demo-6",
      masterId: "mst-erik",
      date: null,
      offsetDays: 0,
      start: "09:00",
      end: "11:00",
      clientName: "Клиент Демо-6",
    },
    {
      id: "demo-7",
      masterId: "mst-erik",
      date: null,
      offsetDays: 3,
      start: "13:00",
      end: "14:30",
      clientName: "Клиент Демо-7",
    },
  ],
};
