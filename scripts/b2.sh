#!/usr/bin/env bash
# Envio e conferência das cópias na Backblaze B2, pela API nativa (curl + jq,
# já instalados no runner do GitHub). Usa os segredos B2_KEY_ID,
# B2_APPLICATION_KEY e B2_BUCKET (chave só deste bucket, leitura e escrita).
#
#   scripts/b2.sh enviar <prefixo> <dias> <arquivo>...   envia com bloqueio (compliance) por <dias>
#   scripts/b2.sh limpar                                 apaga o que já venceu (diario 30, semanal 90, mensal 365)
#   scripts/b2.sh baixar-ultima <pasta>                  baixa a cópia mais recente (os arquivos da mesma execução)
#
# Roda no repositório público: não escreva no log nada dos dados das lojas
# (só nomes de arquivo e datas).
set -euo pipefail

: "${B2_KEY_ID:?falta o segredo B2_KEY_ID}"
: "${B2_APPLICATION_KEY:?falta o segredo B2_APPLICATION_KEY}"
: "${B2_BUCKET:?falta o segredo B2_BUCKET}"

# Prazo de guarda de cada tipo de cópia, em dias (o mesmo dos artefatos).
declare -A RETENCAO=([diario]=30 [semanal]=90 [mensal]=365)

autenticar() {
  local auth
  auth=$(curl -fsS -u "$B2_KEY_ID:$B2_APPLICATION_KEY" https://api.backblazeb2.com/b2api/v2/b2_authorize_account)
  ACCOUNT=$(jq -r .accountId <<<"$auth")
  API=$(jq -r .apiUrl <<<"$auth")
  DOWNLOAD=$(jq -r .downloadUrl <<<"$auth")
  TOKEN=$(jq -r .authorizationToken <<<"$auth")
  CAPACIDADES=$(jq -r '.allowed.capabilities | join(",")' <<<"$auth")
  BUCKET_ID=$(chamar b2_list_buckets "$(jq -n --arg a "$ACCOUNT" --arg b "$B2_BUCKET" '{accountId:$a,bucketName:$b}')" | jq -r '.buckets[0].bucketId // empty')
  if [ -z "$BUCKET_ID" ]; then echo "::error::Bucket $B2_BUCKET não encontrado com esta chave."; exit 1; fi
}

chamar() { # chamar <operação> <json>
  curl -fsS -X POST "$API/b2api/v2/$1" -H "Authorization: $TOKEN" -H 'Content-Type: application/json' -d "$2"
}

# Apagamento automático pela B2 (lifecycle): esconde depois do prazo e apaga um
# dia depois. Só funciona se a chave puder alterar o bucket (writeBuckets);
# senão, o "limpar" abaixo faz o mesmo papel a cada cópia.
ajustar_ciclo_de_vida() {
  if [[ ",$CAPACIDADES," != *",writeBuckets,"* ]]; then
    echo "Chave sem writeBuckets: o apagamento das vencidas é feito pela própria cópia diária."
    return 0
  fi
  local regras='[]' tipo
  for tipo in diario semanal mensal; do
    regras=$(jq --arg p "$tipo/" --argjson d "$((RETENCAO[$tipo] + 1))" \
      '. + [{fileNamePrefix:$p, daysFromUploadingToHiding:$d, daysFromHidingToDeleting:1}]' <<<"$regras")
  done
  chamar b2_update_bucket "$(jq -n --arg a "$ACCOUNT" --arg b "$BUCKET_ID" --argjson r "$regras" \
    '{accountId:$a,bucketId:$b,lifecycleRules:$r}')" > /dev/null
  echo "Ciclo de vida do bucket conferido (30, 90 e 365 dias)."
}

enviar() { # enviar <prefixo> <dias> <arquivo>...
  local prefixo=$1 dias=$2; shift 2
  local ate=$(( ($(date +%s) + dias * 86400) * 1000 ))
  local up url utoken f nome sha resp modo
  up=$(chamar b2_get_upload_url "$(jq -n --arg b "$BUCKET_ID" '{bucketId:$b}')")
  url=$(jq -r .uploadUrl <<<"$up"); utoken=$(jq -r .authorizationToken <<<"$up")
  for f in "$@"; do
    nome="$prefixo/$(basename "$f")"
    sha=$(sha1sum "$f" | cut -d' ' -f1)
    resp=$(curl -fsS -X POST "$url" -H "Authorization: $utoken" -H "X-Bz-File-Name: $nome" \
      -H 'Content-Type: application/octet-stream' -H "X-Bz-Content-Sha1: $sha" \
      -H 'X-Bz-File-Retention-Mode: compliance' -H "X-Bz-File-Retention-Retain-Until-Timestamp: $ate" \
      --data-binary "@$f")
    modo=$(jq -r '.fileRetention.value.mode // "nenhum"' <<<"$resp")
    if [ "$modo" != "compliance" ]; then
      echo "::error::$nome foi enviado sem bloqueio (Object Lock do bucket desligado?)."; exit 1
    fi
    echo "Enviado $nome, bloqueado até $(date -u -d "@$((ate / 1000))" +%d/%m/%Y)."
  done
}

listar() { # listar: nome;uploadTimestamp;fileId de todas as versões
  local proximo='null' proximo_id='null' pagina
  while :; do
    pagina=$(chamar b2_list_file_versions "$(jq -n --arg b "$BUCKET_ID" --argjson n "$proximo" --argjson i "$proximo_id" \
      '{bucketId:$b,maxFileCount:1000} + (if $n then {startFileName:$n} else {} end) + (if $i then {startFileId:$i} else {} end)')")
    jq -r '.files[] | select(.action=="upload") | "\(.fileName);\(.uploadTimestamp);\(.fileId)"' <<<"$pagina"
    proximo=$(jq '.nextFileName' <<<"$pagina"); proximo_id=$(jq '.nextFileId' <<<"$pagina")
    [ "$proximo" = null ] && break
  done
}

limpar() {
  local agora=$(( $(date +%s) * 1000 )) nome ts id tipo dias apagados=0
  while IFS=';' read -r nome ts id; do
    tipo=${nome%%/*}; dias=${RETENCAO[$tipo]:-}
    [ -z "$dias" ] && continue
    if [ $(( agora - ts )) -gt $(( (dias + 1) * 86400000 )) ]; then
      chamar b2_delete_file_version "$(jq -n --arg n "$nome" --arg i "$id" '{fileName:$n,fileId:$i}')" > /dev/null
      apagados=$((apagados + 1))
    fi
  done < <(listar)
  echo "Cópias vencidas apagadas da B2: $apagados."
}

baixar_ultima() { # baixar_ultima <pasta>
  local pasta=$1 versoes ultima nome n=0
  versoes=$(listar)
  ultima=$(sort -t';' -k2,2n <<<"$versoes" | tail -1 | cut -d';' -f1)
  if [ -z "$ultima" ]; then echo "::error::Nenhuma cópia na B2."; exit 1; fi
  ultima=$(dirname "$ultima")
  echo "Cópia mais recente na B2: $ultima"
  mkdir -p "$pasta"
  while IFS=';' read -r nome _ _; do
    [ "$(dirname "$nome")" = "$ultima" ] || continue
    curl -fsS -H "Authorization: $TOKEN" -o "$pasta/$(basename "$nome")" "$DOWNLOAD/file/$B2_BUCKET/$nome"
    n=$((n + 1))
  done <<<"$versoes"
  echo "Baixados da B2: $n arquivos."
  [ "$n" -gt 0 ]
}

autenticar
case "${1:-}" in
  enviar) shift; ajustar_ciclo_de_vida; enviar "$@" ;;
  limpar) limpar ;;
  baixar-ultima) shift; baixar_ultima "$@" ;;
  *) echo "uso: $0 enviar|limpar|baixar-ultima"; exit 2 ;;
esac
