-- Roda como um login membro de anon (o papel da API pública do Supabase).
-- O script de teste imita o Supabase: antes das migrações, concede por padrão
-- tudo a anon e authenticated. Depois das migrações, nada pode estar acessível.
\set ON_ERROR_STOP on
\set QUIET on
\echo '11. a API pública do Supabase (anon/authenticated) não alcança nenhuma tabela nem função nossa'
DO $$
DECLARE
  t text;
BEGIN
  IF NOT pg_has_role(current_user, 'anon', 'MEMBER') THEN
    RAISE EXCEPTION 'este teste precisa rodar como membro de anon';
  END IF;
  FOREACH t IN ARRAY ARRAY['empresa', 'loja', 'perfil', 'usuario', 'pessoa', 'contador', 'entrada',
                           'item_serializado', 'lancamento', 'movimento_estoque', 'auditoria',
                           'marca', 'modelo', 'transicao_status', 'lista_opcao',
                           'produto', 'produto_saldo', 'produto_movimento', 'erro_cliente', 'inventario', 'inventario_leitura', 'importacao_mapa', 'aparelho_foto', 'maquininha', 'caixa', 'caixa_movimento', 'venda', 'venda_item', 'venda_pagamento', 'venda_troca', 'venda_espera', 'os', 'os_historico', 'os_transicao', 'servico', 'os_orcamento_item', 'os_foto', 'lancamento_baixa', 'conta_financeira', 'conta_movimento', 'devolucao', 'devolucao_item', 'orcamento_venda', 'compra_cliente_item', 'compra_desfeita', 'modelo_etiqueta']
  LOOP
    PERFORM teste_esperar_erro(format('SELECT 1 FROM %I LIMIT 1', t), 'permission denied');
  END LOOP;
  PERFORM teste_esperar_erro($q$INSERT INTO marca (nome) VALUES ('X')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT criar_empresa('X', 'Y', 'Z', 'z@exemplo.com', NULL, '[{"chave":"dono","nome":"Dono","permissoes":[]}]')$q$,
                             'permission denied');
  PERFORM teste_esperar_erro($q$SELECT registrar_entrada('{}')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT proximo_numero('venda')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT sessao_por_auth('auth|a')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT * FROM listas_padrao()$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT * FROM modelos_etiqueta_padrao()$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT registrar_venda('{}')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT recibo_publico('x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT cancelar_venda(gen_random_uuid(), 'x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT os_publica('x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT mudar_status_os(gen_random_uuid(), 'pronto', null)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT apagar_dados_exemplo()$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT enviar_orcamento(gen_random_uuid(), 0)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT decidir_orcamento_publico('x', 'aprovado', 0)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT os_orcamento_json(gen_random_uuid())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT entregar_os(gen_random_uuid(), null, null, 0)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT os_entrega_json(gen_random_uuid())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT registrar_sinal_os(gen_random_uuid(), 1, 'pix')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT devolver_sinal_os(gen_random_uuid(), 'x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT baixar_lancamento(gen_random_uuid(), 1, current_date, null)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT cancelar_lancamento(gen_random_uuid())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT criar_conta_financeira('x', 'banco', 0)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT transferir_entre_contas(gen_random_uuid(), gen_random_uuid(), 1, current_date, null)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT baixar_lancamento(gen_random_uuid(), 1, current_date, null, gen_random_uuid())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT criar_modelo_loja('{}')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT devolver_itens('{}')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT receber_no_caixa(gen_random_uuid(), 1, 'pix', null)$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT orcamento_publico('x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT aceitar_orcamento_publico('x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT registrar_compra_cliente('{}')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT desfazer_compra_cliente(gen_random_uuid(), 'x')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT link_recibo_aberto(now())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT link_os_aberto('pronto', now(), now())$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT link_orcamento_aberto(current_date, now())$q$, 'permission denied');
  PERFORM teste_esperar_erro('SELECT em FROM controle.sinal_de_vida', 'permission denied');
END $$;
\echo 'ok: API pública fechada'
