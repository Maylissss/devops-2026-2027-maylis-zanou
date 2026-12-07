#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

course_repository='oseequenum/devops-m1'
required_disk_kb=$((3 * 1024 * 1024))
total=0
failures=0

check() {
  local label="$1"
  shift
  total=$((total + 1))
  if "$@" >/dev/null 2>&1; then
    printf '  [ok]  %s\n' "$label"
  else
    printf '  [!!]  %s\n' "$label"
    failures=$((failures + 1))
  fi
}

compose_v2() {
  local major
  major="$(docker compose version --short 2>/dev/null | sed 's/^v//' | cut -d. -f1)"
  [ -n "$major" ] && [ "$major" -ge 2 ]
}

disk_space_available() {
  local available_kb
  available_kb="$(df -Pk . | awk 'NR == 2 { for (i = 2; i <= NF; i++) if ($i ~ /^[0-9]+%$/) { print $(i - 1); exit } }')"
  [ "$available_kb" -ge "$required_disk_kb" ]
}

personal_origin() {
  local url
  url="$(git remote get-url origin)" && ! printf '%s' "$url" | grep -qi "$course_repository"
}

course_remote() { git remote get-url cours | grep -qi "$course_repository"; }

no_leftover_containers() {
  docker info >/dev/null 2>&1 && [ -z "$(docker ps -aq --filter name='^/?(products|orders)$')" ]
}

port_free() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1"); }

printf 'Diagnostic, séance 3\n'
check "docker présent"                                               command -v docker
check "moteur Docker actif"                                          docker info
check "docker compose disponible (version 2 ou plus)"                compose_v2
check "image mysql:8.0 présente (docker pull mysql:8.0)"             docker image inspect mysql:8.0
check "image nginx:alpine présente (docker pull nginx:alpine)"       docker image inspect nginx:alpine
check "image node:22-alpine présente (docker pull node:22-alpine)"   docker image inspect node:22-alpine
check "au moins 3 Go d'espace disque libre"                          disk_space_available
check "services/products/Dockerfile présent (séance 2)"              test -f services/products/Dockerfile
check "services/orders/Dockerfile présent (séance 2)"                test -f services/orders/Dockerfile
check "services/products/.dockerignore présent (séance 2)"           test -f services/products/.dockerignore
check "services/orders/.dockerignore présent (séance 2)"             test -f services/orders/.dockerignore
check "remote origin pointe vers votre dépôt personnel"              personal_origin
check "remote cours pointe vers le dépôt du cours"                   course_remote
check "aucun conteneur products ou orders résiduel de la séance 2"   no_leftover_containers
check "port 8080 libre"                                              port_free 8080
check "port 3001 libre"                                              port_free 3001
check "port 3002 libre"                                              port_free 3002

printf '\n'
if [ "$failures" -gt 0 ]; then
  printf 'Bilan : %s/%s, %s point(s) à corriger.\n' "$((total - failures))" "$total" "$failures"
  exit 1
fi
printf 'Bilan : %s/%s, poste prêt.\n' "$total" "$total"
