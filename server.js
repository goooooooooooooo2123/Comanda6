const express = require('express');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_EMAIL = '111@121';
const ADMIN_PASSWORD = '0000';

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const uploadsBaseDir = path.join(__dirname, 'uploads');
const postUploadsDir = path.join(uploadsBaseDir, 'posts');
const searchUploadsDir = path.join(uploadsBaseDir, 'search');
for (const dir of [postUploadsDir, searchUploadsDir]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const dbPath = path.join(dataDir, 'go_farmer.sqlite');
const db = new sqlite3.Database(dbPath);

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

function validateRequired(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) reject(error);
      else resolve(row);
    });
  });
}

function sendServerError(res, error, message = 'Ошибка базы данных') {
  console.error(error);
  res.status(500).json({ error: message });
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function sanitizeFileName(name) {
  return String(name || 'photo')
    .replace(/[^a-zA-Z0-9а-яА-ЯёЁ._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

function saveImageFromDataUrl(imageData, originalName, targetDir = postUploadsDir, publicPrefix = '/uploads/posts') {
  if (!imageData) return null;

  const match = String(imageData).match(/^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    const error = new Error('Фото должно быть изображением JPG, PNG, WEBP или GIF');
    error.statusCode = 400;
    throw error;
  }

  const mime = match[1].toLowerCase();
  const extensionMap = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  const extension = extensionMap[mime];
  const buffer = Buffer.from(match[3], 'base64');

  if (buffer.length > 5 * 1024 * 1024) {
    const error = new Error('Фото слишком большое. Максимум 5 МБ');
    error.statusCode = 400;
    throw error;
  }

  const safeBase = sanitizeFileName(originalName).replace(/\.[^.]+$/, '') || 'photo';
  const fileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}.${extension}`;
  const filePath = path.join(targetDir, fileName);
  fs.writeFileSync(filePath, buffer);
  return `${publicPrefix}/${fileName}`;
}


function deleteUploadedFile(publicPath, allowedDir) {
  if (!publicPath || typeof publicPath !== 'string') return;

  const relativePath = publicPath.replace(/^\//, '');
  const absolutePath = path.resolve(__dirname, relativePath);
  const allowedPath = path.resolve(allowedDir);

  if (!absolutePath.startsWith(allowedPath + path.sep)) return;
  if (fs.existsSync(absolutePath)) fs.unlinkSync(absolutePath);
}

function getRequestUserEmail(req) {
  return normalizeEmail(
    (req.body && req.body.userEmail) ||
    req.headers['x-user-email'] ||
    ''
  );
}

async function initDatabase() {
  await run('PRAGMA foreign_keys = ON');

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS farmers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      region TEXT NOT NULL,
      farm_type TEXT NOT NULL,
      request TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS help_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Новая',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS market_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL,
      volume TEXT,
      region TEXT,
      contact TEXT,
      description TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_name TEXT,
      author_email TEXT,
      title TEXT NOT NULL,
      category TEXT,
      content TEXT NOT NULL,
      image_path TEXT,
      image_name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS search_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      tags TEXT,
      image_path TEXT NOT NULL,
      image_name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS backlog_items (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'В планах'
    )
  `);

  await run(
    `INSERT OR IGNORE INTO users (email, password_hash, role, name) VALUES (?, ?, 'admin', 'Администратор')`,
    [normalizeEmail(ADMIN_EMAIL), hashPassword(ADMIN_PASSWORD)]
  );

  const backlog = [
    ['T-01', 'Каркас сайта', 'Сверстать главную страницу, шапку, подвал и контейнеры.', 'Готово'],
    ['T-02', 'Навигация', 'Добавить ссылки на основные разделы и активные состояния.', 'Готово'],
    ['T-03', 'Регистрация', 'Сохранять регистрацию фермера в SQLite.', 'Готово'],
    ['T-04', 'Авторизация', 'Добавить вход по email и password.', 'Готово'],
    ['T-05', 'Роли', 'Администратору открыть Базу и Бэклог, обычному пользователю закрыть.', 'Готово'],
    ['T-06', 'Заявки на помощь', 'Сохранять обращения фермеров в таблицу help_requests.', 'Готово'],
    ['T-07', 'Рынок продукции', 'Сохранять объявления в таблицу market_items.', 'Готово'],
    ['T-08', 'Контакты', 'Сохранять сообщения обратной связи в contact_messages.', 'Готово'],
    ['T-09', 'Админская база', 'Показывать данные из таблиц на странице База.', 'Готово'],
    ['T-10', 'Поиск и фильтры', 'Добавить фильтрацию по рынку, грантам и базе знаний.', 'В планах'],
    ['T-11', 'Личный кабинет', 'Добавить профиль пользователя и историю заявок.', 'В планах'],
    ['T-12', 'Email-уведомления', 'Отправлять письма о статусе заявки.', 'В планах'],
    ['T-13', 'Посты с фото', 'Добавить публикации фермеров с изображениями и сохранением в SQLite.', 'Готово'],
    ['T-14', 'Поиск по сайту', 'Добавить поиск по постам, рынку и основным разделам сайта.', 'Готово'],
    ['T-15', 'Фото в поиске', 'Разрешить загрузку фотографий на странице поиска и добавить их в поисковую выдачу.', 'Готово'],
    ['T-16', 'Удаление постов', 'Администратор может удалять любые посты, обычный пользователь может удалить только свой пост.', 'Готово'],
    ['T-17', 'Удаление файлов фото', 'При удалении поста или фото поиска сервер удаляет связанный файл из папки uploads.', 'Готово']
  ];

  for (const item of backlog) {
    await run(
      `INSERT OR IGNORE INTO backlog_items (id, title, description, status) VALUES (?, ?, ?, ?)`,
      item
    );
  }
}

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(__dirname));

app.get('/api/health', async (req, res) => {
  try {
    const tables = ['users', 'farmers', 'help_requests', 'market_items', 'contact_messages', 'posts', 'search_photos', 'backlog_items'];
    const counts = {};
    for (const table of tables) {
      const row = await get(`SELECT COUNT(*) AS count FROM ${table}`);
      counts[table] = row.count;
    }
    res.json({ ok: true, database: dbPath, counts });
  } catch (error) {
    sendServerError(res, error, 'Не удалось проверить базу данных');
  }
});

app.get('/api/farmers', async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, name, email, region, farm_type, request, created_at
       FROM farmers
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать регистрации');
  }
});

