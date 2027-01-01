#!/bin/sh
# Docker Compose is a plugin or, from Homebrew, a command of its own
docker compose version >/dev/null 2>&1 && exec docker compose -f system/compose.yml "$@"
exec docker-compose -f system/compose.yml "$@"
