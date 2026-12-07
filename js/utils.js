/**
 * Вспомогательные функции: работа с датами, форматирование, экранирование.
 * Работают без сборщика и внешних зависимостей.
 */
window.HT = (function () {
  'use strict';

  var WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  var WEEKDAYS_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  var MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function startOfDay(date) {
    var d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function addDays(date, amount) {
    var d = new Date(date);
    d.setDate(d.getDate() + amount);
    return d;
  }

  /** Локальная дата в формате YYYY-MM-DD (без сдвигов UTC). */
  function dateKey(date) {
    var d = new Date(date);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseKey(key) {
    var parts = String(key).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function isValidKey(key) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(key));
  }

  /** Массив дат: последние count дней, заканчивая end (включительно), по возрастанию. */
  function lastDays(count, end) {
    var base = startOfDay(end || new Date());
    var out = [];
    for (var i = count - 1; i >= 0; i--) {
      out.push(addDays(base, -i));
    }
    return out;
  }

  function formatFullDate(date) {
    var d = new Date(date);
    return WEEKDAYS_FULL[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_GEN[d.getMonth()];
  }

  function formatShortDate(date) {
    var d = new Date(date);
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()];
  }

  function weekdayShort(date) {
    return WEEKDAYS_SHORT[new Date(date).getDay()];
  }

  function weekdayFull(date) {
    return WEEKDAYS_FULL[new Date(date).getDay()];
  }

  function plural(n, forms) {
    var abs = Math.abs(n) % 100;
    var last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }

  function greeting(hour) {
    if (hour < 5) return 'Доброй ночи';
    if (hour < 12) return 'Доброе утро';
    if (hour < 18) return 'Добрый день';
    return 'Добрый вечер';
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      switch (ch) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        default: return '&#39;';
      }
    });
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  return {
    startOfDay: startOfDay,
    addDays: addDays,
    dateKey: dateKey,
    parseKey: parseKey,
    isValidKey: isValidKey,
    lastDays: lastDays,
    formatFullDate: formatFullDate,
    formatShortDate: formatShortDate,
    weekdayShort: weekdayShort,
    weekdayFull: weekdayFull,
    plural: plural,
    greeting: greeting,
    capitalize: capitalize,
    escapeHtml: escapeHtml,
    clamp: clamp
  };
})();