app.post('/api/farmers', async (req, res) => {
  try {
    const { name, email, password, passwordRepeat, region, farmType, request } = req.body;

    if (!validateRequired(name) || !validateRequired(email) || !validateRequired(password) || !validateRequired(passwordRepeat) || !validateRequired(region) || !validateRequired(farmType)) {
      return res.status(400).json({ error: 'Заполните имя, email, пароль, повтор пароля, регион и тип хозяйства' });
    }

    if (String(password).length < 4) {
      return res.status(400).json({ error: 'Пароль должен быть не короче 4 символов' });
    }

    if (password !== passwordRepeat) {
      return res.status(400).json({ error: 'Пароль и повтор пароля не совпадают' });
    }

    const normalizedEmail = normalizeEmail(email);
    const existing = await get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) return res.status(409).json({ error: 'Пользователь с таким email уже существует' });

    const userResult = await run(
      `INSERT INTO users (email, password_hash, role, name) VALUES (?, ?, 'user', ?)`,
      [normalizedEmail, hashPassword(password), name.trim()]
    );

    const farmerResult = await run(
      `INSERT INTO farmers (user_id, name, email, region, farm_type, request)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userResult.lastID, name.trim(), normalizedEmail, region.trim(), farmType.trim(), String(request || '').trim()]
    );

    res.status(201).json({ id: farmerResult.lastID, userId: userResult.lastID });
  } catch (error) {
    sendServerError(res, error, 'Не удалось сохранить регистрацию');
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!validateRequired(email) || !validateRequired(password)) {
      return res.status(400).json({ error: 'Введите email и password' });
    }

    const normalizedEmail = normalizeEmail(email);
    const user = await get(
      `SELECT id, email, password_hash, role, name FROM users WHERE email = ?`,
      [normalizedEmail]
    );

    if (!user || user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Неверный email или password' });
    }

    res.json({ id: user.id, email: user.email, role: user.role, name: user.name });
  } catch (error) {
    sendServerError(res, error, 'Не удалось выполнить вход');
  }
});

app.get('/api/help-requests', async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, name, email, category, description, status, created_at
       FROM help_requests
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать заявки');
  }
});

app.post('/api/help-requests', async (req, res) => {
  try {
    const { name, email, category, description } = req.body;
    if (!validateRequired(category) || !validateRequired(description)) {
      return res.status(400).json({ error: 'Выберите категорию и опишите проблему' });
    }

    const result = await run(
      `INSERT INTO help_requests (name, email, category, description) VALUES (?, ?, ?, ?)`,
      [String(name || '').trim(), normalizeEmail(email), category.trim(), description.trim()]
    );
    res.status(201).json({ id: result.lastID });
  } catch (error) {
    sendServerError(res, error, 'Не удалось сохранить заявку');
  }
});

app.get('/api/market-items', async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, title, category, price, volume, region, contact, description, is_published, created_at
       FROM market_items
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать объявления');
  }
});

app.post('/api/market-items', async (req, res) => {
  try {
    const { title, category, price, volume, region, contact, description } = req.body;
    if (!validateRequired(title) || !validateRequired(category)) {
      return res.status(400).json({ error: 'Заполните название товара и категорию' });
    }

    const normalizedPrice = price === '' || price === undefined || price === null ? null : Number(price);
    if (normalizedPrice !== null && Number.isNaN(normalizedPrice)) {
      return res.status(400).json({ error: 'Цена должна быть числом' });
    }

    const result = await run(
      `INSERT INTO market_items (title, category, price, volume, region, contact, description, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [title.trim(), category.trim(), normalizedPrice, String(volume || '').trim(), String(region || '').trim(), String(contact || '').trim(), String(description || '').trim()]
    );
    res.status(201).json({ id: result.lastID });
  } catch (error) {
    sendServerError(res, error, 'Не удалось сохранить объявление');
  }
});

