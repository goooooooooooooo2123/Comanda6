#!/bin/bash
cd "$(dirname "$0")"
clear
echo "Go Farmer: запуск сайта с базой данных SQLite"
echo "Папка проекта: $(pwd)"
echo ""
if ! command -v node >/dev/null 2>&1; then
  echo "ОШИБКА: Node.js не установлен."
  echo "Установи Node.js LTS с сайта nodejs.org, потом снова открой этот файл."
  read -p "Нажми Enter для выхода..."
  exit 1
fi
if [ ! -d "node_modules" ]; then
  echo "Устанавливаю зависимости npm..."
  npm install
  if [ $? -ne 0 ]; then
    echo ""
    echo "ОШИБКА: npm install не выполнился. Скопируй текст ошибки и отправь в ChatGPT."
    read -p "Нажми Enter для выхода..."
    exit 1
  fi
fi
echo ""
echo "Запускаю сервер..."
echo "Админ: 111@121 / 0000"
echo "Файл базы: data/go_farmer.sqlite"
echo "Это окно Terminal НЕ закрывай, пока работаешь с сайтом."
echo ""
(sleep 2 && open "http://localhost:3000" && open "http://localhost:3000/pages/login.html") &
npm start
read -p "Нажми Enter для выхода..."
