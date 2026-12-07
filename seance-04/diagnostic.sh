#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

course_repository='oseequenum/devops-m1'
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

compose_valid() { docker compose config --quiet; }

tests_pass() { (cd "services/$1" && [ -d node_modules ] && npm test); }

working_tree_clean() { [ -z "$(git status --porcelain)" ]; }

main_pushed() {
  git fetch --quiet origin main && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]
}

personal_origin() {
  local url
  url="$(git remote get-url origin)" && ! printf '%s' "$url" | grep -qi "$course_repository"
}

course_remote() { git remote get-url cours | grep -qi "$course_repository"; }

project_path() {
  git remote get-url origin | sed -E 's#^(git@|https?://)gitlab\.com[:/]##; s#\.git$##'
}

project_public() {
  local path
  path="$(project_path)" && [ -n "$path" ] && curl -fsS "https://gitlab.com/api/v4/projects/${path//\//%2F}"
}

printf 'Diagnostic, séance 4\n'
check "docker présent et moteur actif"                               docker info
check "compose.yml présent à la racine (séance 3)"                   test -f compose.yml
check "nginx/nginx.conf présent (séance 3)"                          test -f nginx/nginx.conf
check ".env.example présent (séance 3)"                              test -f .env.example
check ".env présent (cp .env.example .env)"                          test -f .env
check "services/products/Dockerfile présent (séance 2)"              test -f services/products/Dockerfile
check "services/orders/Dockerfile présent (séance 2)"                test -f services/orders/Dockerfile
check "docker compose config valide le fichier"                      compose_valid
check "node présent"                                                 command -v node
check "tests products verts en local (npm install puis npm test)"    tests_pass products
check "tests orders verts en local (npm install puis npm test)"      tests_pass orders
check "remote origin pointe vers votre dépôt personnel"              personal_origin
check "remote cours pointe vers le dépôt du cours"                   course_remote
check "arbre de travail propre (tout est commité)"                   working_tree_clean
check "main locale identique à origin/main (tout est poussé)"        main_pushed
check "projet GitLab accessible publiquement"                        project_public

printf '\n'
if [ "$failures" -gt 0 ]; then
  printf 'Bilan : %s/%s, %s point(s) à corriger.\n' "$((total - failures))" "$total" "$failures"
  exit 1
fi
printf 'Bilan : %s/%s, poste prêt.\n' "$total" "$total"
