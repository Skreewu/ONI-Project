# ONI-Project — Микросервисная архитектура на NestJS

Учебный проект по книге Ю. Поповой «Node.js: разработка приложений в микросервисной архитектуре с нуля».

## Сервисы и инфраструктура

| Компонент | Назначение | Порт | Swagger / UI |
| :--- | :--- | :---: | :--- |
| `account` | Пользователи, пароли (`argon2`), балансы, мягкое удаление | `9000` | `http://localhost:9000/api/account/docs` |
| `auth` | Аутентификация, выпуск и обновление JWT (`access`/`refresh`), кэш в Redis | `9001` | `http://localhost:9001/api/auth/docs` |
| `transaction` | Финансовые операции (`DEPOSIT`, `WITHDRAWL`, `TRANSFER`), Saga через Kafka | `9002` | `http://localhost:9002/api/transaction/docs` |
| `postgres` | PostgreSQL (`account-db`, `transaction-db`) | `5132` | — |
| `redis` / `redis-commander` | Кэширование `login -> userId` и веб-интерфейс | `6379` / `29094` | `http://localhost:29094` |
| `kafka` / `kafka-ui` | Брокер событий (`TransactionSaved`, `BalanceChanged`) | `29092` / `29093` | `http://localhost:29093` |

## Быстрый старт (Docker Compose)

1. Скопируйте шаблоны переменных окружения в корне проекта и заполните пароли/секреты:

```bash
cp .env.example .env
cp .env.account.example .env.account
cp .env.auth.example .env.auth
cp .env.transaction.example .env.transaction
```

2. Соберите и запустите инфраструктуру, миграции и все три микросервиса:

```bash
docker compose up --build -d
```

## Локальная разработка и проверки

Внутри любого из каталогов `account`, `auth` или `transaction`:

```bash
npm ci --legacy-peer-deps
npm run lint
npm test
npm run build
```

Для локального запуска без контейнеризации самих сервисов используйте `.env.example` внутри соответствующего сервиса (`account/.env.example`, `auth/.env.example`, `transaction/.env.example`) и инфраструктуру из `account/docker/docker-compose.yml`.

## Интеграционные тесты

Интеграционные тесты проверяют работу всех трёх сервисов (`account`, `auth`, `transaction`), Swagger, PostgreSQL, Redis и Kafka Saga (`DEPOSIT`, `WITHDRAWL`, `TRANSFER`) и автоматически запускаются в GitHub Actions (`.github/workflows/ci.yml`, джоба `integration`).

Для локального запуска поднимите стек через `docker compose up --build -d` и выполните:

```bash
node --test tests/integration/api.integration.test.mjs
```
