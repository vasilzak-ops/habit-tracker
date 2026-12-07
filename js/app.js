/**
 * Habit Tracker — интерфейс приложения.
 * Роутинг: #/today, #/habits, #/stats. Все данные — в HabitStore (localStorage).
 */
(function () {
  'use strict';

  var HT = window.HT;
  var HabitStore = window.HabitStore;

  var screenEl = document.getElementById('screen');
  var modalRoot = document.getElementById('modal-root');
  var toastRoot = document.getElementById('toast-root');
  var themeToggle = document.getElementById('theme-toggle');

  var editingId = null;
  var confirmCallback = null;
  var lastFocusedElement = null;
  var focusAfterRender = null;
  var filters = { query: '', status: 'all' };
  var currentDayKey = HT.dateKey(new Date());

  var COLOR_LABELS = {
    green: 'Зелёный',
    teal: 'Бирюзовый',
    blue: 'Синий',
    violet: 'Фиолетовый',
    amber: 'Янтарный',
    rose: 'Розовый'
  };

  var ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      ICONS[name] + '</svg>';
  }

  function esc(value) {
    return HT.escapeHtml(value);
  }

  function pluralDays(n) {
    return HT.plural(n, ['день', 'дня', 'дней']);
  }

  /* ---------- расчёты ---------- */

  function isDone(habit, key) {
    return Boolean(habit.history && habit.history[key]);
  }

  function currentStreak(habit) {
    var streak = 0;
    var cursor = HT.startOfDay(new Date());
    if (!isDone(habit, HT.dateKey(cursor))) {
      cursor = HT.addDays(cursor, -1);
    }
    for (var i = 0; i < 3660; i++) {
      var key = HT.dateKey(cursor);
      if (key < habit.createdAt || !isDone(habit, key)) break;
      streak++;
      cursor = HT.addDays(cursor, -1);
    }
    return streak;
  }

  function bestStreak(habit) {
    var keys = Object.keys(habit.history).filter(function (key) {
      return habit.history[key];
    }).sort();
    var best = 0;
    var run = 0;
    var prev = null;
    keys.forEach(function (key) {
      if (prev && HT.dateKey(HT.addDays(HT.parseKey(prev), 1)) === key) {
        run++;
      } else {
        run = 1;
      }
      if (run > best) best = run;
      prev = key;
    });
    return best;
  }

  function maxCurrentStreak(habits) {
    var best = 0;
    habits.forEach(function (habit) {
      var value = currentStreak(habit);
      if (value > best) best = value;
    });
    return best;
  }

  function weekStatsForHabit(habit, dates) {
    var active = dates.filter(function (date) {
      return HT.dateKey(date) >= habit.createdAt;
    });
    var done = active.filter(function (date) {
      return isDone(habit, HT.dateKey(date));
    }).length;
    return {
      done: done,
      total: active.length,
      percent: active.length ? Math.round((done / active.length) * 100) : 0
    };
  }

  function dayStats(habits, date) {
    var key = HT.dateKey(date);
    var active = habits.filter(function (habit) {
      return habit.createdAt <= key;
    });
    var done = active.filter(function (habit) {
      return isDone(habit, key);
    }).length;
    return {
      key: key,
      done: done,
      total: active.length,
      percent: active.length ? Math.round((done / active.length) * 100) : 0
    };
  }

  function overallWeekStats(habits, dates) {
    var done = 0;
    var total = 0;
    habits.forEach(function (habit) {
      var stats = weekStatsForHabit(habit, dates);
      done += stats.done;
      total += stats.total;
    });
    return {
      done: done,
      total: total,
      percent: total ? Math.round((done / total) * 100) : 0
    };
  }

  function findHabitById(id) {
    var habits = HabitStore.getHabits();
    for (var i = 0; i < habits.length; i++) {
      if (habits[i].id === id) return habits[i];
    }
    return null;
  }

  /* ---------- тема и оболочка ---------- */

  function routeFromHash() {
    var raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    return ['today', 'habits', 'stats'].indexOf(raw) !== -1 ? raw : 'today';
  }

  function applyTheme() {
    var theme = HabitStore.getTheme();
    document.documentElement.setAttribute('data-theme', theme);
    if (themeToggle) {
      themeToggle.innerHTML = theme === 'dark' ? icon('sun', 20) : icon('moon', 20);
      themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
      themeToggle.setAttribute('title', theme === 'dark' ? 'Светлая тема' : 'Тёмная тема');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0c1511' : '#f3f7f4');
  }

  function setActiveNav(route) {
    document.querySelectorAll('[data-nav]').forEach(function (link) {
      var active = link.getAttribute('data-nav') === route;
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function setDocumentTitle(route) {
    var titles = {
      today: 'Сегодня — Трекер привычек',
      habits: 'Мои привычки — Трекер привычек',
      stats: 'Статистика — Трекер привычек'
    };
    document.title = titles[route] || titles.today;
  }

  /* ---------- отрисовка ---------- */

  function render() {
    var route = routeFromHash();
    var now = new Date();
    currentDayKey = HT.dateKey(now);
    var habits = HabitStore.getHabits();

    applyTheme();
    setActiveNav(route);
    setDocumentTitle(route);

    if (route === 'habits') {
      screenEl.innerHTML = renderHabitsScreen(habits, now);
    } else if (route === 'stats') {
      screenEl.innerHTML = renderStatsScreen(habits, now);
    } else {
      screenEl.innerHTML = renderTodayScreen(habits, now);
    }

    if (route === 'habits') {
      applyFilters();
    }
    restoreFocusAfterRender();
  }

  function restoreFocusAfterRender() {
    if (!focusAfterRender) return;
    var target = null;
    var nodes = document.querySelectorAll('[data-action="' + focusAfterRender.action + '"]');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.getAttribute('data-id') === focusAfterRender.id &&
        (!focusAfterRender.date || node.getAttribute('data-date') === focusAfterRender.date)) {
        target = node;
        break;
      }
    }
    focusAfterRender = null;
    if (!target) return;
    try {
      target.focus({ preventScroll: true });
    } catch (err) {
      target.focus();
    }
  }

  /* ---------- экран «Сегодня» ---------- */

  function renderTodayScreen(habits, now) {
    var todayKey = HT.dateKey(now);
    var dates = HT.lastDays(7, now);
    var total = habits.length;
    var done = habits.filter(function (habit) {
      return isDone(habit, todayKey);
    }).length;
    var remaining = total - done;
    var percent = total ? Math.round((done / total) * 100) : 0;
    var bestCurrent = maxCurrentStreak(habits);
    var week = overallWeekStats(habits, dates);

    var motivation;
    if (!total) {
      motivation = 'Добавьте первую привычку — и начните с одного маленького шага.';
    } else if (done === total) {
      motivation = 'Все привычки на сегодня выполнены. Отличная работа, так держать!';
    } else if (done === 0) {
      motivation = 'Новый день — новый шанс. Отметьте первую привычку.';
    } else {
      motivation = 'Осталось ' + remaining + ' ' + pluralDays(remaining) + ' до полного дня.';
    }

    var ringRadius = 60;
    var circumference = 2 * Math.PI * ringRadius;
    var dashOffset = circumference - (circumference * percent) / 100;

    var html = '' +
      '<section class="hero" aria-labelledby="hero-title">' +
        '<div class="hero-text">' +
          '<p class="eyebrow">' + esc(HT.capitalize(HT.formatFullDate(now))) + '</p>' +
          '<h1 id="hero-title">' + esc(HT.greeting(now.getHours())) + '!</h1>' +
          '<p class="hero-sub">' + esc(motivation) + '</p>' +
          '<div class="hero-chips">' +
            '<span class="chip chip-accent">' + done + ' из ' + total + ' выполнено</span>' +
            (total ? '<span class="chip">' + week.percent + '% за неделю</span>' : '') +
            (bestCurrent > 0 ? '<span class="chip">🔥 серия: ' + bestCurrent + ' ' + pluralDays(bestCurrent) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="hero-progress">' +
          '<div class="progress-ring" role="img" aria-label="Выполнено ' + percent + '% привычек на сегодня">' +
            '<svg viewBox="0 0 140 140" aria-hidden="true">' +
              '<circle class="ring-track" cx="70" cy="70" r="' + ringRadius + '"></circle>' +
              '<circle class="ring-fill" cx="70" cy="70" r="' + ringRadius + '" ' +
                'style="stroke-dashoffset:' + dashOffset.toFixed(2) + '"></circle>' +
            '</svg>' +
            '<div class="ring-label"><strong>' + percent + '%</strong><span>сегодня</span></div>' +
          '</div>' +
          '<p class="hero-progress-note">' + (total ? done + ' из ' + total + ' привычек' : 'пока нет привычек') + '</p>' +
        '</div>' +
      '</section>';

    html += '' +
      '<div class="section-head">' +
        '<div>' +
          '<h2>Привычки на сегодня</h2>' +
          '<p>' + (total ? 'Отметьте то, что уже сделали — прогресс сохранится автоматически.' : 'Список пока пуст.') + '</p>' +
        '</div>' +
        '<a class="link-more" href="#/habits">Управление ' + icon('arrow', 16) + '</a>' +
      '</div>';

    if (!total) {
      html += emptyState(
        '🌱',
        'Пора завести первую привычку',
        'Начните с чего-то простого: стакан воды, 10 минут прогулки или страница книги. Отмечайте выполнение каждый день и следите за прогрессом.',
        'Добавить привычку'
      );
    } else {
      html += '<div class="habit-grid">' + habits.map(function (habit) {
        return renderHabitCard(habit, todayKey, dates);
      }).join('') + '</div>';

      html += '' +
        '<div class="section-head">' +
          '<div>' +
            '<h2>Последние 7 дней</h2>' +
            '<p>История выполнения по дням недели.</p>' +
          '</div>' +
          '<span class="badge-soft">' + week.done + ' из ' + week.total + ' отметок</span>' +
        '</div>' +
        '<div class="week-strip">' + dates.map(function (date) {
          var stats = dayStats(habits, date);
          var isToday = HT.dateKey(date) === todayKey;
          return '' +
            '<div class="day-tile' + (isToday ? ' is-today' : '') + (stats.percent === 100 ? ' is-complete' : '') + '" ' +
              'title="' + esc(HT.capitalize(HT.formatFullDate(date))) + ': ' + stats.done + ' из ' + stats.total + '">' +
              '<span class="day-name">' + HT.weekdayShort(date) + '</span>' +
              '<span class="day-num">' + date.getDate() + '</span>' +
              '<span class="day-bar" aria-hidden="true"><span style="width:' + stats.percent + '%"></span></span>' +
              '<span class="day-ratio">' + stats.done + '/' + stats.total + '</span>' +
            '</div>';
        }).join('') + '</div>';
    }

    return html;
  }

  function renderHabitCard(habit, todayKey, dates) {
    var done = isDone(habit, todayKey);
    var week = weekStatsForHabit(habit, dates);
    var dots = dates.map(function (date) {
      var key = HT.dateKey(date);
      var active = isDone(habit, key);
      var beforeCreation = key < habit.createdAt;
      var isToday = key === todayKey;
      var label = HT.formatShortDate(date) + ': ' + (beforeCreation ? 'привычка ещё не создана' : (active ? 'выполнено' : 'не выполнено'));
      return '<span class="dot' + (active ? ' is-on' : '') + (beforeCreation ? ' is-na' : '') +
        (isToday ? ' is-today' : '') + '" title="' + esc(label) + '"></span>';
    }).join('');

    return '' +
      '<article class="habit-card tone-' + habit.color + (done ? ' is-done' : '') + '">' +
        '<span class="habit-icon" aria-hidden="true">' + esc(habit.emoji) + '</span>' +
        '<div class="habit-body">' +
          '<div class="habit-title-row">' +
            '<h3>' + esc(habit.name) +
              (done ? '<span class="done-mark" aria-label="Выполнено">' + icon('check', 12) + '</span>' : '') +
            '</h3>' +
          '</div>' +
          (habit.description ? '<p class="habit-desc">' + esc(habit.description) + '</p>' : '') +
          '<div class="habit-week" title="Выполнено за последние 7 дней: ' + week.done + ' из ' + week.total + '">' +
            '<span class="dots" aria-hidden="true">' + dots + '</span>' +
            '<span class="habit-week-label">' + week.done + '/' + week.total + ' за 7 дней</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="check-btn' + (done ? ' is-done' : '') + '" ' +
          'data-action="toggle-habit" data-id="' + esc(habit.id) + '" aria-pressed="' + done + '" ' +
          'aria-label="' + (done ? 'Снять отметку с привычки «' + esc(habit.name) + '»' : 'Отметить привычку «' + esc(habit.name) + '»') + '">' +
          icon('check', 18) +
          '<span>' + (done ? 'Выполнено' : 'Отметить') + '</span>' +
        '</button>' +
      '</article>';
  }

  /* ---------- экран «Привычки» ---------- */

  function renderHabitsScreen(habits, now) {
    var todayKey = HT.dateKey(now);
    var doneToday = habits.filter(function (habit) {
      return isDone(habit, todayKey);
    }).length;
    var total = habits.length;

    var subtitle = total
      ? total + ' ' + HT.plural(total, ['привычка', 'привычки', 'привычек']) + ' · сегодня выполнено ' + doneToday + ' из ' + total
      : 'Добавьте привычку, которую хотите закрепить.';

    var html = '' +
      '<div class="page-head">' +
        '<div>' +
          '<h1>Мои привычки</h1>' +
          '<p>' + esc(subtitle) + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn-primary" data-action="add-habit">' + icon('plus', 18) + 'Новая привычка</button>' +
      '</div>';

    if (!total) {
      html += emptyState(
        '📝',
        'Список привычек пуст',
        'Создайте первую привычку: дайте ей название, выберите иконку и цвет. Отмечать выполнение можно будет на главном экране.',
        'Добавить привычку'
      );
    } else {
      html += '' +
        '<div class="toolbar">' +
          '<div class="search-field">' +
            icon('search', 18) +
            '<input id="habit-search" type="search" placeholder="Поиск по названию или описанию" ' +
              'aria-label="Поиск привычек" value="' + esc(filters.query) + '" autocomplete="off">' +
          '</div>' +
          '<select id="habit-filter" class="select" aria-label="Фильтр по выполнению">' +
            '<option value="all"' + (filters.status === 'all' ? ' selected' : '') + '>Все привычки</option>' +
            '<option value="done"' + (filters.status === 'done' ? ' selected' : '') + '>Выполненные сегодня</option>' +
            '<option value="pending"' + (filters.status === 'pending' ? ' selected' : '') + '>Не выполненные</option>' +
          '</select>' +
          '<span class="filter-count" id="filter-count"></span>' +
        '</div>' +
        '<ul class="manage-list">' + habits.map(function (habit) {
          return renderManageRow(habit, todayKey);
        }).join('') + '</ul>' +
        '<p class="filter-empty" id="filter-empty" hidden>По вашему запросу ничего не найдено. Попробуйте изменить поиск или фильтр.</p>';
    }

    html += '' +
      '<section class="panel data-panel" aria-labelledby="data-title">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h2 id="data-title">Данные приложения</h2>' +
            '<p>Всё хранится только в этом браузере — без регистрации и облака.</p>' +
          '</div>' +
        '</div>' +
        '<div class="data-actions">' +
          '<button type="button" class="btn btn-soft" data-action="export-data">' + icon('download', 18) + 'Экспорт в JSON</button>' +
          (total ? '<button type="button" class="btn btn-ghost" data-action="reset-progress">Сбросить прогресс</button>' : '') +
          (total ? '<button type="button" class="btn btn-ghost danger-text" data-action="reset-all">Удалить все привычки</button>' : '') +
        '</div>' +
        (total ? '' : '<p class="data-hint">Как только появятся привычки, здесь можно будет сбросить прогресс или удалить данные.</p>') +
      '</section>';

    return html;
  }

  function renderManageRow(habit, todayKey) {
    var done = isDone(habit, todayKey);
    var streak = currentStreak(habit);
    var created = HT.formatShortDate(HT.parseKey(habit.createdAt));
    var search = (habit.name + ' ' + habit.description).toLowerCase();

    return '' +
      '<li class="manage-row' + (done ? ' is-done' : '') + '" data-id="' + esc(habit.id) + '" ' +
        'data-done="' + (done ? '1' : '0') + '" data-search="' + esc(search) + '">' +
        '<span class="habit-icon tone-' + habit.color + '" aria-hidden="true">' + esc(habit.emoji) + '</span>' +
        '<div class="manage-main">' +
          '<div class="manage-title">' +
            '<h3>' + esc(habit.name) + '</h3>' +
            '<span class="status-pill' + (done ? ' is-done' : '') + '">' + (done ? 'выполнено сегодня' : 'не выполнено') + '</span>' +
          '</div>' +
          (habit.description ? '<p class="manage-desc">' + esc(habit.description) + '</p>' : '') +
          '<p class="manage-meta">Создана ' + esc(created) + ' · серия: ' + streak + ' ' + pluralDays(streak) + '</p>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="toggle-habit" data-id="' + esc(habit.id) + '">' +
            (done ? 'Снять отметку' : 'Отметить') +
          '</button>' +
          '<button type="button" class="icon-btn" data-action="edit-habit" data-id="' + esc(habit.id) + '" ' +
            'aria-label="Редактировать привычку «' + esc(habit.name) + '»" title="Редактировать">' + icon('pencil', 18) + '</button>' +
          '<button type="button" class="icon-btn icon-btn-danger" data-action="delete-habit" data-id="' + esc(habit.id) + '" ' +
            'aria-label="Удалить привычку «' + esc(habit.name) + '»" title="Удалить">' + icon('trash', 18) + '</button>' +
        '</div>' +
      '</li>';
  }

  /* ---------- экран «Статистика» ---------- */

  function renderStatsScreen(habits, now) {
    var todayKey = HT.dateKey(now);
    var dates = HT.lastDays(7, now);
    var total = habits.length;

    var html = '' +
      '<div class="page-head">' +
        '<div>' +
          '<h1>Статистика</h1>' +
          '<p>' + (total ? 'Прогресс за последние 7 дней и текущие серии.' : 'Здесь появится ваша статистика.') + '</p>' +
        '</div>' +
        '<a class="btn btn-soft" href="#/today">К привычкам на сегодня ' + icon('arrow', 16) + '</a>' +
      '</div>';

    if (!total) {
      return html + emptyState(
        '📊',
        'Пока нечего считать',
        'Добавьте привычки и отмечайте выполнение — здесь появятся графики, проценты и история за последние 7 дней.',
        'Добавить привычку'
      );
    }

    var todayStats = dayStats(habits, now);
    var week = overallWeekStats(habits, dates);
    var bestCurrent = maxCurrentStreak(habits);
    var bestEver = habits.reduce(function (max, habit) {
      return Math.max(max, bestStreak(habit));
    }, 0);
    var totalMarks = habits.reduce(function (sum, habit) {
      return sum + Object.keys(habit.history).length;
    }, 0);

    html += '' +
      '<div class="stat-grid">' +
        statCard('🗂️', 'Привычек всего', String(total), 'в этом браузере') +
        statCard('✅', 'Выполнено сегодня', todayStats.done + ' из ' + todayStats.total,
          todayStats.percent + '% дневной цели') +
        statCard('📈', 'Среднее за 7 дней', week.percent + '%',
          week.done + ' из ' + week.total + ' отметок') +
        statCard('🔥', 'Лучшая серия', String(bestEver),
          'сейчас: ' + bestCurrent + ' ' + pluralDays(bestCurrent)) +
      '</div>';

    html += '' +
      '<section class="panel chart-panel" aria-labelledby="chart-title">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h2 id="chart-title">Динамика за неделю</h2>' +
            '<p>Доля выполненных привычек по дням. Всего отметок: ' + totalMarks + '.</p>' +
          '</div>' +
          '<span class="badge-soft">' + week.percent + '% в среднем</span>' +
        '</div>' +
        '<div class="chart">' + dates.map(function (date) {
          var stats = dayStats(habits, date);
          var isToday = HT.dateKey(date) === todayKey;
          var height = stats.total ? Math.max(stats.percent, 2) : 0;
          return '' +
            '<div class="chart-col' + (isToday ? ' is-today' : '') + '" title="' +
              esc(HT.capitalize(HT.formatFullDate(date))) + ': ' + stats.done + ' из ' + stats.total + ' (' + stats.percent + '%)">' +
              '<span class="chart-value">' + stats.percent + '%</span>' +
              '<span class="chart-plot" aria-hidden="true">' +
                '<span class="chart-bar' + (stats.percent === 0 ? ' is-zero' : '') + '" style="height:' + height + '%"></span>' +
              '</span>' +
              '<span class="chart-label">' + HT.weekdayShort(date) + '<b>' + date.getDate() + '</b></span>' +
            '</div>';
        }).join('') + '</div>' +
        '<p class="chart-caption">Процент считается от числа привычек, существовавших в этот день.</p>' +
      '</section>';

    html += '' +
      '<section class="panel table-panel" aria-labelledby="history-title">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h2 id="history-title">История по привычкам</h2>' +
            '<p>Нажмите на отметку, чтобы исправить историю за последние 7 дней.</p>' +
          '</div>' +
        '</div>' +
        '<div class="table-scroll">' +
          '<table class="matrix">' +
            '<thead><tr>' +
              '<th scope="col" class="matrix-name-col">Привычка</th>' +
              dates.map(function (date) {
                var isToday = HT.dateKey(date) === todayKey;
                return '<th scope="col" class="matrix-day-col' + (isToday ? ' is-today' : '') + '">' +
                  '<span class="matrix-weekday">' + HT.weekdayShort(date) + '</span>' +
                  '<span class="matrix-date">' + date.getDate() + '</span>' +
                '</th>';
              }).join('') +
              '<th scope="col" class="matrix-streak-col">Серия</th>' +
              '<th scope="col" class="matrix-week-col">7 дней</th>' +
            '</tr></thead>' +
            '<tbody>' + habits.map(function (habit) {
              var weekHabit = weekStatsForHabit(habit, dates);
              var streak = currentStreak(habit);
              return '' +
                '<tr>' +
                  '<th scope="row" class="matrix-name">' +
                    '<span class="matrix-emoji tone-' + habit.color + '" aria-hidden="true">' + esc(habit.emoji) + '</span>' +
                    '<span class="matrix-name-text">' + esc(habit.name) + '</span>' +
                  '</th>' +
                  dates.map(function (date) {
                    var key = HT.dateKey(date);
                    var beforeCreation = key < habit.createdAt;
                    if (beforeCreation) {
                      return '<td><span class="matrix-off" title="Привычка ещё не была создана">·</span></td>';
                    }
                    var done = isDone(habit, key);
                    var isToday = key === todayKey;
                    return '<td>' +
                      '<button type="button" class="matrix-cell' + (done ? ' is-done' : '') + (isToday ? ' is-today' : '') + '" ' +
                        'data-action="toggle-cell" data-id="' + esc(habit.id) + '" data-date="' + key + '" ' +
                        'aria-pressed="' + done + '" ' +
                        'aria-label="' + esc(habit.name) + ', ' + esc(HT.capitalize(HT.formatFullDate(date))) + ': ' +
                        (done ? 'выполнено' : 'не выполнено') + '">' +
                        (done ? icon('check', 14) : '<span class="matrix-dash"></span>') +
                      '</button>' +
                    '</td>';
                  }).join('') +
                  '<td class="matrix-streak">' + (streak > 0 ? '🔥 ' + streak : '—') + '</td>' +
                  '<td class="matrix-week">' +
                    '<span class="mini-progress" aria-hidden="true"><span style="width:' + weekHabit.percent + '%"></span></span>' +
                    '<span class="matrix-week-value">' + weekHabit.percent + '%</span>' +
                  '</td>' +
                '</tr>';
            }).join('') + '</tbody>' +
            '<tfoot><tr>' +
              '<th scope="row">Выполнено</th>' +
              dates.map(function (date) {
                var stats = dayStats(habits, date);
                return '<td class="matrix-total">' + stats.done + '/' + stats.total + '</td>';
              }).join('') +
              '<td></td>' +
              '<td class="matrix-total">' + week.percent + '%</td>' +
            '</tr></tfoot>' +
          '</table>' +
        '</div>' +
        '<p class="table-hint">Проведите по таблице вбок, чтобы увидеть все дни недели.</p>' +
      '</section>';

    return html;
  }

  function statCard(emoji, label, value, hint) {
    return '' +
      '<div class="stat-card">' +
        '<span class="stat-icon" aria-hidden="true">' + emoji + '</span>' +
        '<div class="stat-body">' +
          '<span class="stat-label">' + esc(label) + '</span>' +
          '<strong class="stat-value">' + esc(value) + '</strong>' +
          '<span class="stat-hint">' + esc(hint) + '</span>' +
        '</div>' +
      '</div>';
  }

  /* ---------- пустое состояние ---------- */

  function emptyState(emoji, title, text, buttonLabel) {
    return '' +
      '<div class="empty-state">' +
        '<div class="empty-emoji" aria-hidden="true">' + emoji + '</div>' +
        '<h2>' + esc(title) + '</h2>' +
        '<p>' + esc(text) + '</p>' +
        '<div class="empty-actions">' +
          '<button type="button" class="btn btn-primary" data-action="add-habit">' + icon('plus', 18) + esc(buttonLabel) + '</button>' +
          '<button type="button" class="btn btn-soft" data-action="load-demo">Загрузить примеры</button>' +
        '</div>' +
      '</div>';
  }

  /* ---------- модальные окна ---------- */

  function openHabitModal(habit) {
    editingId = habit ? habit.id : null;
    lastFocusedElement = document.activeElement;

    var isEdit = Boolean(habit);
    var selectedEmoji = habit ? habit.emoji : '🎯';
    var selectedColor = habit ? habit.color : 'green';
    var description = habit ? habit.description : '';

    if (HabitStore.EMOJIS.indexOf(selectedEmoji) === -1) {
      selectedEmoji = '🎯';
    }

    var emojiChoices = HabitStore.EMOJIS.map(function (emoji) {
      return '' +
        '<label class="emoji-choice">' +
          '<input type="radio" name="emoji" value="' + esc(emoji) + '" aria-label="Иконка ' + esc(emoji) + '"' +
            (emoji === selectedEmoji ? ' checked' : '') + '>' +
          '<span aria-hidden="true">' + esc(emoji) + '</span>' +
        '</label>';
    }).join('');

    var colorChoices = HabitStore.COLORS.map(function (color) {
      return '' +
        '<label class="color-choice tone-' + color + '" title="' + esc(COLOR_LABELS[color]) + '">' +
          '<input type="radio" name="color" value="' + color + '" aria-label="Цвет: ' + esc(COLOR_LABELS[color]) + '"' +
            (color === selectedColor ? ' checked' : '') + '>' +
          '<span aria-hidden="true">' + icon('check', 14) + '</span>' +
        '</label>';
    }).join('');

    modalRoot.innerHTML = '' +
      '<div class="modal-backdrop">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="habit-modal-title">' +
          '<div class="modal-head">' +
            '<div>' +
              '<p class="modal-eyebrow">' + (isEdit ? 'Редактирование' : 'Новая запись') + '</p>' +
              '<h2 id="habit-modal-title">' + (isEdit ? 'Изменить привычку' : 'Новая привычка') + '</h2>' +
            '</div>' +
            '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть окно">' + icon('x', 20) + '</button>' +
          '</div>' +
          '<form id="habit-form" novalidate>' +
            '<div class="field">' +
              '<label for="habit-name">Название <span class="req" aria-hidden="true">*</span></label>' +
              '<input id="habit-name" name="name" type="text" maxlength="60" required autocomplete="off" ' +
                'placeholder="Например, пить воду" value="' + esc(habit ? habit.name : '') + '" ' +
                'aria-describedby="habit-name-error">' +
              '<p class="field-error" id="habit-name-error" hidden></p>' +
            '</div>' +
            '<div class="field">' +
              '<div class="field-label-row">' +
                '<label for="habit-desc">Описание <span class="optional">(необязательно)</span></label>' +
                '<span class="counter" id="habit-desc-count">' + Array.from(description).length + '/160</span>' +
              '</div>' +
              '<textarea id="habit-desc" name="description" maxlength="160" rows="2" ' +
                'placeholder="Сколько, когда и как вы будете это делать">' + esc(description) + '</textarea>' +
            '</div>' +
            '<fieldset class="field">' +
              '<legend>Иконка</legend>' +
              '<div class="emoji-grid">' + emojiChoices + '</div>' +
            '</fieldset>' +
            '<fieldset class="field">' +
              '<legend>Цвет</legend>' +
              '<div class="color-row">' + colorChoices + '</div>' +
            '</fieldset>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button>' +
              '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Сохранить' : 'Добавить привычку') + '</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    document.body.classList.add('modal-open');
    requestAnimationFrame(function () {
      var nameInput = document.getElementById('habit-name');
      if (nameInput) {
        nameInput.focus();
        var length = nameInput.value.length;
        try {
          nameInput.setSelectionRange(length, length);
        } catch (err) {
          /* некоторые типы input не поддерживают выделение — это нормально */
        }
      }
    });
  }

  function openConfirm(options) {
    lastFocusedElement = document.activeElement;
    confirmCallback = options.onConfirm;

    modalRoot.innerHTML = '' +
      '<div class="modal-backdrop">' +
        '<div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">' +
          '<div class="modal-head">' +
            '<h2 id="confirm-title">' + esc(options.title) + '</h2>' +
            '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть окно">' + icon('x', 20) + '</button>' +
          '</div>' +
          '<p class="confirm-text" id="confirm-text">' + esc(options.text) + '</p>' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button>' +
            '<button type="button" class="btn ' + (options.danger ? 'btn-danger' : 'btn-primary') + '" data-action="confirm-yes">' +
              esc(options.confirmLabel || 'Подтвердить') +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.classList.add('modal-open');
    requestAnimationFrame(function () {
      var cancelButton = modalRoot.querySelector('.modal-actions [data-action="close-modal"]');
      if (cancelButton) cancelButton.focus();
    });
  }

  function closeModal() {
    if (!modalRoot.firstChild) return;
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    var restoreTarget = lastFocusedElement;
    lastFocusedElement = null;
    confirmCallback = null;
    editingId = null;
    if (restoreTarget && document.contains(restoreTarget)) {
      try {
        restoreTarget.focus({ preventScroll: true });
      } catch (err) {
        restoreTarget.focus();
      }
    } else if (screenEl) {
      screenEl.setAttribute('tabindex', '-1');
      try {
        screenEl.focus({ preventScroll: true });
      } catch (err) {
        screenEl.focus();
      }
    }
  }

  function trapFocus(event) {
    if (!modalRoot.firstChild) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== 'Tab') return;
    var nodes = Array.prototype.slice.call(modalRoot.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (el) {
      return el.offsetParent !== null;
    });
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setFieldError(message) {
    var input = document.getElementById('habit-name');
    var error = document.getElementById('habit-name-error');
    if (!input || !error) return;
    error.textContent = message || '';
    error.hidden = !message;
    input.classList.toggle('is-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) input.focus();
  }

  /* ---------- уведомления ---------- */

  function toast(message, type) {
    var toastType = type || 'success';
    var el = document.createElement('div');
    el.className = 'toast toast-' + toastType;
    var symbol = toastType === 'error' ? '!' : toastType === 'neutral' ? 'i' : '✓';
    el.innerHTML = '<span class="toast-symbol" aria-hidden="true">' + symbol + '</span><span>' + esc(message) + '</span>';
    while (toastRoot.children.length >= 3) {
      toastRoot.removeChild(toastRoot.firstChild);
    }
    toastRoot.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add('is-visible');
    });
    window.setTimeout(function () {
      el.classList.remove('is-visible');
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 300);
    }, 3000);
  }

  /* ---------- действия ---------- */

  function handleToggleHabit(id) {
    var habit = findHabitById(id);
    if (!habit) return;
    // Фокус запоминаем до перерисовки: store уведомляет подписчиков синхронно.
    focusAfterRender = { action: 'toggle-habit', id: id };
    var next = HabitStore.toggleHabit(id, HT.dateKey(new Date()));
    if (next === null) {
      focusAfterRender = null;
      return;
    }
    toast(next ? '«' + habit.name + '» выполнено — так держать!' : 'Отметка снята', next ? 'success' : 'neutral');
  }

  function handleToggleCell(id, date) {
    var habit = findHabitById(id);
    if (!habit) return;
    focusAfterRender = { action: 'toggle-cell', id: id, date: date };
    var next = HabitStore.toggleHabit(id, date);
    if (next === null) {
      focusAfterRender = null;
      return;
    }
  }

  function handleDeleteHabit(id) {
    var habit = findHabitById(id);
    if (!habit) return;
    openConfirm({
      title: 'Удалить привычку?',
      text: '«' + habit.name + '» и вся история её выполнения будут удалены без возможности восстановления.',
      confirmLabel: 'Удалить',
      danger: true,
      onConfirm: function () {
        HabitStore.deleteHabit(id);
        toast('Привычка «' + habit.name + '» удалена', 'neutral');
      }
    });
  }

  function handleExport() {
    try {
      var data = HabitStore.exportData();
      var blob = new Blob([data], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'habit-tracker-' + HT.dateKey(new Date()) + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
      toast('Файл с данными скачан');
    } catch (err) {
      toast('Не удалось подготовить файл экспорта', 'error');
    }
  }

  function handleResetProgress() {
    openConfirm({
      title: 'Сбросить прогресс?',
      text: 'Все отметки выполнения будут удалены. Сами привычки останутся, и вы сможете начать отслеживание заново.',
      confirmLabel: 'Сбросить прогресс',
      danger: true,
      onConfirm: function () {
        HabitStore.resetProgress();
        toast('Прогресс сброшен, привычки сохранены', 'neutral');
      }
    });
  }

  function handleResetAll() {
    openConfirm({
      title: 'Удалить все данные?',
      text: 'Все привычки и вся история выполнения будут удалены без возможности восстановления. Отменить это действие нельзя.',
      confirmLabel: 'Удалить всё',
      danger: true,
      onConfirm: function () {
        HabitStore.resetAll();
        toast('Все данные удалены', 'neutral');
      }
    });
  }

  function applyFilters() {
    if (routeFromHash() !== 'habits') return;
    var rows = document.querySelectorAll('.manage-row');
    if (!rows.length) return;
    var query = filters.query.trim().toLowerCase();
    var visible = 0;
    rows.forEach(function (row) {
      var search = row.getAttribute('data-search') || '';
      var done = row.getAttribute('data-done') === '1';
      var matchesQuery = !query || search.indexOf(query) !== -1;
      var matchesStatus = filters.status === 'all' ||
        (filters.status === 'done' && done) ||
        (filters.status === 'pending' && !done);
      var show = matchesQuery && matchesStatus;
      row.hidden = !show;
      if (show) visible++;
    });
    var empty = document.getElementById('filter-empty');
    if (empty) empty.hidden = visible !== 0;
    var count = document.getElementById('filter-count');
    if (count) count.textContent = 'Показано ' + visible + ' из ' + rows.length;
  }

  /* ---------- события ---------- */

  function bindEvents() {
    document.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (!actionEl || actionEl.disabled) return;
      var action = actionEl.getAttribute('data-action');
      var id = actionEl.getAttribute('data-id');

      switch (action) {
        case 'add-habit':
          openHabitModal(null);
          break;
        case 'edit-habit': {
          var habit = findHabitById(id);
          if (habit) openHabitModal(habit);
          break;
        }
        case 'delete-habit':
          handleDeleteHabit(id);
          break;
        case 'toggle-habit':
          handleToggleHabit(id);
          break;
        case 'toggle-cell':
          handleToggleCell(id, actionEl.getAttribute('data-date'));
          break;
        case 'theme-toggle':
          HabitStore.setTheme(HabitStore.getTheme() === 'dark' ? 'light' : 'dark');
          break;
        case 'load-demo':
          HabitStore.addDemoHabits();
          toast('Загружены примеры привычек');
          break;
        case 'export-data':
          handleExport();
          break;
        case 'reset-progress':
          handleResetProgress();
          break;
        case 'reset-all':
          handleResetAll();
          break;
        case 'close-modal':
          closeModal();
          break;
        case 'confirm-yes': {
          var callback = confirmCallback;
          closeModal();
          if (typeof callback === 'function') callback();
          break;
        }
        default:
          break;
      }
    });

    document.addEventListener('submit', function (event) {
      if (event.target.id !== 'habit-form') return;
      event.preventDefault();

      var form = event.target;
      var name = form.elements.name.value.trim();
      var description = form.elements.description.value.trim();
      var emojiInput = form.querySelector('input[name="emoji"]:checked');
      var colorInput = form.querySelector('input[name="color"]:checked');

      if (name.length < 2) {
        setFieldError('Введите название привычки — минимум 2 символа.');
        return;
      }
      if (name.length > 60) {
        setFieldError('Название не должно быть длиннее 60 символов.');
        return;
      }
      setFieldError('');

      var data = {
        name: name,
        description: description,
        emoji: emojiInput ? emojiInput.value : '🎯',
        color: colorInput ? colorInput.value : 'green'
      };

      if (editingId) {
        HabitStore.updateHabit(editingId, data);
        closeModal();
        toast('Изменения сохранены');
      } else {
        HabitStore.addHabit(data);
        closeModal();
        toast('Привычка добавлена');
      }
    });

    document.addEventListener('input', function (event) {
      if (event.target.id === 'habit-search') {
        filters.query = event.target.value;
        applyFilters();
      }
      if (event.target.id === 'habit-desc') {
        var counter = document.getElementById('habit-desc-count');
        if (counter) counter.textContent = Array.from(event.target.value).length + '/160';
      }
      if (event.target.id === 'habit-name') {
        setFieldError('');
      }
    });

    document.addEventListener('change', function (event) {
      if (event.target.id === 'habit-filter') {
        filters.status = event.target.value;
        applyFilters();
      }
    });

    modalRoot.addEventListener('click', function (event) {
      if (event.target === modalRoot || event.target.classList.contains('modal-backdrop')) {
        closeModal();
      }
    });

    document.addEventListener('keydown', trapFocus);

    window.addEventListener('hashchange', function () {
      closeModal();
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    });

    window.addEventListener('storage', function (event) {
      if (event.key === HabitStore.STORAGE_KEY) {
        HabitStore.refresh();
      }
    });

    window.setInterval(function () {
      var nowKey = HT.dateKey(new Date());
      if (nowKey !== currentDayKey) {
        currentDayKey = nowKey;
        render();
      }
    }, 30000);
  }

  /* ---------- запуск ---------- */

  function initApp() {
    HabitStore.setOnError(function (message) {
      toast(message, 'error');
    });
    HabitStore.init();
    HabitStore.subscribe(function () {
      render();
    });
    bindEvents();
    render();
  }

  initApp();
})();
