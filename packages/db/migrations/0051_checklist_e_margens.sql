-- 0051 · Configurações (protótipo, tela 8): abas Checklist de entrada e
-- Margens-alvo. Só acrescenta; nada que já existe muda.
--
-- * checklist_item: o que a loja mudou no checklist da troca/compra de usado
--   ('troca') e no da OS ('os'). Item padrão (chave do sistema, rótulo nulo):
--   ligado/desligado e, na troca, obrigatório. Item próprio (chave p1 a p15,
--   com rótulo). Sem linha, o item padrão vale como veio (core: checklist.ts).
--   A conta desvinculada ('conta') nunca tem linha: continua sempre
--   obrigatória, e a venda e a compra seguem conferindo no banco.
-- * os_publica devolve também os nomes dos itens próprios do checklist da OS.
-- * margem_alvo: margem sobre o preço que a loja quer em cada categoria
--   (condição do aparelho ou tipo de produto). Sem linha, vale o padrão do
--   core (margem-alvo.ts).

CREATE TABLE checklist_item (
  id           uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  empresa_id   uuid NOT NULL REFERENCES empresa (id),
  uso          text NOT NULL CHECK (uso IN ('troca', 'os')),
  chave        text NOT NULL,
  rotulo       text,
  obrigatorio  boolean NOT NULL DEFAULT false,
  ativo        boolean NOT NULL DEFAULT true,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, id),
  UNIQUE (empresa_id, uso, chave),
  -- item próprio: p1 a p15 com nome; item padrão: chave do sistema sem nome.
  -- O teste checklist.test.ts do core confere as listas com o core.
  CONSTRAINT checklist_item_chave_valida CHECK (
    (chave ~ '^p([1-9]|1[0-5])$' AND rotulo IS NOT NULL AND length(rotulo) BETWEEN 1 AND 60 AND rotulo = btrim(rotulo))
    OR (rotulo IS NULL AND uso = 'troca' AND chave IN ('liga', 'tela', 'biometria', 'cameras', 'audio', 'botoes', 'sinal') -- checklist:troca
    )
    OR (rotulo IS NULL AND uso = 'os' AND chave IN ('liga', 'tela', 'toque', 'cameras', 'audio', 'carrega', 'biometria', 'sinal', 'molhado', 'botoes', 'carcaca') -- checklist:os
    )
  ),
  CONSTRAINT checklist_item_obrigatorio_so_troca CHECK (uso = 'troca' OR NOT obrigatorio)
);
CREATE UNIQUE INDEX checklist_item_rotulo ON checklist_item (empresa_id, uso, lower(rotulo)) WHERE rotulo IS NOT NULL;

ALTER TABLE checklist_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_item FORCE ROW LEVEL SECURITY;
CREATE POLICY checklist_item_da_empresa ON checklist_item
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

-- Sem DELETE e sem trocar chave ou nome: o que foi conferido nas trocas e OS
-- antigas continua com o mesmo nome. Item que não serve mais é desligado.
GRANT SELECT, INSERT ON checklist_item TO gestorcell_app;
GRANT UPDATE (obrigatorio, ativo) ON checklist_item TO gestorcell_app;

CREATE TABLE margem_alvo (
  empresa_id     uuid NOT NULL REFERENCES empresa (id),
  categoria      text NOT NULL CHECK (categoria IN ('lacrado', 'seminovo', 'usado', 'acessorio', 'peca', 'outro')),
  margem_bps     integer NOT NULL CONSTRAINT margem_alvo_valida CHECK (margem_bps BETWEEN 0 AND 9000),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, categoria)
);

ALTER TABLE margem_alvo ENABLE ROW LEVEL SECURITY;
ALTER TABLE margem_alvo FORCE ROW LEVEL SECURITY;
CREATE POLICY margem_alvo_da_empresa ON margem_alvo
  USING (empresa_id = empresa_atual()) WITH CHECK (empresa_id = empresa_atual());

GRANT SELECT, INSERT ON margem_alvo TO gestorcell_app;
GRANT UPDATE (margem_bps, atualizado_em) ON margem_alvo TO gestorcell_app;

-- Link do cliente (/acompanhar): o comprovante mostra também os itens
-- próprios do checklist da OS. Igual à 0027, com 'checklist_proprios'
-- (chave → nome) a mais.
CREATE OR REPLACE FUNCTION os_publica(p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_empresa uuid;
  v_os      uuid;
  v_r       jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.os_token', p_token, true);
  SELECT empresa_id, id INTO v_empresa, v_os FROM os WHERE acompanhar_token = p_token;
  IF NOT FOUND THEN
    PERFORM set_config('app.os_token', '', true);
    RETURN NULL;
  END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  SELECT jsonb_build_object(
    'loja', jsonb_build_object('nome', e.nome, 'cnpj', e.cnpj, 'endereco', e.endereco, 'whatsapp', e.whatsapp, 'dias_retirada', e.os_dias_retirada),
    'numero', o.numero, 'tipo', o.tipo, 'status', o.status,
    'quando', to_char(o.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
    'cliente', c.nome, 'aparelho', o.aparelho, 'imei', o.imei, 'serial', o.serial,
    'defeitos', to_jsonb(o.defeitos), 'relato', o.relato, 'checklist', o.checklist, 'acessorios', o.acessorios,
    'risco', o.risco, 'previsao', to_char(o.previsao, 'DD/MM/YYYY'), 'tem_senha', o.senha_tipo <> 'nenhuma',
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status_para,
                    'quando', to_char(h.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) ORDER BY h.id), '[]')
                  FROM os_historico h WHERE h.os_id = o.id AND h.status_para IS NOT NULL),
    'orcamento', CASE WHEN o.orcamento_enviado_em IS NOT NULL THEN os_orcamento_json(o.id) END,
    'entrega', os_entrega_json(o.id),
    'sinal', CASE WHEN o.sinal_valor IS NOT NULL THEN jsonb_build_object('valor', o.sinal_valor, 'forma', o.sinal_forma,
               'quando', to_char(o.sinal_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')) END,
    'pix', CASE WHEN e.pix_chave IS NOT NULL AND e.sinal_bps > 0 THEN jsonb_build_object('chave', e.pix_chave,
             'nome', coalesce(e.pix_nome, left(e.nome, 25)), 'cidade', coalesce(e.pix_cidade, ''), 'sinal_bps', e.sinal_bps) END,
    'checklist_proprios', (SELECT coalesce(jsonb_object_agg(ci.chave, ci.rotulo), '{}') FROM checklist_item ci
                            WHERE ci.empresa_id = o.empresa_id AND ci.uso = 'os' AND ci.rotulo IS NOT NULL))
    INTO v_r
    FROM os o JOIN empresa e ON e.id = o.empresa_id JOIN pessoa c ON c.empresa_id = o.empresa_id AND c.id = o.cliente_id
   WHERE o.id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM set_config('app.os_token', '', true);
  RETURN v_r;
END
$$;

DO $$
BEGIN
  IF to_regclass('controle.migracao') IS NOT NULL THEN
    INSERT INTO controle.migracao (versao) VALUES ('0051_checklist_e_margens') ON CONFLICT DO NOTHING;
  END IF;
END
$$;