app.get('/api/contact-messages', async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, name, email, message, created_at
       FROM contact_messages
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать сообщения');
  }
});

app.post('/api/contact-messages', async (req, res) => {
  try {
    const { name, email, message } = req.body;
    if (!validateRequired(name) || !validateRequired(message)) {
      return res.status(400).json({ error: 'Введите имя и сообщение' });
    }

    const result = await run(
      `INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)`,
      [name.trim(), normalizeEmail(email), message.trim()]
    );
    res.status(201).json({ id: result.lastID });
  } catch (error) {
    sendServerError(res, error, 'Не удалось сохранить сообщение');
  }
});


app.get('/api/posts', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    let rows;

    if (q) {
      const pattern = `%${q}%`;
      rows = await all(
        `SELECT id, author_name, author_email, title, category, content, image_path, image_name, created_at
         FROM posts
         WHERE title LIKE ? OR content LIKE ? OR category LIKE ? OR author_name LIKE ? OR author_email LIKE ?
         ORDER BY id DESC`,
        [pattern, pattern, pattern, pattern, pattern]
      );
    } else {
      rows = await all(
        `SELECT id, author_name, author_email, title, category, content, image_path, image_name, created_at
         FROM posts
         ORDER BY id DESC`
      );
    }

    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать посты');
  }
});

