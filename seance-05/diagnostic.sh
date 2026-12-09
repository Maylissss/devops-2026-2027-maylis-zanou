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

project_path() {
  git remote get-url origin | sed -E 's#^(git@|https?://)gitlab\.com[:/]##; s#\.git$##'
}

encoded_path() { local p; p="$(project_path)"; printf '%s' "${p//\//%2F}"; }

personal_origin() {
  local url
  url="$(git remote get-url origin)" && ! printf '%s' "$url" | grep -qi "$course_repository"
}

course_remote() { git remote get-url cours | grep -qi "$course_repository"; }

working_tree_clean() { [ -z "$(git status --porcelain)" ]; }

main_pushed() {
  git fetch --quiet origin main && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]
}

ci_file_has() { grep -Eq "$1" .gitlab-ci.yml; }

last_main_pipeline_passed() {
  curl -fsS "https://gitlab.com/api/v4/projects/$(encoded_path)/pipelines?ref=main&per_page=1" | grep -q '"status":"success"'
}

image_tag_in_registry() {
  local sha
  sha="$(git rev-parse --short=8 HEAD)"
  curl -fsS "https://gitlab.com/api/v4/projects/$(encoded_path)/registry/repositories?tags=true" | grep -q "\"name\":\"$sha\""
}

printf 'Diagnostic, séance 5\n'
check "docker présent et moteur actif"                                 docker info
check ".gitlab-ci.yml présent à la racine (séance 4)"                  test -f .gitlab-ci.yml
check ".gitlab-ci.yml déclare les stages test et build"                ci_file_has '^\s*-\s*(test|build)\s*$'
check "compose.yml et nginx/nginx.conf présents (séance 3)"            test -f compose.yml -a -f nginx/nginx.conf
check ".env présent (cp .env.example .env)"                            test -f .env
check "docker compose config valide le fichier"                        docker compose config --quiet
check "remote origin pointe vers votre dépôt personnel"                personal_origin
check "remote cours pointe vers le dépôt du cours"                     course_remote
check "arbre de travail propre (tout est commité)"                     working_tree_clean
check "main locale identique à origin/main (tout est poussé)"          main_pushed
check "dernière pipeline sur main réussie"                             last_main_pipeline_passed
check "images products et orders au SHA de HEAD dans le registre"     image_tag_in_registry
check "port 8080 libre"                                                bash -c '! (exec 3<>/dev/tcp/127.0.0.1/8080)'

printf '\n'
if [ "$failures" -gt 0 ]; then
  printf 'Bilan : %s/%s, %s point(s) à corriger.\n' "$((total - failures))" "$total" "$failures"
  exit 1
fi
printf 'Bilan : %s/%s, poste prêt.\n' "$total" "$total"
