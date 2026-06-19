(function () {
  const ADMIN_EMAIL = '111@121';
  const ADMIN_PASSWORD = '0000';
  const CURRENT_USER_KEY = 'goFarmerCurrentUser';

  const year = document.querySelector('[data-year]');
  if (year) year.textContent = new Date().getFullYear();

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char];
    });
  }

  function getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
    } catch (error) {
      return null;
    }
  }


  function normalizeEmail(value) {
    return String(value || '').trim().toLowerCase();
  }

  function canDeletePost(post, user) {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return normalizeEmail(post.author_email) && normalizeEmail(post.author_email) === normalizeEmail(user.email);
  }

  function setCurrentUser(user) {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  }

  function clearCurrentUser() {
    localStorage.removeItem(CURRENT_USER_KEY);
  }

  function pagePrefix() {
    return location.pathname.includes('/pages/') ? '' : 'pages/';
  }

  function homeHref() {
    return location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
  }

  function isHomePage() {
    const file = location.pathname.split('/').pop() || 'index.html';
    return file === 'index.html' && !location.pathname.includes('/pages/');
  }

  function currentPageFile() {
    return location.pathname.split('/').pop() || 'index.html';
  }

  function publicPageHref(page) {
    const prefix = pagePrefix();
    if (page === 'index.html') return homeHref();
    return prefix + page;
  }

  function isPublicPageForGuests() {
    const file = currentPageFile();
    const isRootIndex = file === 'index.html' && !location.pathname.includes('/pages/');
    const isPagesIndex = file === 'index.html' && location.pathname.includes('/pages/');
    return isRootIndex || isPagesIndex || ['register.html', 'login.html', 'contacts.html'].includes(file);
  }

  function isActive(href) {
    const current = location.pathname.split('/').pop() || 'index.html';
    if (href === '../index.html' || href === 'index.html') return isHomePage();
    return href.endsWith(current);
  }

  function navLink(label, href, options = {}) {
    const classes = [];
    if (isActive(href)) classes.push('active');
    if (options.disabled) classes.push('disabled');
    const title = options.title ? ' title="' + escapeHtml(options.title) + '"' : '';
    const ariaDisabled = options.disabled ? ' aria-disabled="true" tabindex="-1"' : '';
    return '<a href="' + escapeHtml(options.disabled ? '#' : href) + '" class="' + classes.join(' ') + '"' + title + ariaDisabled + '>' + escapeHtml(label) + '</a>';
  }

  function renderNavigation() {
    const navs = document.querySelectorAll('.nav');
    if (!navs.length) return;

    const user = getCurrentUser();
    const isAdmin = user && user.role === 'admin';
    const prefix = pagePrefix();

    let visibleLinks;

    if (!user) {
      visibleLinks = [
        ['Главная', homeHref()],
        ['Регистрация', prefix + 'register.html'],
        ['Вход', prefix + 'login.html'],
        ['Контакты', prefix + 'contacts.html']
      ];
    } else {
      visibleLinks = [
        ['Главная', homeHref()],
        ['Контакты', prefix + 'contacts.html'],
        ['Посты', prefix + 'posts.html'],
        ['Поиск', prefix + 'search.html'],
        ['Помощь', prefix + 'help.html'],
        ['Гранты', prefix + 'grants.html'],
        ['Рынок', prefix + 'market.html'],
        ['База знаний', prefix + 'knowledge.html']
      ];
    }

    let html = visibleLinks.map(function (item) {
      return navLink(item[0], item[1]);
    }).join('');

    if (user && isAdmin) {
      html += navLink('База', prefix + 'admin.html');
      html += navLink('Бэклог', prefix + 'backlog.html');
    } else if (user) {
      html += navLink('База', '#', { disabled: true, title: 'Доступ только для администратора' });
      html += navLink('Бэклог', '#', { disabled: true, title: 'Доступ только для администратора' });
    }

    if (user) {
      const roleLabel = user.role === 'admin' ? 'Админ' : 'Пользователь';
      html += `
        <div class="account-menu">
          <button class="account-trigger" type="button" aria-haspopup="true" aria-expanded="false">
            ${escapeHtml(roleLabel)}: ${escapeHtml(user.email)}
          </button>
          <div class="account-dropdown" role="menu">
            <div class="account-email">${escapeHtml(user.email)}</div>
            <button class="logout-button" type="button" data-logout role="menuitem">Выйти</button>
          </div>
        </div>`;
    }

    navs.forEach(function (nav) { nav.innerHTML = html; });

    document.querySelectorAll('[data-logout]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        clearCurrentUser();
        location.href = homeHref();
      });
    });

    document.querySelectorAll('.account-trigger').forEach(function (button) {
      button.addEventListener('click', function () {
        const menu = button.closest('.account-menu');
        if (!menu) return;
        const opened = menu.classList.toggle('open');
        button.setAttribute('aria-expanded', opened ? 'true' : 'false');
      });
    });

    document.addEventListener('click', function (event) {
      document.querySelectorAll('.account-menu.open').forEach(function (menu) {
        if (!menu.contains(event.target)) {
          menu.classList.remove('open');
          const trigger = menu.querySelector('.account-trigger');
          if (trigger) trigger.setAttribute('aria-expanded', 'false');
        }
      });
    });

    document.querySelectorAll('.nav a.disabled').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
      });
    });
  }

  function protectPages() {
    const current = currentPageFile();
    const user = getCurrentUser();
    const main = document.querySelector('main');

    if (!user && !isPublicPageForGuests()) {
      if (main) {
        main.innerHTML = `
          <section class="container page-title">
            <h1>Нужно войти в аккаунт</h1>
            <p>Без аккаунта доступны только страницы «Главная», «Регистрация», «Вход» и «Контакты».</p>
          </section>
          <section class="container">
            <div class="content-block">
              <p>Зарегистрируйтесь или войдите, чтобы открыть остальные разделы сайта.</p>
              <div class="btn-row">
                <a class="btn" href="${escapeHtml(publicPageHref('login.html'))}">Вход</a>
                <a class="btn secondary" href="${escapeHtml(publicPageHref('register.html'))}">Регистрация</a>
              </div>
            </div>
          </section>`;
      }
      return false;
    }

    const adminPages = ['admin.html', 'backlog.html'];
    if (adminPages.includes(current) && (!user || user.role !== 'admin')) {
      if (main) {
        main.innerHTML = `
          <section class="container page-title">
            <h1>Доступ закрыт</h1>
            <p>Страницы «База» и «Бэклог» доступны только администратору.</p>
          </section>
          <section class="container">
            <div class="content-block">
              <p>Чтобы открыть эти страницы, войдите как администратор:</p>
              <p><b>Email:</b> 111@121<br><b>Password:</b> 0000</p>
              <a class="btn" href="${escapeHtml(publicPageHref('login.html'))}">Вход</a>
            </div>
          </section>`;
      }
      return false;
    }

    return true;
  }

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Ошибка сервера');
    return data;
  }

  function formDataObject(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve(null);

      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(file.type)) {
        reject(new Error('Фото должно быть JPG, PNG, WEBP или GIF.'));
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        reject(new Error('Фото слишком большое. Максимум 5 МБ.'));
        return;
      }

      const reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Не удалось прочитать фото.')); };
      reader.readAsDataURL(file);
    });
  }

  function shortText(value, limit = 180) {
    const text = String(value || '').trim();
    if (text.length <= limit) return text;
    return text.slice(0, limit).trim() + '...';
  }

  function setMessage(element, text, isError = false) {
    if (!element) return;
    element.className = isError ? 'notice error' : 'notice';
    element.textContent = text;
  }

  function tableRows(rows, columns, emptyText) {
    if (!rows || !rows.length) {
      return '<tr><td colspan="' + columns.length + '">' + escapeHtml(emptyText) + '</td></tr>';
    }

    return rows.map(function (row) {
      return '<tr>' + columns.map(function (column) {
        const raw = typeof column.value === 'function' ? column.value(row) : row[column.key];
        return '<td>' + escapeHtml(raw ?? '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
  }

  async function renderSavedProfile() {
    const savedBox = document.querySelector('#savedProfile');
    if (!savedBox) return;

    savedBox.innerHTML = '<p class="placeholder">Загрузка данных из базы...</p>';

    try {
      const farmers = await requestJson('/api/farmers');

      if (!farmers.length) {
        savedBox.innerHTML = '<p class="placeholder">В базе пока нет регистраций. Заполните форму выше.</p>';
        return;
      }

      savedBox.innerHTML = farmers.map(function (farmer) {
        const created = farmer.created_at ? new Date(farmer.created_at).toLocaleString('ru-RU') : '';
        return `
          <div class="notice saved-card">
            <strong>${escapeHtml(farmer.name)}</strong><br>
            Email: ${escapeHtml(farmer.email)}<br>
            Регион: ${escapeHtml(farmer.region)}<br>
            Тип хозяйства: ${escapeHtml(farmer.farm_type)}<br>
            Запрос: ${escapeHtml(farmer.request || 'не указан')}<br>
            <small>Добавлено: ${escapeHtml(created)}</small>
          </div>`;
      }).join('');
    } catch (error) {
      savedBox.innerHTML = '<div class="notice error">Не удалось получить данные из базы. Запустите сервер командой <b>npm start</b>.</div>';
    }
  }

  function setupRegisterForm() {
    const form = document.querySelector('#registerForm');
    const message = document.querySelector('#formMessage');
    const clearBtn = document.querySelector('#clearProfile');
    if (!form) return;

    renderSavedProfile();

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);
      const password = String(data.password || '');
      const passwordRepeat = String(data.passwordRepeat || '');

      if (!data.name || !data.email || !data.region || !data.farmType || !password || !passwordRepeat) {
        setMessage(message, 'Заполните имя, email, пароль, повтор пароля, регион и тип хозяйства.', true);
        return;
      }

      if (password.length < 4) {
        setMessage(message, 'Пароль должен быть не короче 4 символов.', true);
        return;
      }

      if (password !== passwordRepeat) {
        setMessage(message, 'Пароль и повтор пароля не совпадают.', true);
        return;
      }

      try {
        await requestJson('/api/farmers', {
          method: 'POST',
          body: JSON.stringify({
            name: data.name.trim(),
            email: data.email.trim(),
            password,
            passwordRepeat,
            region: data.region.trim(),
            farmType: data.farmType,
            request: String(data.request || '').trim()
          })
        });

        setMessage(message, 'Регистрация сохранена в SQLite. Теперь можно войти через страницу «Войти».');
        form.reset();
        renderSavedProfile();
      } catch (error) {
        setMessage(message, error.message, true);
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', async function () {
        const user = getCurrentUser();
        if (!user || user.role !== 'admin') {
          setMessage(message, 'Удалять записи из базы может только администратор.', true);
          return;
        }
        try {
          await requestJson('/api/farmers', { method: 'DELETE' });
          setMessage(message, 'Регистрации удалены из таблицы farmers.');
          renderSavedProfile();
        } catch (error) {
          setMessage(message, error.message, true);
        }
      });
    }
  }

  function setupLoginForm() {
    const form = document.querySelector('#loginForm');
    const message = document.querySelector('#loginMessage');
    if (!form) return;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);
      const email = String(data.email || '').trim();
      const password = String(data.password || '');

      if (!email || !password) {
        setMessage(message, 'Введите email и password.', true);
        return;
      }

      if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
        setCurrentUser({ email, role: 'admin', name: 'Администратор' });
        setMessage(message, 'Вход выполнен как администратор.');
        location.href = 'admin.html';
        return;
      }

      try {
        const user = await requestJson('/api/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        setCurrentUser({ email: user.email, role: user.role || 'user', name: user.name || '' });
        setMessage(message, 'Вход выполнен.');
        location.href = '../index.html';
      } catch (error) {
        setMessage(message, error.message || 'Неверный email или password.', true);
      }
    });
  }

  function setupHelpForm() {
    const form = document.querySelector('#helpForm');
    const message = document.querySelector('#helpMessage');
    if (!form) return;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);

      try {
        await requestJson('/api/help-requests', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        setMessage(message, 'Заявка сохранена в таблицу help_requests.');
        form.reset();
      } catch (error) {
        setMessage(message, error.message, true);
      }
    });
  }

  async function renderMarketList() {
    const list = document.querySelector('#marketList');
    if (!list) return;

    list.innerHTML = '<p class="placeholder">Загрузка объявлений из базы...</p>';
    try {
      const items = await requestJson('/api/market-items');
      if (!items.length) {
        list.innerHTML = '<p class="placeholder">В базе пока нет объявлений. Добавьте первое объявление через форму.</p>';
        return;
      }

      list.innerHTML = items.map(function (item) {
        const price = item.price === null || item.price === undefined ? 'цена не указана' : item.price + ' ₽';
        return `
          <article class="card">
            <h3>${escapeHtml(item.title)}</h3>
            <p><b>Категория:</b> ${escapeHtml(item.category)}</p>
            <p><b>Цена:</b> ${escapeHtml(price)}</p>
            <p><b>Объём:</b> ${escapeHtml(item.volume || 'не указан')}</p>
            <p><b>Регион:</b> ${escapeHtml(item.region || 'не указан')}</p>
            <p><b>Контакт:</b> ${escapeHtml(item.contact || 'не указан')}</p>
            <p>${escapeHtml(item.description || '')}</p>
          </article>`;
      }).join('');
    } catch (error) {
      list.innerHTML = '<div class="notice error">Не удалось загрузить объявления. Запустите сервер через npm start.</div>';
    }
  }

  function setupMarketForm() {
    const form = document.querySelector('#marketForm');
    const message = document.querySelector('#marketMessage');
    if (!form) {
      renderMarketList();
      return;
    }

    renderMarketList();

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);

      try {
        await requestJson('/api/market-items', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        setMessage(message, 'Объявление сохранено в таблицу market_items.');
        form.reset();
        renderMarketList();
      } catch (error) {
        setMessage(message, error.message, true);
      }
    });
  }

  function setupContactForm() {
    const form = document.querySelector('#contactForm');
    const messageBox = document.querySelector('#contactMessage');
    if (!form) return;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);

      try {
        await requestJson('/api/contact-messages', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        setMessage(messageBox, 'Сообщение сохранено в таблицу contact_messages.');
        form.reset();
      } catch (error) {
        setMessage(messageBox, error.message, true);
      }
    });
  }


  async function renderPosts(searchQuery = '') {
    const list = document.querySelector('#postList');
    const message = document.querySelector('#postMessage');
    const user = getCurrentUser();
    if (!list) return;

    list.innerHTML = '<p class="placeholder">Загрузка постов из базы...</p>';

    try {
      const url = searchQuery ? '/api/posts?q=' + encodeURIComponent(searchQuery) : '/api/posts';
      const posts = await requestJson(url);

      if (!posts.length) {
        list.innerHTML = '<p class="placeholder">Постов пока нет. Создайте первую публикацию через форму.</p>';
        return;
      }

      list.innerHTML = posts.map(function (post) {
        const created = post.created_at ? new Date(post.created_at).toLocaleString('ru-RU') : '';
        const image = post.image_path ? '<img class="post-image" src="' + escapeHtml(post.image_path) + '" alt="Фото поста">' : '';
        const deleteButton = canDeletePost(post, user)
          ? '<button class="btn btn-danger btn-small" type="button" data-delete-post="' + escapeHtml(post.id) + '">Удалить пост</button>'
          : '';
        return `
          <article class="card post-card">
            ${image}
            <div class="post-meta">${escapeHtml(post.category || 'Без категории')} · ${escapeHtml(created)}</div>
            <h3>${escapeHtml(post.title)}</h3>
            <p>${escapeHtml(post.content)}</p>
            <p class="post-author"><b>Автор:</b> ${escapeHtml(post.author_name || 'не указан')} ${post.author_email ? '(' + escapeHtml(post.author_email) + ')' : ''}</p>
            ${deleteButton ? '<div class="card-actions">' + deleteButton + '</div>' : ''}
          </article>`;
      }).join('');

      list.querySelectorAll('[data-delete-post]').forEach(function (button) {
        button.addEventListener('click', async function () {
          const id = button.getAttribute('data-delete-post');
          if (!id) return;
          if (!confirm('Удалить этот пост? Фото тоже будет удалено из uploads/posts.')) return;

          try {
            button.disabled = true;
            button.textContent = 'Удаляю...';
            await requestJson('/api/posts/' + encodeURIComponent(id), {
              method: 'DELETE',
              body: JSON.stringify({ userEmail: user ? user.email : '' })
            });
            setMessage(message, 'Пост удалён из SQLite, прикреплённое фото удалено из папки uploads/posts.');
            renderPosts(searchQuery);
          } catch (error) {
            setMessage(message, error.message, true);
            button.disabled = false;
            button.textContent = 'Удалить пост';
          }
        });
      });
    } catch (error) {
      list.innerHTML = '<div class="notice error">Не удалось загрузить посты. Запустите сервер через npm start.</div>';
    }
  }

  function setupPostsPage() {
    const form = document.querySelector('#postForm');
    const message = document.querySelector('#postMessage');
    const searchForm = document.querySelector('#postSearchForm');
    const searchInput = document.querySelector('#postSearch');
    const user = getCurrentUser();

    if (!form && !searchForm && !document.querySelector('#postList')) return;

    const params = new URLSearchParams(location.search);
    const initialQuery = params.get('q') || '';
    if (searchInput) searchInput.value = initialQuery;
    renderPosts(initialQuery);

    if (form && user) {
      const authorName = form.querySelector('[name="authorName"]');
      const authorEmail = form.querySelector('[name="authorEmail"]');
      if (authorName && !authorName.value) authorName.value = user.name || '';
      if (authorEmail && !authorEmail.value) authorEmail.value = user.email || '';
    }

    if (searchForm) {
      searchForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const query = String(searchInput ? searchInput.value : '').trim();
        renderPosts(query);
        const newUrl = query ? location.pathname + '?q=' + encodeURIComponent(query) : location.pathname;
        history.replaceState(null, '', newUrl);
      });
    }

    if (!form) return;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const data = formDataObject(form);
      const fileInput = form.querySelector('#postImage');
      const file = fileInput && fileInput.files ? fileInput.files[0] : null;

      if (!data.title || !data.content) {
        setMessage(message, 'Заполните заголовок и текст поста.', true);
        return;
      }

      try {
        setMessage(message, 'Сохраняю пост...');
        const imageData = await fileToDataUrl(file);

        await requestJson('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            authorName: String(data.authorName || '').trim(),
            authorEmail: String(data.authorEmail || '').trim(),
            title: String(data.title || '').trim(),
            category: String(data.category || '').trim(),
            content: String(data.content || '').trim(),
            imageData,
            imageName: file ? file.name : ''
          })
        });

        setMessage(message, imageData ? 'Пост сохранён в SQLite, фото сохранено в папку uploads/posts.' : 'Пост сохранён в SQLite.');
        form.reset();
        if (user) {
          const authorName = form.querySelector('[name="authorName"]');
          const authorEmail = form.querySelector('[name="authorEmail"]');
          if (authorName) authorName.value = user.name || '';
          if (authorEmail) authorEmail.value = user.email || '';
        }
        renderPosts(searchInput ? searchInput.value.trim() : '');
      } catch (error) {
        setMessage(message, error.message, true);
      }
    });
  }

  async function renderSiteSearch(query) {
    const resultsBox = document.querySelector('#siteSearchResults');
    if (!resultsBox) return;

    if (!query) {
      resultsBox.innerHTML = '<p class="placeholder">Введите запрос: например, мёд, гранты, трактор, картофель, почва.</p>';
      return;
    }

    resultsBox.innerHTML = '<p class="placeholder">Ищу по сайту...</p>';

    try {
      const data = await requestJson('/api/search?q=' + encodeURIComponent(query));
      if (!data.results.length) {
        resultsBox.innerHTML = '<p class="placeholder">Ничего не найдено. Попробуйте другой запрос.</p>';
        return;
      }

      resultsBox.innerHTML = data.results.map(function (item) {
        const image = item.image ? '<img class="search-thumb" src="' + escapeHtml(item.image) + '" alt="Фото результата">' : '';
        const meta = item.meta ? '<p class="post-meta">' + escapeHtml(item.type) + ' · ' + escapeHtml(item.meta) + '</p>' : '<p class="post-meta">' + escapeHtml(item.type) + '</p>';
        return `
          <article class="card search-result">
            ${image}
            <div>
              ${meta}
              <h3><a href="${escapeHtml(item.url || '#')}">${escapeHtml(item.title)}</a></h3>
              <p>${escapeHtml(shortText(item.text || '', 220))}</p>
            </div>
          </article>`;
      }).join('');
    } catch (error) {
      resultsBox.innerHTML = '<div class="notice error">Поиск не сработал. Проверьте, что сервер запущен через npm start.</div>';
    }
  }

  async function renderSearchPhotos(searchQuery = '') {
    const list = document.querySelector('#searchPhotoList');
    const photoMessage = document.querySelector('#searchPhotoMessage');
    const user = getCurrentUser();
    const isAdmin = user && user.role === 'admin';
    if (!list) return;

    list.innerHTML = '<p class="placeholder">Загрузка фотографий...</p>';

    try {
      const url = searchQuery ? '/api/search-photos?q=' + encodeURIComponent(searchQuery) : '/api/search-photos';
      const photos = await requestJson(url);

      if (!photos.length) {
        list.innerHTML = '<p class="placeholder">Загруженных фото пока нет.</p>';
        return;
      }

      list.innerHTML = photos.map(function (photo) {
        const created = photo.created_at ? new Date(photo.created_at).toLocaleString('ru-RU') : '';
        const deleteButton = isAdmin
          ? '<button class="btn btn-danger btn-small" type="button" data-delete-search-photo="' + escapeHtml(photo.id) + '">Удалить фото</button>'
          : '';
        return `
          <article class="card post-card">
            <img class="post-image" src="${escapeHtml(photo.image_path)}" alt="Загруженное фото">
            <div class="post-meta">${escapeHtml(photo.tags || 'Без ключевых слов')} · ${escapeHtml(created)}</div>
            <h3>${escapeHtml(photo.title)}</h3>
            <p>${escapeHtml(photo.description || 'Описание не указано')}</p>
            ${deleteButton ? '<div class="card-actions">' + deleteButton + '</div>' : ''}
          </article>`;
      }).join('');

      list.querySelectorAll('[data-delete-search-photo]').forEach(function (button) {
        button.addEventListener('click', async function () {
          const id = button.getAttribute('data-delete-search-photo');
          if (!id) return;
          if (!confirm('Удалить это фото из поиска? Файл тоже будет удалён из uploads/search.')) return;

          try {
            button.disabled = true;
            button.textContent = 'Удаляю...';
            await requestJson('/api/search-photos/' + encodeURIComponent(id), {
              method: 'DELETE',
              body: JSON.stringify({ userEmail: user ? user.email : '' })
            });
            setMessage(photoMessage, 'Фото удалено из SQLite и из папки uploads/search.');
            renderSearchPhotos(searchQuery);
          } catch (error) {
            setMessage(photoMessage, error.message, true);
            button.disabled = false;
            button.textContent = 'Удалить фото';
          }
        });
      });
    } catch (error) {
      list.innerHTML = '<div class="notice error">Не удалось загрузить фотографии. Запустите сервер через npm start.</div>';
    }
  }

  function setupSearchPage() {
    const form = document.querySelector('#siteSearchForm');
    const input = document.querySelector('#siteSearchQuery');
    const photoForm = document.querySelector('#searchPhotoForm');
    const photoMessage = document.querySelector('#searchPhotoMessage');

    if (!form && !photoForm && !document.querySelector('#searchPhotoList')) return;

    const params = new URLSearchParams(location.search);
    const initialQuery = params.get('q') || '';
    if (input) input.value = initialQuery;
    renderSiteSearch(initialQuery);
    renderSearchPhotos(initialQuery);

    if (form && input) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        const query = input.value.trim();
        renderSiteSearch(query);
        renderSearchPhotos(query);
        const newUrl = query ? location.pathname + '?q=' + encodeURIComponent(query) : location.pathname;
        history.replaceState(null, '', newUrl);
      });
    }

    if (photoForm) {
      photoForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const data = formDataObject(photoForm);
        const fileInput = photoForm.querySelector('#searchPhotoFile');
        const file = fileInput && fileInput.files ? fileInput.files[0] : null;

        if (!data.title || !file) {
          setMessage(photoMessage, 'Введите название и выберите фото.', true);
          return;
        }

        try {
          setMessage(photoMessage, 'Загружаю фото...');
          const imageData = await fileToDataUrl(file);

          await requestJson('/api/search-photos', {
            method: 'POST',
            body: JSON.stringify({
              title: String(data.title || '').trim(),
              description: String(data.description || '').trim(),
              tags: String(data.tags || '').trim(),
              imageData,
              imageName: file ? file.name : ''
            })
          });

          setMessage(photoMessage, 'Фото сохранено. Теперь оно участвует в поиске.');
          photoForm.reset();
          const query = input ? input.value.trim() : '';
          renderSiteSearch(query);
          renderSearchPhotos(query);
        } catch (error) {
          setMessage(photoMessage, error.message, true);
        }
      });
    }
  }

  async function setupAdminPage() {
    const root = document.querySelector('#adminData');
    const healthBox = document.querySelector('#health');
    if (!root && !healthBox) return;

    function renderSection(title, rows, columns, emptyText) {
      return `
        <div class="content-block">
          <h2>${escapeHtml(title)}</h2>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr>${columns.map(function (column) { return '<th>' + escapeHtml(column.label) + '</th>'; }).join('')}</tr></thead>
              <tbody>${tableRows(rows, columns, emptyText)}</tbody>
            </table>
          </div>
        </div>`;
    }

    try {
      const data = await requestJson('/api/admin/overview');
      if (healthBox) {
        healthBox.className = 'notice';
        healthBox.innerHTML = 'Сервер работает. Файл базы: <b>' + escapeHtml(data.database) + '</b>';
      }

      if (!root) return;

      root.innerHTML =
        renderSection('Пользователи: users', data.users, [
          { label: 'ID', key: 'id' },
          { label: 'Email', key: 'email' },
          { label: 'Роль', key: 'role' },
          { label: 'Имя', key: 'name' },
          { label: 'Дата', key: 'created_at' }
        ], 'Пользователей нет') +
        renderSection('Регистрации фермеров: farmers', data.farmers, [
          { label: 'ID', key: 'id' },
          { label: 'Имя / хозяйство', key: 'name' },
          { label: 'Email', key: 'email' },
          { label: 'Регион', key: 'region' },
          { label: 'Тип', key: 'farm_type' },
          { label: 'Запрос', key: 'request' },
          { label: 'Дата', key: 'created_at' }
        ], 'Регистраций нет') +
        renderSection('Заявки на помощь: help_requests', data.helpRequests, [
          { label: 'ID', key: 'id' },
          { label: 'Имя', key: 'name' },
          { label: 'Email', key: 'email' },
          { label: 'Категория', key: 'category' },
          { label: 'Описание', key: 'description' },
          { label: 'Статус', key: 'status' },
          { label: 'Дата', key: 'created_at' }
        ], 'Заявок нет') +
        renderSection('Объявления рынка: market_items', data.marketItems, [
          { label: 'ID', key: 'id' },
          { label: 'Товар', key: 'title' },
          { label: 'Категория', key: 'category' },
          { label: 'Цена', key: 'price' },
          { label: 'Объём', key: 'volume' },
          { label: 'Регион', key: 'region' },
          { label: 'Контакт', key: 'contact' },
          { label: 'Описание', key: 'description' }
        ], 'Объявлений нет') +
        renderSection('Сообщения: contact_messages', data.contactMessages, [
          { label: 'ID', key: 'id' },
          { label: 'Имя', key: 'name' },
          { label: 'Email', key: 'email' },
          { label: 'Сообщение', key: 'message' },
          { label: 'Дата', key: 'created_at' }
        ], 'Сообщений нет') +
        renderSection('Посты: posts', data.posts, [
          { label: 'ID', key: 'id' },
          { label: 'Автор', key: 'author_name' },
          { label: 'Email автора', key: 'author_email' },
          { label: 'Заголовок', key: 'title' },
          { label: 'Категория', key: 'category' },
          { label: 'Текст', key: 'content' },
          { label: 'Фото', key: 'image_path' },
          { label: 'Дата', key: 'created_at' }
        ], 'Постов нет') +
        renderSection('Фото поиска: search_photos', data.searchPhotos, [
          { label: 'ID', key: 'id' },
          { label: 'Название', key: 'title' },
          { label: 'Описание', key: 'description' },
          { label: 'Ключевые слова', key: 'tags' },
          { label: 'Файл', key: 'image_path' },
          { label: 'Исходное имя', key: 'image_name' },
          { label: 'Дата', key: 'created_at' }
        ], 'Фотографий нет') +
        renderSection('Бэклог: backlog_items', data.backlogItems, [
          { label: 'ID', key: 'id' },
          { label: 'Задача', key: 'title' },
          { label: 'Описание', key: 'description' },
          { label: 'Статус', key: 'status' }
        ], 'Задач нет');
    } catch (error) {
      if (healthBox) {
        healthBox.className = 'notice error';
        healthBox.textContent = 'Сервер не отвечает. Запусти сайт через npm start или START_MAC.command.';
      }
      if (root) {
        root.innerHTML = '<div class="notice error">Не удалось загрузить данные из базы.</div>';
      }
    }
  }

  async function setupBacklogPage() {
    const table = document.querySelector('#backlogTable');
    if (!table) return;

    try {
      const items = await requestJson('/api/backlog');
      table.innerHTML = tableRows(items, [
        { label: 'ID', key: 'id' },
        { label: 'Задача', key: 'title' },
        { label: 'Описание', key: 'description' },
        { label: 'Статус', key: 'status' }
      ], 'Бэклог пуст');
    } catch (error) {
      table.innerHTML = '<tr><td colspan="4">Не удалось загрузить бэклог из базы. Запусти сервер через npm start.</td></tr>';
    }
  }

  renderNavigation();
  if (!protectPages()) return;
  setupRegisterForm();
  setupLoginForm();
  setupHelpForm();
  setupMarketForm();
  setupContactForm();
  setupPostsPage();
  setupSearchPage();
  setupAdminPage();
  setupBacklogPage();
})();