app.post('/api/posts', async (req, res) => {
  try {
    const { authorName, authorEmail, title, category, content, imageData, imageName } = req.body;

    if (!validateRequired(title) || !validateRequired(content)) {
      return res.status(400).json({ error: 'Заполните заголовок и текст поста' });
    }

    let imagePath = null;
    if (imageData) {
      imagePath = saveImageFromDataUrl(imageData, imageName);
    }

    const result = await run(
      `INSERT INTO posts (author_name, author_email, title, category, content, image_path, image_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(authorName || '').trim(),
        normalizeEmail(authorEmail),
        title.trim(),
        String(category || '').trim(),
        content.trim(),
        imagePath,
        String(imageName || '').trim()
      ]
    );

    res.status(201).json({ id: result.lastID, imagePath });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    sendServerError(res, error, 'Не удалось сохранить пост');
  }
});



app.delete('/api/posts/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный ID поста' });
    }

    const post = await get('SELECT id, author_email, image_path FROM posts WHERE id = ?', [id]);
    if (!post) return res.status(404).json({ error: 'Пост не найден' });

    const requestUserEmail = getRequestUserEmail(req);
    const user = requestUserEmail ? await get('SELECT id, email, role FROM users WHERE email = ?', [requestUserEmail]) : null;
    const isAdmin = user && user.role === 'admin';
    const isAuthor = user && post.author_email && normalizeEmail(post.author_email) === user.email;

    if (!isAdmin && !isAuthor) {
      return res.status(403).json({ error: 'Удалить пост может только администратор или автор поста' });
    }

    await run('DELETE FROM posts WHERE id = ?', [id]);
    deleteUploadedFile(post.image_path, postUploadsDir);

    res.json({ ok: true, deletedId: id });
  } catch (error) {
    sendServerError(res, error, 'Не удалось удалить пост');
  }
});

app.get('/api/search-photos', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    let rows;

    if (q) {
      const pattern = `%${q}%`;
      rows = await all(
        `SELECT id, title, description, tags, image_path, image_name, created_at
         FROM search_photos
         WHERE title LIKE ? OR description LIKE ? OR tags LIKE ? OR image_name LIKE ?
         ORDER BY id DESC
         LIMIT 50`,
        [pattern, pattern, pattern, pattern]
      );
    } else {
      rows = await all(
        `SELECT id, title, description, tags, image_path, image_name, created_at
         FROM search_photos
         ORDER BY id DESC
         LIMIT 50`
      );
    }

    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать фотографии поиска');
  }
});

app.post('/api/search-photos', async (req, res) => {
  try {
    const { title, description, tags, imageData, imageName } = req.body;

    if (!validateRequired(title)) {
      return res.status(400).json({ error: 'Введите название фото' });
    }

    if (!imageData) {
      return res.status(400).json({ error: 'Выберите фото для загрузки' });
    }

    const imagePath = saveImageFromDataUrl(imageData, imageName, searchUploadsDir, '/uploads/search');

    const result = await run(
      `INSERT INTO search_photos (title, description, tags, image_path, image_name)
       VALUES (?, ?, ?, ?, ?)`,
      [
        title.trim(),
        String(description || '').trim(),
        String(tags || '').trim(),
        imagePath,
        String(imageName || '').trim()
      ]
    );

    res.status(201).json({ id: result.lastID, imagePath });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    sendServerError(res, error, 'Не удалось сохранить фото поиска');
  }
});


app.delete('/api/search-photos/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный ID фото' });
    }

    const requestUserEmail = getRequestUserEmail(req);
    const user = requestUserEmail ? await get('SELECT id, email, role FROM users WHERE email = ?', [requestUserEmail]) : null;
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Удалять фото поиска может только администратор' });
    }

    const photo = await get('SELECT id, image_path FROM search_photos WHERE id = ?', [id]);
    if (!photo) return res.status(404).json({ error: 'Фото не найдено' });

    await run('DELETE FROM search_photos WHERE id = ?', [id]);
    deleteUploadedFile(photo.image_path, searchUploadsDir);

    res.json({ ok: true, deletedId: id });
  } catch (error) {
    sendServerError(res, error, 'Не удалось удалить фото поиска');
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ query: q, results: [] });

    const pattern = `%${q}%`;
    const [posts, marketItems, searchPhotos] = await Promise.all([
      all(
        `SELECT id, title, category, content, author_name, image_path, created_at
         FROM posts
         WHERE title LIKE ? OR content LIKE ? OR category LIKE ? OR author_name LIKE ?
         ORDER BY id DESC
         LIMIT 20`,
        [pattern, pattern, pattern, pattern]
      ),
      all(
        `SELECT id, title, category, description, region, price, created_at
         FROM market_items
         WHERE title LIKE ? OR category LIKE ? OR description LIKE ? OR region LIKE ?
         ORDER BY id DESC
         LIMIT 20`,
        [pattern, pattern, pattern, pattern]
      ),
      all(
        `SELECT id, title, description, tags, image_path, image_name, created_at
         FROM search_photos
         WHERE title LIKE ? OR description LIKE ? OR tags LIKE ? OR image_name LIKE ?
         ORDER BY id DESC
         LIMIT 20`,
        [pattern, pattern, pattern, pattern]
      )
    ]);

    const staticPages = [
      { type: 'Страница', title: 'Главная', text: 'Сайт помощи фермерам, поддержка, заявки, рынок, гранты, база знаний.', url: '/index.html' },
      { type: 'Страница', title: 'Регистрация', text: 'Регистрация фермера, хозяйство, регион, тип хозяйства, запрос помощи.', url: '/pages/register.html' },
      { type: 'Страница', title: 'Помощь', text: 'Заявки на консультацию, технику, семена, ветеринарную помощь и юридическую поддержку.', url: '/pages/help.html' },
      { type: 'Страница', title: 'Гранты', text: 'Гранты, субсидии, программы поддержки, региональные меры.', url: '/pages/grants.html' },
      { type: 'Страница', title: 'Рынок продукции', text: 'Объявления о продаже овощей, молока, зерна, мяса, мёда и другой продукции.', url: '/pages/market.html' },
      { type: 'Страница', title: 'База знаний', text: 'Материалы по почве, хранению урожая, продаже продукции и сезонным работам.', url: '/pages/knowledge.html' },
      { type: 'Страница', title: 'Контакты', text: 'Обратная связь и сообщения администрации сайта.', url: '/pages/contacts.html' },
      { type: 'Страница', title: 'Посты', text: 'Публикации фермеров, фото, новости хозяйств и обсуждения.', url: '/pages/posts.html' }
    ].filter((page) => (page.title + ' ' + page.text).toLowerCase().includes(q.toLowerCase()));

    const results = [
      ...posts.map((post) => ({
        type: 'Пост',
        title: post.title,
        text: post.content,
        meta: [post.category, post.author_name].filter(Boolean).join(' · '),
        image: post.image_path,
        url: `/pages/posts.html?q=${encodeURIComponent(q)}`,
        created_at: post.created_at
      })),
      ...marketItems.map((item) => ({
        type: 'Рынок',
        title: item.title,
        text: item.description || item.category || '',
        meta: [item.category, item.region, item.price !== null && item.price !== undefined ? item.price + ' ₽' : ''].filter(Boolean).join(' · '),
        url: '/pages/market.html',
        created_at: item.created_at
      })),
      ...searchPhotos.map((photo) => ({
        type: 'Фото',
        title: photo.title,
        text: photo.description || photo.tags || photo.image_name || '',
        meta: [photo.tags, photo.image_name].filter(Boolean).join(' · '),
        image: photo.image_path,
        url: `/pages/search.html?q=${encodeURIComponent(q)}`,
        created_at: photo.created_at
      })),
      ...staticPages
    ];

    res.json({ query: q, results });
  } catch (error) {
    sendServerError(res, error, 'Не удалось выполнить поиск');
  }
});

app.get('/api/backlog', async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, title, description, status
       FROM backlog_items
       ORDER BY id ASC`
    );
    res.json(rows);
  } catch (error) {
    sendServerError(res, error, 'Не удалось прочитать бэклог');
  }
});

