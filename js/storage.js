/**
 * Хранилище привычек.
 * Данные лежат в localStorage под ключом habit-tracker.v1.
 * Модуль не зависит от DOM: только состояние, CRUD и подписки.
 */
window.HabitStore = (function () {
  'use strict';

  var STORAGE_KEY = 'habit-tracker.v1';
  var VERSION = 1;
  var COLORS = ['green', 'teal', 'blue', 'violet', 'amber', 'rose'];
  var EMOJIS = [
    '💧', '🏃', '📚', '🧘', '🥗', '😴', '💪', '🎯', '✍️', '🎨',
    '🎸', '🌿', '🧠', '☀️', '🦷', '🧹', '💰', '📵', '🚭', '🌙'
  ];

  var state = null;
  var listeners = new Set();
  var storageEnabled = true;
  var errorHandler = null;
  var storageWarningShown = false;

  /* ---------- служебное ---------- */

  function notifyError(message) {
    if (typeof errorHandler === 'function') {
      errorHandler(message);
    } else {
      // Резервный вариант, если UI ещё не подключился.
      console.warn(message);
    }
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'h-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function readRaw() {
    if (!storageEnabled) return null;
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      storageEnabled = false;
      notifyError('Браузер запретил доступ к localStorage. Изменения сохранятся только до перезагрузки страницы.');
      return null;
    }
  }

  function writeRaw() {
    if (!storageEnabled) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      if (!storageWarningShown) {
        storageWarningShown = true;
        notifyError('Не удалось сохранить данные в браузере: возможно, закончилось место или хранилище отключено.');
      }
      return false;
    }
  }

  function normalizeHistory(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (key) {
      if (window.HT.isValidKey(key) && raw[key]) {
        out[key] = 1;
      }
    });
    return out;
  }

  function normalizeEmoji(raw) {
    if (typeof raw !== 'string') return '🎯';
    var chars = Array.from(raw.trim());
    if (!chars.length) return '🎯';
    return chars.slice(0, 4).join('');
  }

  function normalizeHabit(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : '';
    if (!name) return null;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
      name: name,
      description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 160) : '',
      emoji: normalizeEmoji(raw.emoji),
      color: COLORS.indexOf(raw.color) !== -1 ? raw.color : 'green',
      createdAt: window.HT.isValidKey(raw.createdAt) ? raw.createdAt : window.HT.dateKey(new Date()),
      history: normalizeHistory(raw.history)
    };
  }

  function normalizeState(raw) {
    var habits = [];
    if (raw && Array.isArray(raw.habits)) {
      raw.habits.forEach(function (item) {
        var habit = normalizeHabit(item);
        if (habit) habits.push(habit);
      });
    }
    var seen = Object.create(null);
    habits.forEach(function (habit) {
      while (seen[habit.id]) {
        habit.id = uid();
      }
      seen[habit.id] = true;
    });
    return {
      version: VERSION,
      habits: habits,
      settings: {
        theme: raw && raw.settings && raw.settings.theme === 'dark' ? 'dark' : 'light'
      }
    };
  }

  function demoHabits() {
    var now = new Date();
    var createdAt = window.HT.dateKey(window.HT.addDays(now, -24));
    var todayKey = window.HT.dateKey(now);
    var templates = [
      { name: 'Пить воду', description: '8 стаканов воды в день', emoji: '💧', color: 'teal', rate: 0.86 },
      { name: 'Утренняя пробежка', description: '20 минут лёгкого бега', emoji: '🏃', color: 'green', rate: 0.55 },
      { name: 'Читать перед сном', description: '20 страниц книги', emoji: '📚', color: 'violet', rate: 0.72 },
      { name: 'Медитация', description: '10 минут дыхательной практики', emoji: '🧘', color: 'amber', rate: 0.48 },
      { name: 'Сон до 23:00', description: 'Без экрана за час до сна', emoji: '🌙', color: 'blue', rate: 0.62 }
    ];

    // Детерминированный генератор, чтобы демо-история выглядела одинаково при первом запуске.
    var seed = 20261206;
    function random() {
      seed = (seed + 0x6D2B79F5) >>> 0;
      var t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    return templates.map(function (template, index) {
      var history = {};
      for (var offset = 20; offset >= 0; offset--) {
        var key = window.HT.dateKey(window.HT.addDays(now, -offset));
        if (random() < template.rate) {
          history[key] = 1;
        }
      }
      // Первая привычка сегодня точно выполнена — главный экран сразу показывает прогресс.
      if (index === 0) {
        history[todayKey] = 1;
      }
      return {
        id: uid(),
        name: template.name,
        description: template.description,
        emoji: template.emoji,
        color: template.color,
        createdAt: createdAt,
        history: history
      };
    });
  }

  function notify() {
    listeners.forEach(function (listener) {
      try {
        listener();
      } catch (err) {
        console.error('Ошибка подписчика хранилища:', err);
      }
    });
  }

  function commit() {
    writeRaw();
    notify();
  }

  function findHabit(id) {
    for (var i = 0; i < state.habits.length; i++) {
      if (state.habits[i].id === id) return state.habits[i];
    }
    return null;
  }

  /* ---------- публичные методы ---------- */

  function init() {
    var raw = readRaw();
    if (raw === null) {
      state = { version: VERSION, habits: demoHabits(), settings: { theme: 'light' } };
      writeRaw();
      return state;
    }
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.warn('Повреждённые данные в localStorage — загружены примеры привычек.');
      state = { version: VERSION, habits: demoHabits(), settings: { theme: 'light' } };
      writeRaw();
      return state;
    }
    state = normalizeState(parsed);
    return state;
  }

  function getHabits() {
    if (!state) init();
    return state.habits;
  }

  function getTheme() {
    if (!state) init();
    return state.settings.theme;
  }

  function setTheme(theme) {
    if (!state) init();
    state.settings.theme = theme === 'dark' ? 'dark' : 'light';
    commit();
  }

  function addHabit(data) {
    if (!state) init();
    var habit = normalizeHabit({
      id: uid(),
      name: data && data.name,
      description: data && data.description,
      emoji: data && data.emoji,
      color: data && data.color,
      createdAt: window.HT.dateKey(new Date()),
      history: {}
    });
    if (!habit) return null;
    state.habits.push(habit);
    commit();
    return habit;
  }

  function updateHabit(id, data) {
    if (!state) init();
    var habit = findHabit(id);
    if (!habit) return null;
    var updated = normalizeHabit({
      id: habit.id,
      name: data && typeof data.name === 'string' ? data.name : habit.name,
      description: data && typeof data.description === 'string' ? data.description : habit.description,
      emoji: data && data.emoji ? data.emoji : habit.emoji,
      color: data && data.color ? data.color : habit.color,
      createdAt: habit.createdAt,
      history: habit.history
    });
    if (!updated) return null;
    habit.name = updated.name;
    habit.description = updated.description;
    habit.emoji = updated.emoji;
    habit.color = updated.color;
    commit();
    return habit;
  }

  function deleteHabit(id) {
    if (!state) init();
    var before = state.habits.length;
    state.habits = state.habits.filter(function (habit) {
      return habit.id !== id;
    });
    if (state.habits.length === before) return false;
    commit();
    return true;
  }

  /**
   * Переключает отметку привычки на указанную дату.
   * Возвращает новое состояние (true — выполнено) или null, если действие невозможно.
   */
  function toggleHabit(id, key) {
    if (!state) init();
    var habit = findHabit(id);
    var todayKey = window.HT.dateKey(new Date());
    if (!habit || !window.HT.isValidKey(key) || key > todayKey) return null;
    var next = !habit.history[key];
    if (next) {
      habit.history[key] = 1;
    } else {
      delete habit.history[key];
    }
    commit();
    return next;
  }

  function addDemoHabits() {
    if (!state) init();
    var fresh = demoHabits();
    state.habits = state.habits.concat(fresh);
    commit();
  }

  function resetProgress() {
    if (!state) init();
    state.habits.forEach(function (habit) {
      habit.history = {};
    });
    commit();
  }

  function resetAll() {
    if (!state) init();
    state.habits = [];
    commit();
  }

  function exportData() {
    if (!state) init();
    return JSON.stringify(state, null, 2);
  }

  /** Синхронизация из другой вкладки без перезаписи хранилища. */
  function refresh() {
    var raw = readRaw();
    if (raw === null) return false;
    try {
      state = normalizeState(JSON.parse(raw));
    } catch (err) {
      return false;
    }
    notify();
    return true;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  function setOnError(handler) {
    errorHandler = handler;
  }

  return {
    init: init,
    getHabits: getHabits,
    getTheme: getTheme,
    setTheme: setTheme,
    addHabit: addHabit,
    updateHabit: updateHabit,
    deleteHabit: deleteHabit,
    toggleHabit: toggleHabit,
    addDemoHabits: addDemoHabits,
    resetProgress: resetProgress,
    resetAll: resetAll,
    exportData: exportData,
    refresh: refresh,
    subscribe: subscribe,
    setOnError: setOnError,
    COLORS: COLORS,
    EMOJIS: EMOJIS,
    STORAGE_KEY: STORAGE_KEY
  };
})();
