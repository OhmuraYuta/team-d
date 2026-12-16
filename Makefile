PROD_COMPOSE := docker compose --env-file .env.prod -f docker-compose.prod.yml

.PHONY: up down prod-check-env prod-build prod-up prod-down prod-logs prod-seed

up:
	@docker compose up -d && npm run dev

down:
	@docker compose down

prod-check-env:
	@test -f .env.prod || (echo "Error: .env.prod が見つかりません。cp .env.prod.example .env.prod で作成してください。" >&2 && exit 1)

prod-build: prod-check-env
	$(PROD_COMPOSE) build

prod-up: prod-check-env
	$(PROD_COMPOSE) up -d --build

prod-down: prod-check-env
	$(PROD_COMPOSE) down

prod-logs: prod-check-env
	$(PROD_COMPOSE) logs -f app

prod-seed: prod-check-env
	@set -a && . ./.env.prod && set +a && \
	DATABASE_URL="postgresql://$${POSTGRES_USER:-teamd}:$${POSTGRES_PASSWORD}@127.0.0.1:$${POSTGRES_PORT:-5433}/$${POSTGRES_DB:-teamd_prod}" \
	npx tsx scripts/seed.ts