app.get('/api/admin/overview', async (req, res) => {
  try {
    const [users, farmers, helpRequests, marketItems, contactMessages, posts, searchPhotos, backlogItems] = await Promise.all([
      all(`SELECT id, email, role, name, created_at FROM users ORDER BY id DESC`),
      all(`SELECT id, name, email, region, farm_type, request, created_at FROM farmers ORDER BY id DESC`),
      all(`SELECT id, name, email, category, description, status, created_at FROM help_requests ORDER BY id DESC`),
      all(`SELECT id, title, category, price, volume, region, contact, description, created_at FROM market_items ORDER BY id DESC`),
      all(`SELECT id, name, email, message, created_at FROM contact_messages ORDER BY id DESC`),
      all(`SELECT id, author_name, author_email, title, category, content, image_path, created_at FROM posts ORDER BY id DESC`),
      all(`SELECT id, title, description, tags, image_path, image_name, created_at FROM search_photos ORDER BY id DESC`),
      all(`SELECT id, title, description, status FROM backlog_items ORDER BY id ASC`)
    ]);
    res.json({ users, farmers, helpRequests, marketItems, contactMessages, posts, searchPhotos, backlogItems, database: dbPath });
  } catch (error) {
    sendServerError(res, error, 'Не удалось загрузить данные администратора');
  }
});

app.delete('/api/farmers', async (req, res) => {
  try {
    await run('DELETE FROM farmers');
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, error, 'Не удалось удалить регистрации');
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Go Farmer запущен: http://localhost:${PORT}`);
      console.log(`База данных SQLite: ${dbPath}`);
      console.log(`Админ: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
    });
  })
  .catch((error) => {
    console.error('Не удалось создать базу данных:', error);
    process.exit(1);
  });
