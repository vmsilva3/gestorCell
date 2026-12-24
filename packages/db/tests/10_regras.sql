-- Roda como app_teste: membro de gestorcell_app, sem ser dono das tabelas.
-- Cada bloco é uma transação; a empresa da sessão é sempre local (true).
\set ON_ERROR_STOP on
\set QUIET on

\echo '1. sem empresa na sessão não se vê nem se grava nada'
DO $$
BEGIN
  IF current_user NOT IN (SELECT rolname FROM pg_roles r WHERE pg_has_role(r.oid, 'gestorcell_app', 'MEMBER') AND NOT r.rolsuper) THEN
    RAISE EXCEPTION 'os testes precisam rodar como membro não superusuário de gestorcell_app';
  END IF;
  IF (SELECT count(*) FROM empresa) <> 0 OR (SELECT count(*) FROM loja) <> 0 THEN
    RAISE EXCEPTION 'sem empresa na sessão deveria ver zero linhas';
  END IF;
  PERFORM teste_esperar_erro($q$INSERT INTO marca (nome) VALUES ('Nokia')$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT proximo_numero('venda')$q$, 'SEM_EMPRESA');
END $$;

\echo '2. cadastro cria empresa, loja, perfis, usuário e contadores'
SELECT criar_empresa('Mais iPhones', 'Centro', 'Vitor', 'vitor@exemplo.com.br', 'auth|a',
  '[{"chave":"dono","nome":"Dono","permissoes":["inicio.ver","estoque.entrada"]},
    {"chave":"vendedor","nome":"Vendedor","permissoes":["inicio.ver"]}]') AS a \gset
SELECT criar_empresa('Outra Loja', 'Shopping', 'Bia', 'bia@exemplo.com.br', 'auth|b',
  '[{"chave":"dono","nome":"Dono","permissoes":[]}]') AS b \gset
SELECT (:'a'::jsonb) ->> 'empresa_id' AS emp_a, (:'a'::jsonb) ->> 'loja_id' AS loja_a,
       (:'b'::jsonb) ->> 'empresa_id' AS emp_b, (:'b'::jsonb) ->> 'loja_id' AS loja_b \gset
DO $$
BEGIN
  PERFORM teste_esperar_erro($q$SELECT criar_empresa('X', 'Y', 'Z', 'z@exemplo.com', NULL, '[{"chave":"vendedor","nome":"V","permissoes":[]}]')$q$,
                             'PERFIL_DONO_OBRIGATORIO');
END $$;

BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true),
       set_config('teste.loja_b', :'loja_b', true), set_config('teste.loja_a', :'loja_a', true) \gset
\echo '3. cada empresa só enxerga o que é seu'
DO $$
BEGIN
  IF (SELECT count(*) FROM empresa) <> 1 OR (SELECT nome FROM empresa) <> 'Mais iPhones' THEN
    RAISE EXCEPTION 'empresa A deveria ver só a si mesma';
  END IF;
  IF (SELECT count(*) FROM perfil) <> 2 OR (SELECT count(*) FROM usuario) <> 1 OR (SELECT count(*) FROM contador) <> 3 THEN
    RAISE EXCEPTION 'cadastro incompleto da empresa A';
  END IF;
  IF EXISTS (SELECT 1 FROM loja WHERE id = current_setting('teste.loja_b')::uuid) THEN
    RAISE EXCEPTION 'empresa A viu a loja da empresa B';
  END IF;
  -- gravar em nome de outra empresa é bloqueado pela política
  PERFORM teste_esperar_erro(format($q$INSERT INTO loja (empresa_id, nome) VALUES (%L, 'Invasão')$q$, current_setting('teste.emp_b')),
                             'row-level security');
  -- apontar para a loja de outra empresa é bloqueado pela FK composta
  PERFORM teste_esperar_erro(format($q$INSERT INTO entrada (empresa_id, loja_id, numero, tipo, data, total)
                                        VALUES (empresa_atual(), %L, 999, 'ajuste', current_date, 0)$q$, current_setting('teste.loja_b')),
                             'foreign key');
  -- alterar a empresa de uma linha para outra também
  PERFORM teste_esperar_erro(format($q$UPDATE loja SET empresa_id = %L$q$, current_setting('teste.emp_b')), 'row-level security');
  -- catálogo é só leitura
  IF (SELECT count(*) FROM modelo) < 400 THEN RAISE EXCEPTION 'catálogo incompleto'; END IF;
  PERFORM teste_esperar_erro($q$UPDATE modelo SET ativo = false$q$, 'permission denied');
END $$;
COMMIT;

BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.loja_a', :'loja_a', true) \gset
\echo '4. numeração: sequencial, só para frente'
DO $$
BEGIN
  IF proximo_numero('venda') <> 1 OR proximo_numero('venda') <> 2 THEN RAISE EXCEPTION 'numeração de venda fora de ordem'; END IF;
  PERFORM definir_numeracao('venda', 1285);
  IF proximo_numero('venda') <> 1285 THEN RAISE EXCEPTION 'início configurado não respeitado'; END IF;
  PERFORM teste_esperar_erro($q$SELECT definir_numeracao('venda', 10)$q$, 'NUMERACAO_MENOR');
  PERFORM teste_esperar_erro($q$SELECT proximo_numero('boleto')$q$, 'contador_chave_check');
END $$;

\echo '5. entrada registra aparelhos, conta a pagar, movimento e auditoria juntos'
DO $$
DECLARE r jsonb; v_fornecedor uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, tipo_pessoa, eh_fornecedor) VALUES (empresa_atual(), 'Fornecedor Exemplo', 'PJ', true)
  RETURNING id INTO v_fornecedor;
  r := registrar_entrada(jsonb_build_object(
    'loja_id', current_setting('teste.loja_a'), 'tipo', 'compra', 'fornecedor_id', v_fornecedor,
    'data', '2026-11-21', 'custos_extras', 3500, 'total', 566500,
    'pagamento', jsonb_build_object('vencimento', '2026-12-05'),
    'itens', jsonb_build_array(
      jsonb_build_object('modelo_id', 'iphone-15-128-preto', 'imei1', '352008560000348', 'condicao', 'seminovo',
                         'bateria', 91, 'custo', 265000, 'custo_extra', 1647, 'preco', 339000),
      jsonb_build_object('modelo_id', 'iphone-14-pro-128-roxo-profundo', 'imei1', '352008560000371', 'imei2', '352008560000389',
                         'condicao', 'seminovo', 'bateria', 88, 'custo', 298000, 'custo_extra', 1853))));
  IF (r ->> 'numero')::int <> 1 OR (r ->> 'itens')::int <> 2 THEN RAISE EXCEPTION 'retorno inesperado: %', r; END IF;
  IF (SELECT count(*) FROM item_serializado WHERE status = 'disponivel') <> 2 THEN RAISE EXCEPTION 'aparelhos não entraram'; END IF;
  IF (SELECT valor FROM lancamento WHERE origem_id = (r ->> 'entrada_id')::uuid) <> 566500 THEN RAISE EXCEPTION 'conta a pagar errada'; END IF;
  IF (SELECT count(*) FROM movimento_estoque) <> 2 THEN RAISE EXCEPTION 'movimentos de entrada não registrados'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE entidade = 'entrada' AND entidade_id = r ->> 'entrada_id') THEN
    RAISE EXCEPTION 'auditoria da entrada ausente';
  END IF;
END $$;

\echo '6. total que não confere e IMEI repetido desfazem a entrada inteira'
DO $$
DECLARE antes bigint := (SELECT count(*) FROM item_serializado); n_antes bigint;
BEGIN
  PERFORM teste_esperar_erro(format($q$SELECT registrar_entrada('{"loja_id":"%s","tipo":"compra","data":"2026-11-21","custos_extras":0,"total":999,
    "itens":[{"modelo_id":"iphone-13-128-estelar","imei1":"354123095518207","condicao":"seminovo","custo":1000,"custo_extra":0}]}')$q$,
    current_setting('teste.loja_a')), 'TOTAL_NAO_CONFERE');
  SELECT proximo INTO n_antes FROM contador WHERE chave = 'entrada';
  -- segundo item repete o IMEI 2 de um aparelho já em estoque
  PERFORM teste_esperar_erro(format($q$SELECT registrar_entrada('{"loja_id":"%s","tipo":"compra","data":"2026-11-21","custos_extras":0,"total":2000,
    "itens":[{"modelo_id":"iphone-13-128-estelar","imei1":"354123095518207","condicao":"seminovo","custo":1000,"custo_extra":0},
             {"modelo_id":"iphone-13-128-estelar","imei1":"352008560000389","condicao":"seminovo","custo":1000,"custo_extra":0}]}')$q$,
    current_setting('teste.loja_a')), 'IMEI_DUPLICADO');
  IF (SELECT count(*) FROM item_serializado) <> antes THEN RAISE EXCEPTION 'entrada com erro deixou aparelhos gravados'; END IF;
  IF (SELECT proximo FROM contador WHERE chave = 'entrada') <> n_antes THEN RAISE EXCEPTION 'entrada com erro consumiu número'; END IF;
  PERFORM teste_esperar_erro(format($q$INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo)
    VALUES (empresa_atual(), %L, 'iphone-13-128-estelar', '35412309551820X', 'seminovo', 1)$q$, current_setting('teste.loja_a')), 'imei1_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, serial, condicao, custo, bateria)
    VALUES (empresa_atual(), %L, 'iphone-13-128-estelar', 'F2LXK0P9Q1', 'seminovo', 1, 101)$q$, current_setting('teste.loja_a')), 'bateria_check');
  -- sem IMEI nem série: só como IMEI pendente, nunca vendido (ver teste 40)
  PERFORM teste_esperar_erro(format($q$INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, condicao, custo, status)
    VALUES (empresa_atual(), %L, 'iphone-13-128-estelar', 'seminovo', 1, 'vendido')$q$, current_setting('teste.loja_a')), 'IMEI_PENDENTE');
  PERFORM teste_esperar_erro(format($q$INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, status)
    VALUES (empresa_atual(), %L, 'iphone-13-128-estelar', '354123095518207', 'seminovo', 1, 'vendido')$q$, current_setting('teste.loja_a')),
    'STATUS_INICIAL_INVALIDO');
END $$;

\echo '7. status: transições válidas, baixa com motivo e o mesmo IMEI voltando numa troca'
DO $$
DECLARE v_item uuid := (SELECT id FROM item_serializado WHERE imei1 = '352008560000348');
BEGIN
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'devolvido' WHERE id = %L$q$, v_item), 'TRANSICAO_INVALIDA');
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'baixado' WHERE id = %L$q$, v_item), 'BAIXA_SEM_MOTIVO');
  UPDATE item_serializado SET status = 'vendido' WHERE id = v_item;
  -- vendido: o mesmo IMEI pode entrar de novo (cliente devolveu na troca)
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, status)
  VALUES (empresa_atual(), current_setting('teste.loja_a')::uuid, 'iphone-15-128-preto', '352008560000348', 'seminovo', 185000, 'em_revisao');
  -- mas o aparelho vendido não pode "voltar" para o estoque enquanto o novo registro existe
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'devolvido' WHERE id = %L$q$, v_item), 'IMEI_DUPLICADO');
  UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Perda' WHERE imei1 = '352008560000371';
  IF (SELECT string_agg(coalesce(de_status, '-') || '>' || para_status, ',' ORDER BY id) FROM movimento_estoque WHERE item_id = v_item)
     <> '->disponivel,disponivel>vendido' THEN
    RAISE EXCEPTION 'histórico do aparelho incorreto';
  END IF;
  IF (SELECT motivo FROM movimento_estoque WHERE para_status = 'baixado') <> 'Perda' THEN RAISE EXCEPTION 'motivo da baixa não registrado'; END IF;
END $$;

\echo '8. auditoria e histórico não se alteram nem se apagam'
DO $$
BEGIN
  PERFORM teste_esperar_erro($q$UPDATE auditoria SET acao = 'x'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM movimento_estoque$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM item_serializado$q$, 'permission denied');
END $$;
COMMIT;

BEGIN;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
\echo '9. a empresa B não vê nada da A e tem a própria numeração'
DO $$
BEGIN
  IF (SELECT count(*) FROM item_serializado) <> 0 OR (SELECT count(*) FROM lancamento) <> 0
     OR (SELECT count(*) FROM movimento_estoque) <> 0 OR (SELECT count(*) FROM auditoria WHERE entidade = 'entrada') <> 0 THEN
    RAISE EXCEPTION 'empresa B enxergou dados da empresa A';
  END IF;
  IF proximo_numero('venda') <> 1 THEN RAISE EXCEPTION 'numeração da empresa B deveria começar em 1'; END IF;
  -- o mesmo IMEI pode existir em empresas diferentes
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo)
  SELECT empresa_atual(), id, 'iphone-13-128-estelar', '352008560000389', 'seminovo', 1 FROM loja LIMIT 1;
END $$;
COMMIT;

\echo '10. a configuração da empresa não vaza para a próxima transação'
DO $$
BEGIN
  IF empresa_atual() IS NOT NULL OR (SELECT count(*) FROM item_serializado) <> 0 THEN
    RAISE EXCEPTION 'app.empresa_id vazou para fora da transação';
  END IF;
END $$;

\echo '12. toda função nossa tem search_path fixo'
DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(p.proname, ', ') INTO v
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.proname NOT LIKE 'teste\_%'
     AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%');
  IF v IS NOT NULL THEN RAISE EXCEPTION 'funções sem search_path fixo: %', v; END IF;
END $$;

\echo '13. sessao_por_auth: do login para empresa, usuário e permissões'
DO $$
DECLARE s jsonb;
BEGIN
  s := sessao_por_auth('auth|a');
  IF s IS NULL THEN RAISE EXCEPTION 'deveria achar o usuário de auth|a'; END IF;
  IF s ->> 'empresa_nome' <> 'Mais iPhones' OR s ->> 'usuario_nome' <> 'Vitor' OR s ->> 'perfil_nome' <> 'Dono'
     OR NOT (s -> 'permissoes') ? 'estoque.entrada' THEN
    RAISE EXCEPTION 'sessão de auth|a errada: %', s;
  END IF;
  IF sessao_por_auth('auth|nao-existe') IS NOT NULL OR sessao_por_auth('') IS NOT NULL OR sessao_por_auth(NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'login desconhecido ou vazio deveria dar NULL';
  END IF;
  IF empresa_atual() IS NOT NULL OR nullif(current_setting('app.auth_id', true), '') IS NOT NULL THEN
    RAISE EXCEPTION 'sessao_por_auth deixou contexto definido';
  END IF;
END $$;

BEGIN;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
DECLARE v_b uuid := empresa_atual();
BEGIN
  IF (sessao_por_auth('auth|a') ->> 'empresa_id')::uuid = v_b THEN
    RAISE EXCEPTION 'auth|a não é da empresa B';
  END IF;
  IF empresa_atual() IS DISTINCT FROM v_b THEN
    RAISE EXCEPTION 'sessao_por_auth trocou a empresa de quem chamou';
  END IF;
  IF (sessao_por_auth('auth|b') ->> 'empresa_id')::uuid <> v_b THEN
    RAISE EXCEPTION 'auth|b deveria ser da empresa B';
  END IF;
  -- usuário desativado não entra
  INSERT INTO usuario (empresa_id, perfil_id, nome, email, auth_id, ativo)
  SELECT v_b, id, 'Ex-funcionário', 'ex@exemplo.com.br', 'auth|inativo', false FROM perfil LIMIT 1;
  IF sessao_por_auth('auth|inativo') IS NOT NULL THEN
    RAISE EXCEPTION 'usuário inativo não deveria ter sessão';
  END IF;
END $$;
COMMIT;

BEGIN;
SELECT set_config('app.auth_id', 'auth|a', true) \gset
DO $$
BEGIN
  -- a política nova vale só para o dono: a aplicação não lê usuário por app.auth_id
  IF (SELECT count(*) FROM usuario) <> 0 THEN
    RAISE EXCEPTION 'o papel da aplicação leu usuário só com app.auth_id';
  END IF;
END $$;
COMMIT;

\echo '14. CNPJ numérico e alfanumérico aceitos; formato errado recusado'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  UPDATE empresa SET cnpj = '12ABC34501DE35';
  UPDATE empresa SET cnpj = '11222333000181';
  PERFORM teste_esperar_erro($q$UPDATE empresa SET cnpj = '12abc34501de35'$q$, 'empresa_cnpj_check');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET cnpj = '12ABC34501DEAB'$q$, 'empresa_cnpj_check');
  INSERT INTO pessoa (empresa_id, nome, eh_fornecedor, documento) VALUES (empresa_atual(), 'Forn CNPJ letras', true, '12ABC34501DE35');
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, documento) VALUES (empresa_atual(), 'Cliente CPF', true, '12345678909');
  PERFORM teste_esperar_erro($q$INSERT INTO pessoa (empresa_id, nome, eh_cliente, documento) VALUES (empresa_atual(), 'X', true, '1234567890A')$q$, 'pessoa_documento_check');
END $$;
ROLLBACK;

\echo '15. listas editáveis: loja nasce com os padrões, e cada loja só vê as suas'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
BEGIN
  IF (SELECT count(*) FROM lista_opcao WHERE tipo = 'motivo_baixa') <> 5
     OR (SELECT count(*) FROM lista_opcao WHERE tipo = 'origem_cliente') <> 7
     OR (SELECT count(*) FROM lista_opcao WHERE tipo = 'defeito') <> 10 THEN
    RAISE EXCEPTION 'empresa nova deveria nascer com as listas padrão';
  END IF;
  IF (SELECT count(DISTINCT empresa_id) FROM lista_opcao) <> 1 THEN
    RAISE EXCEPTION 'empresa A enxergou listas de outra empresa';
  END IF;
  INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'defeito', 'Wi-Fi');
  PERFORM teste_esperar_erro($q$INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'defeito', 'wi-fi')$q$, 'lista_opcao_nome');
  PERFORM teste_esperar_erro($q$INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'cor', 'Azul')$q$, 'lista_opcao_tipo_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (%L, 'defeito', 'X')$q$, current_setting('teste.emp_b', true)), 'row-level security');
END $$;
ROLLBACK;

\echo '16. produtos por quantidade: saldo e custo médio pelo gatilho, sem saldo negativo, só a aplicação pelas regras'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_prod uuid;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, codigo_barras, preco)
  VALUES (empresa_atual(), 'Capinha iPhone 13', 'acessorio', '7891234567895', 4990) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario)
  VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 10, 1000);
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario)
  VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 1300);
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_prod) <> 15 THEN RAISE EXCEPTION 'saldo deveria ser 15'; END IF;
  IF (SELECT custo_medio FROM produto WHERE id = v_prod) <> 1100 THEN RAISE EXCEPTION 'custo médio deveria ser 1100'; END IF;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, motivo)
  VALUES (empresa_atual(), v_loja, v_prod, 'baixa', -3, 'Perda');
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_prod) <> 12 THEN RAISE EXCEPTION 'saldo deveria ser 12'; END IF;
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, motivo)
    VALUES (empresa_atual(), %L, %L, 'baixa', -13, 'Perda')$q$, v_loja, v_prod), 'SALDO_INSUFICIENTE');
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade)
    VALUES (empresa_atual(), %L, %L, 'baixa', -1)$q$, v_loja, v_prod), 'produto_movimento_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade)
    VALUES (empresa_atual(), %L, %L, 'entrada', 1)$q$, v_loja, v_prod), 'produto_movimento_check');
  -- a aplicação não escreve saldo nem custo médio direto, e o movimento é somente inclusão
  PERFORM teste_esperar_erro(format($q$UPDATE produto_saldo SET quantidade = 999 WHERE produto_id = %L$q$, v_prod), 'permission denied');
  PERFORM teste_esperar_erro(format($q$UPDATE produto SET custo_medio = 1 WHERE id = %L$q$, v_prod), 'permission denied');
  -- a aplicação nem tem UPDATE no movimento; o gatilho somente inclusão protege até o dono
  PERFORM teste_esperar_erro($q$UPDATE produto_movimento SET quantidade = 99$q$, 'permission denied');
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto (empresa_id, nome, categoria, codigo_barras) VALUES (empresa_atual(), 'Outra', 'peca', %L)$q$, '7891234567895'), 'produto_codigo');
  -- outra empresa não grava nem vê
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto (empresa_id, nome, categoria) VALUES (%L, 'Intruso', 'peca')$q$, current_setting('teste.emp_b', true)), 'row-level security');
  IF (SELECT usuario_id FROM produto_movimento WHERE produto_id = v_prod ORDER BY id LIMIT 1) IS DISTINCT FROM usuario_atual() THEN
    RAISE EXCEPTION 'movimento deveria registrar o usuário da sessão';
  END IF;
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF (SELECT count(*) FROM produto) <> 0 OR (SELECT count(*) FROM produto_saldo) <> 0 THEN
    RAISE EXCEPTION 'empresa B enxergou produtos da empresa A';
  END IF;
END $$;
ROLLBACK;

\echo '17. erro_cliente: a aplicação só inclui; não lê, não altera, não apaga'
DO $$
BEGIN
  INSERT INTO erro_cliente (rota, mensagem, navegador, idioma) VALUES ('/entrar', 'teste', 'Edg/131', 'pt-BR');
  PERFORM teste_esperar_erro($q$SELECT count(*) FROM erro_cliente$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM erro_cliente$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE erro_cliente SET mensagem = 'x'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$INSERT INTO erro_cliente (rota, mensagem) VALUES ('/', repeat('x', 1001))$q$, 'erro_cliente_mensagem_check');
END $$;

\echo '18. inventário: um aberto por loja, leitura só com ele aberto, aparelho uma vez, não reabre'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_inv uuid;
  v_item uuid := (SELECT id FROM item_serializado LIMIT 1);
BEGIN
  INSERT INTO inventario (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_inv;
  PERFORM teste_esperar_erro(format($q$INSERT INTO inventario (empresa_id, loja_id) VALUES (empresa_atual(), %L)$q$, v_loja), 'inventario_um_aberto');
  INSERT INTO inventario_leitura (empresa_id, inventario_id, codigo, item_id) VALUES (empresa_atual(), v_inv, 'x', v_item);
  PERFORM teste_esperar_erro(format($q$INSERT INTO inventario_leitura (empresa_id, inventario_id, codigo, item_id) VALUES (empresa_atual(), %L, 'x', %L)$q$, v_inv, v_item), 'inventario_leitura_aparelho');
  INSERT INTO inventario_leitura (empresa_id, inventario_id, codigo) VALUES (empresa_atual(), v_inv, 'nao-existe');
  UPDATE inventario SET status = 'concluido', concluido_em = now() WHERE id = v_inv;
  PERFORM teste_esperar_erro(format($q$INSERT INTO inventario_leitura (empresa_id, inventario_id, codigo) VALUES (empresa_atual(), %L, 'y')$q$, v_inv), 'INVENTARIO_FECHADO');
  PERFORM teste_esperar_erro($q$DELETE FROM inventario_leitura$q$, 'INVENTARIO_FECHADO');
  PERFORM teste_esperar_erro(format($q$UPDATE inventario SET status = 'aberto', concluido_em = null WHERE id = %L$q$, v_inv), 'INVENTARIO_FECHADO');
  -- depois de concluído, pode abrir outro
  INSERT INTO inventario (empresa_id, loja_id) VALUES (empresa_atual(), v_loja);
  PERFORM teste_esperar_erro(format($q$INSERT INTO inventario (empresa_id, loja_id) VALUES (%L, %L)$q$, current_setting('teste.emp_b', true), v_loja), 'row-level security');
END $$;
ROLLBACK;

\echo '19. mapa de importação: um por tipo, só da empresa, sem texto gigante'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
BEGIN
  INSERT INTO importacao_mapa (empresa_id, tipo, colunas) VALUES (empresa_atual(), 'entrada_aparelhos', '{"imei":"imei"}');
  PERFORM teste_esperar_erro($q$INSERT INTO importacao_mapa (empresa_id, tipo) VALUES (empresa_atual(), 'entrada_aparelhos')$q$, 'importacao_mapa_pkey');
  PERFORM teste_esperar_erro($q$INSERT INTO importacao_mapa (empresa_id, tipo) VALUES (empresa_atual(), 'outro')$q$, 'importacao_mapa_tipo_check');
  PERFORM teste_esperar_erro($q$INSERT INTO importacao_mapa (empresa_id, tipo, colunas) VALUES (empresa_atual(), 'produtos', '[]')$q$, 'importacao_mapa_colunas_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO importacao_mapa (empresa_id, tipo) VALUES (%L, 'produtos')$q$, current_setting('teste.emp_b', true)), 'row-level security');
  UPDATE importacao_mapa SET modelos = '{"iphone 13 128 gb estelar":"iphone-13-128-estelar"}', atualizado_em = now();
  PERFORM teste_esperar_erro($q$UPDATE importacao_mapa SET tipo = 'produtos'$q$, 'permission denied');
END $$;
ROLLBACK;

\echo '20. fotos do aparelho: caminho começa pela empresa, só da empresa, sem editar'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_item uuid := (SELECT id FROM item_serializado LIMIT 1);
  v_foto uuid;
BEGIN
  INSERT INTO aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho)
  VALUES (empresa_atual(), v_item, empresa_atual()::text || '/aparelho/' || v_item || '/a.jpg', 'image/jpeg', 1000) RETURNING id INTO v_foto;
  PERFORM teste_esperar_erro(format($q$INSERT INTO aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho) VALUES (empresa_atual(), %L, %L, 'image/jpeg', 1000)$q$,
    v_item, current_setting('teste.emp_b', true) || '/aparelho/x.jpg'), 'aparelho_foto_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho) VALUES (empresa_atual(), %L, empresa_atual()::text || '/b.gif', 'image/gif', 1000)$q$, v_item), 'aparelho_foto_tipo_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO aparelho_foto (empresa_id, item_id, caminho, tipo, tamanho) VALUES (%L, %L, %L, 'image/jpeg', 1000)$q$,
    current_setting('teste.emp_b', true), v_item, current_setting('teste.emp_b', true) || '/c.jpg'), 'row-level security');
  PERFORM teste_esperar_erro($q$UPDATE aparelho_foto SET caminho = 'x'$q$, 'permission denied');
  DELETE FROM aparelho_foto WHERE id = v_foto;
END $$;
ROLLBACK;

\echo '21. apagar exemplos: só o que é exemplo e só da empresa; o histórico de verdade continua intocável'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
DECLARE v_loja uuid := (SELECT id FROM loja LIMIT 1);
BEGIN
  -- exemplo da OUTRA empresa, que não pode sumir
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, exemplo)
  VALUES (empresa_atual(), v_loja, 'iphone-13-128-estelar', '001000000000017', 'seminovo', 1, true);
END $$;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_ex uuid;
  v_real uuid := (SELECT id FROM item_serializado WHERE NOT exemplo LIMIT 1);
  v_prod uuid;
  v_r jsonb;
  v_mov_real integer := (SELECT count(*) FROM movimento_estoque WHERE item_id = v_real);
BEGIN
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, exemplo)
  VALUES (empresa_atual(), v_loja, 'iphone-13-128-estelar', '001000000000025', 'seminovo', 1, true) RETURNING id INTO v_ex;
  UPDATE item_serializado SET status = 'em_revisao' WHERE id = v_ex;
  INSERT INTO produto (empresa_id, nome, categoria, exemplo) VALUES (empresa_atual(), 'Capinha exemplo', 'acessorio', true) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 3, 100);
  -- a aplicação nunca apaga histórico, nem de exemplo
  PERFORM teste_esperar_erro(format($q$DELETE FROM movimento_estoque WHERE item_id = %L$q$, v_ex), 'permission denied');
  PERFORM set_config('gestorcell.apagando_exemplo', 'on', true);
  PERFORM teste_esperar_erro(format($q$DELETE FROM movimento_estoque WHERE item_id = %L$q$, v_real), 'permission denied');
  PERFORM set_config('gestorcell.apagando_exemplo', 'off', true);

  v_r := apagar_dados_exemplo();
  IF (v_r ->> 'aparelhos')::int <> 1 OR (v_r ->> 'produtos')::int <> 1 THEN RAISE EXCEPTION 'apagou errado: %', v_r; END IF;
  IF EXISTS (SELECT 1 FROM item_serializado WHERE exemplo) OR EXISTS (SELECT 1 FROM produto WHERE exemplo) THEN RAISE EXCEPTION 'sobrou exemplo'; END IF;
  IF NOT EXISTS (SELECT 1 FROM item_serializado WHERE id = v_real) THEN RAISE EXCEPTION 'apagou aparelho de verdade'; END IF;
  IF (SELECT count(*) FROM movimento_estoque WHERE item_id = v_real) <> v_mov_real THEN RAISE EXCEPTION 'mexeu no histórico de verdade'; END IF;
  -- a marca não fica ligada depois da função
  IF current_setting('gestorcell.apagando_exemplo', true) = 'on' THEN RAISE EXCEPTION 'marca ficou ligada'; END IF;
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM item_serializado WHERE exemplo) THEN RAISE EXCEPTION 'apagou exemplo de outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '22. maquininhas: taxas válidas, nome único, uma padrão por empresa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
BEGIN
  INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps, padrao) VALUES (empresa_atual(), 'Azul', 199, '{349,499,549}', true);
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (empresa_atual(), 'azul', 199, '{349}')$q$, 'maquininha_nome');
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps, padrao) VALUES (empresa_atual(), 'Verde', 199, '{349}', true)$q$, 'maquininha_uma_padrao');
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (empresa_atual(), 'X', 199, '{}')$q$, 'maquininha_credito_bps_check');
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (empresa_atual(), 'X', 199, '{349,10000}')$q$, 'maquininha_credito_bps_check');
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (empresa_atual(), 'X', 199, '{349,NULL}')$q$, 'maquininha_credito_bps_check');
  PERFORM teste_esperar_erro($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (empresa_atual(), 'X', -1, '{349}')$q$, 'maquininha_debito_bps_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO maquininha (empresa_id, nome, debito_bps, credito_bps) VALUES (%L, 'X', 1, '{1}')$q$, current_setting('teste.emp_b', true)), 'row-level security');
  PERFORM teste_esperar_erro($q$DELETE FROM maquininha$q$, 'permission denied');
END $$;
ROLLBACK;

\echo '23. caixa: um aberto por loja, movimento só com ele aberto e somente inclusão, fechado não muda'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
BEGIN
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), %L)$q$, v_loja), 'caixa_um_aberto');
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), v_cx, 'abertura', 'dinheiro', 20000);
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'abertura', 'dinheiro', 1)$q$, v_cx), 'caixa_movimento_uma_abertura');
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'sangria', 'dinheiro', 100)$q$, v_cx), 'caixa_movimento_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'suprimento', 'pix', 100)$q$, v_cx), 'caixa_movimento_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'venda', 'pix', 0)$q$, v_cx), 'caixa_movimento_valor_check');
  PERFORM teste_esperar_erro($q$UPDATE caixa_movimento SET valor = 1$q$, 'permission denied');
  -- diferença sem motivo é recusada
  PERFORM teste_esperar_erro(format($q$UPDATE caixa SET status = 'fechado', fechado_em = now(), esperado = '{}', contado = '{}', diferenca = -500 WHERE id = %L$q$, v_cx), 'caixa_check');
  UPDATE caixa SET status = 'fechado', fechado_em = now(), esperado = '{}', contado = '{}', diferenca = -500, motivo_diferenca = 'troco errado' WHERE id = v_cx;
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'venda', 'pix', 100)$q$, v_cx), 'CAIXA_FECHADO');
  PERFORM teste_esperar_erro(format($q$UPDATE caixa SET motivo_diferenca = 'outro' WHERE id = %L$q$, v_cx), 'CAIXA_FECHADO');
  -- fechado, pode abrir outro
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja);
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa (empresa_id, loja_id) VALUES (%L, %L)$q$, current_setting('teste.emp_b', true), v_loja), 'row-level security');
END $$;
ROLLBACK;

\echo '24. venda: só com caixa aberto, totais conferidos pelo banco, gravada não se altera'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
  v_prod uuid;
  v_r jsonb;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capinha venda', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 3, 1000);
  -- sem caixa aberto
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_build_object('loja_id', v_loja, 'caixa_id', gen_random_uuid(),
    'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000)))), 'CAIXA_FECHADO');
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  -- total da venda não bate com os itens
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx,
    'subtotal', 4000, 'desconto', 0, 'total', 4000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 4000)))), 'TOTAL_NAO_CONFERE');
  -- pagamento não fecha
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx,
    'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 4999)))), 'PAGAMENTO_NAO_CONFERE');
  -- mais do que tem no estoque
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx,
    'subtotal', 20000, 'desconto', 0, 'total', 20000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 4, 'preco_unitario', 5000, 'desconto', 0, 'total', 20000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 20000)))), 'SALDO_INSUFICIENTE');
  v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 10000, 'desconto', 500, 'total', 9500,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 2, 'preco_unitario', 5000, 'desconto', 500, 'total', 9500)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'dinheiro', 'valor', 9500))));
  IF (SELECT custo FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 2000 THEN RAISE EXCEPTION 'custo da venda não veio do banco'; END IF;
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_prod) <> 1 THEN RAISE EXCEPTION 'estoque não baixou'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND tipo = 'venda' AND valor = 9500) THEN
    RAISE EXCEPTION 'venda não entrou no caixa';
  END IF;
  PERFORM teste_esperar_erro($q$UPDATE venda SET total = 1$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM venda_item$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE venda_pagamento SET valor = 1$q$, 'permission denied');
END $$;
ROLLBACK;

\echo '25. recibo pelo link: só a venda do token, sem empresa ligada, e o token não vaza outras vendas'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
  v_prod uuid;
  v_r jsonb;
  v_v1 uuid;
  v_v2 uuid;
  v_token text := repeat('a', 40);
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capinha recibo', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 3, 1234);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  FOR i IN 1..2 LOOP
    v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 5000, 'desconto', 0, 'total', 5000,
      'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
      'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000))));
    IF i = 1 THEN v_v1 := (v_r ->> 'venda_id')::uuid; ELSE v_v2 := (v_r ->> 'venda_id')::uuid; END IF;
  END LOOP;
  UPDATE venda SET recibo_token = v_token WHERE id = v_v1;
  PERFORM teste_esperar_erro(format($q$UPDATE venda SET recibo_token = 'curto' WHERE id = %L$q$, v_v2), 'venda_recibo_token_check');
  -- sem empresa na sessão: só o token abre, e só aquela venda
  PERFORM set_config('app.empresa_id', '', true);
  IF (SELECT count(*) FROM venda) <> 0 THEN RAISE EXCEPTION 'venda visível sem empresa'; END IF;
  v_r := recibo_publico(v_token);
  IF v_r IS NULL OR (v_r ->> 'total')::bigint <> 5000 OR jsonb_array_length(v_r -> 'itens') <> 1 THEN RAISE EXCEPTION 'recibo errado: %', v_r; END IF;
  IF v_r::text LIKE '%1234%' THEN RAISE EXCEPTION 'recibo mostrou custo'; END IF;
  IF recibo_publico(repeat('b', 40)) IS NOT NULL OR recibo_publico('x') IS NOT NULL THEN RAISE EXCEPTION 'token errado abriu recibo'; END IF;
  -- depois da função, nada fica ligado
  IF (SELECT count(*) FROM venda) <> 0 OR coalesce(current_setting('app.empresa_id', true), '') <> '' THEN RAISE EXCEPTION 'empresa ficou ligada'; END IF;
END $$;
ROLLBACK;

\echo '26. troca na venda: precisa de cliente e conta desvinculada; aparelho entra em revisão com custo da troca'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
  v_prod uuid;
  v_cli uuid;
  v_r jsonb;
  v_base jsonb;
  v_ok jsonb := '{"conta": true, "tela": false}';
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Fone troca', 'acessorio', 50000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 3, 1000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente troca', true) RETURNING id INTO v_cli;
  v_base := jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 50000, 'desconto', 0, 'total', 50000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 50000, 'desconto', 0, 'total', 50000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 20000)));
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_base || jsonb_build_object('trocas', jsonb_build_array(jsonb_build_object(
    'modelo_id', 'iphone-13-128-estelar', 'imei1', '356938035643817', 'condicao', 'usado', 'valor', 30000, 'checklist', v_ok)))), 'TROCA_SEM_CLIENTE');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_base || jsonb_build_object('cliente_id', v_cli, 'trocas', jsonb_build_array(jsonb_build_object(
    'modelo_id', 'iphone-13-128-estelar', 'imei1', '356938035643817', 'condicao', 'usado', 'valor', 30000, 'checklist', '{"conta": false}'::jsonb)))), 'TROCA_BLOQUEADA');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_base || jsonb_build_object('pagamentos', jsonb_build_array(
    jsonb_build_object('forma', 'troca', 'valor', 50000)))), 'PAGAMENTO_INVALIDO');
  v_r := registrar_venda(v_base || jsonb_build_object('cliente_id', v_cli, 'trocas', jsonb_build_array(jsonb_build_object(
    'modelo_id', 'iphone-13-128-estelar', 'imei1', '356938035643817', 'condicao', 'usado', 'bateria', 81, 'valor', 30000, 'checklist', v_ok))));
  IF NOT EXISTS (SELECT 1 FROM item_serializado WHERE imei1 = '356938035643817' AND status = 'em_revisao' AND custo = 30000) THEN
    RAISE EXCEPTION 'aparelho da troca não entrou em revisão com o custo da troca';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM entrada e JOIN item_serializado i ON i.entrada_id = e.id WHERE i.imei1 = '356938035643817' AND e.tipo = 'troca' AND e.fornecedor_id = v_cli) THEN
    RAISE EXCEPTION 'entrada da troca errada';
  END IF;
  IF (SELECT sum(valor) FROM venda_pagamento WHERE venda_id = (v_r ->> 'venda_id')::uuid) <> 50000
     OR NOT EXISTS (SELECT 1 FROM venda_pagamento WHERE venda_id = (v_r ->> 'venda_id')::uuid AND forma = 'troca' AND valor = 30000) THEN
    RAISE EXCEPTION 'pagamento da troca errado';
  END IF;
  IF (SELECT checklist ->> 'tela' FROM venda_troca WHERE venda_id = (v_r ->> 'venda_id')::uuid) <> 'false' THEN RAISE EXCEPTION 'checklist não guardado'; END IF;
  -- troca não entra no caixa (não é dinheiro)
  IF EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND valor = 30000) THEN RAISE EXCEPTION 'troca entrou no caixa'; END IF;
END $$;
ROLLBACK;

\echo '27. cancelar venda: com motivo e caixa aberto; aparelho volta, acessório volta, estorno no caixa, troca devolvida'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
  v_prod uuid;
  v_cli uuid;
  v_item uuid;
  v_r jsonb;
  v_venda uuid;
  v_troca uuid;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Cabo cancelamento', 'acessorio', 3000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 1000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente cancela', true) RETURNING id INTO v_cli;
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, preco)
  VALUES (empresa_atual(), v_loja, 'iphone-13-128-estelar', '356938035643841', 'seminovo', 70000, 100000) RETURNING id INTO v_item;
  v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'cliente_id', v_cli, 'subtotal', 106000, 'desconto', 0, 'total', 106000,
    'itens', jsonb_build_array(
      jsonb_build_object('item_id', v_item, 'quantidade', 1, 'preco_unitario', 100000, 'desconto', 0, 'total', 100000, 'garantia_fim', '2027-01-01'),
      jsonb_build_object('produto_id', v_prod, 'quantidade', 2, 'preco_unitario', 3000, 'desconto', 0, 'total', 6000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 56000)),
    'trocas', jsonb_build_array(jsonb_build_object('modelo_id', 'iphone-13-128-estelar', 'imei1', '356938035643858', 'condicao', 'usado',
      'valor', 50000, 'checklist', '{"conta": true}'::jsonb))));
  v_venda := (v_r ->> 'venda_id')::uuid;
  v_troca := (SELECT item_id FROM venda_troca WHERE venda_id = v_venda);
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, '  ')$q$, v_venda), 'MOTIVO_OBRIGATORIO');
  PERFORM teste_esperar_erro(format($q$UPDATE venda SET status = 'cancelada' WHERE id = %L$q$, v_venda), 'permission denied');
  v_r := cancelar_venda(v_venda, 'Cliente desistiu');
  IF (v_r ->> 'estorno')::bigint <> 56000 THEN RAISE EXCEPTION 'estorno errado: %', v_r; END IF;
  IF (SELECT status FROM venda WHERE id = v_venda) <> 'cancelada' THEN RAISE EXCEPTION 'venda não cancelou'; END IF;
  IF (SELECT status FROM item_serializado WHERE id = v_item) <> 'disponivel' OR (SELECT garantia_fim FROM item_serializado WHERE id = v_item) IS NOT NULL THEN
    RAISE EXCEPTION 'aparelho não voltou ao estoque';
  END IF;
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_prod) <> 5 THEN RAISE EXCEPTION 'acessório não voltou ao saldo'; END IF;
  IF (SELECT status FROM item_serializado WHERE id = v_troca) <> 'baixado' THEN RAISE EXCEPTION 'troca não foi devolvida'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = v_venda AND tipo = 'estorno' AND forma = 'pix' AND valor = 56000) THEN
    RAISE EXCEPTION 'estorno não entrou no caixa';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, 'de novo')$q$, v_venda), 'VENDA_JA_CANCELADA');
  -- espera: guarda e apaga
  INSERT INTO venda_espera (empresa_id, descricao, total, carrinho) VALUES (empresa_atual(), 'Orçamento', 1000, '{"linhas": []}');
  PERFORM teste_esperar_erro($q$INSERT INTO venda_espera (empresa_id, descricao, carrinho) VALUES (empresa_atual(), 'x', '[]')$q$, 'venda_espera_carrinho_check');
  DELETE FROM venda_espera;
END $$;
ROLLBACK;

\echo '28. OS: número da empresa, histórico automático e só inclusão, senha só cifrada, garantia com OS de origem, link do cliente'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
  v_r jsonb;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente OS', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, defeitos, senha_tipo, senha_cifrada, checklist)
  VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'iPhone 11 64 GB Preto', '{Tela quebrada}', 'senha', 'v1.aaa.bbb.ccc', '{"liga": "ok"}')
  RETURNING id INTO v_os;
  IF (SELECT count(*) FROM os_historico WHERE os_id = v_os AND status_para = 'orcamento') <> 1 THEN RAISE EXCEPTION 'abertura fora do histórico'; END IF;
  -- senha em texto não entra
  PERFORM teste_esperar_erro(format($q$INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, senha_tipo, senha_cifrada)
    VALUES (empresa_atual(), %L, 999, %L, 'X aparelho', 'senha', '1234')$q$, v_loja, v_cli), 'os_senha_cifrada_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, senha_tipo)
    VALUES (empresa_atual(), %L, 998, %L, 'X aparelho', 'senha')$q$, v_loja, v_cli), 'os_check');
  -- garantia precisa da OS de origem
  PERFORM teste_esperar_erro(format($q$INSERT INTO os (empresa_id, loja_id, numero, tipo, cliente_id, aparelho)
    VALUES (empresa_atual(), %L, 997, 'garantia', %L, 'X aparelho')$q$, v_loja, v_cli), 'os_check');
  INSERT INTO os (empresa_id, loja_id, numero, tipo, os_origem_id, cliente_id, aparelho)
  VALUES (empresa_atual(), v_loja, proximo_numero('os'), 'garantia', v_os, v_cli, 'iPhone 11 64 GB Preto');
  UPDATE os SET status = 'em_reparo' WHERE id = v_os;
  IF (SELECT count(*) FROM os_historico WHERE os_id = v_os) <> 2 THEN RAISE EXCEPTION 'mudança de status fora do histórico'; END IF;
  INSERT INTO os_historico (empresa_id, os_id, nota) VALUES (empresa_atual(), v_os, 'Cliente ligou');
  PERFORM teste_esperar_erro($q$UPDATE os_historico SET nota = 'x'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE os SET aparelho = 'outro'$q$, 'permission denied');
  PERFORM teste_esperar_erro(format($q$INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (%L, %L, 1, %L, 'X')$q$,
    current_setting('teste.emp_b', true), v_loja, v_cli), 'row-level security');
  -- link: sem empresa, só o token abre, sem senha
  UPDATE os SET acompanhar_token = repeat('t', 40) WHERE id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  v_r := os_publica(repeat('t', 40));
  IF v_r IS NULL OR v_r ->> 'aparelho' <> 'iPhone 11 64 GB Preto' OR (v_r ->> 'tem_senha')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'link errado: %', v_r; END IF;
  IF v_r::text LIKE '%v1.aaa%' THEN RAISE EXCEPTION 'link mostrou a senha'; END IF;
  IF jsonb_array_length(v_r -> 'historico') <> 2 THEN RAISE EXCEPTION 'histórico do link errado'; END IF;
  IF os_publica(repeat('u', 40)) IS NOT NULL OR (SELECT count(*) FROM os) <> 0 THEN RAISE EXCEPTION 'token errado abriu ou empresa ficou ligada'; END IF;
END $$;
ROLLBACK;

\echo '29. quadro da OS: só transições permitidas, nota no histórico, entregue só pela entrega'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente quadro', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, relato)
  VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Galaxy S23', 'não liga') RETURNING id INTO v_os;
  PERFORM teste_esperar_erro(format($q$SELECT mudar_status_os(%L, 'pronto', null)$q$, v_os), 'OS_TRANSICAO_INVALIDA');
  PERFORM mudar_status_os(v_os, 'aguardando_aprovacao', 'Orçamento mandado por WhatsApp');
  PERFORM mudar_status_os(v_os, 'em_reparo', null);
  PERFORM mudar_status_os(v_os, 'pronto', null);
  PERFORM teste_esperar_erro(format($q$SELECT mudar_status_os(%L, 'entregue', null)$q$, v_os), 'OS_ENTREGA_PELO_FATURAMENTO');
  IF (SELECT nota FROM os_historico WHERE os_id = v_os AND status_para = 'aguardando_aprovacao') <> 'Orçamento mandado por WhatsApp' THEN
    RAISE EXCEPTION 'nota da mudança não foi para o histórico';
  END IF;
  IF (SELECT nota FROM os_historico WHERE os_id = v_os AND status_para = 'em_reparo') IS NOT NULL THEN RAISE EXCEPTION 'nota vazou para a mudança seguinte'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT mudar_status_os(%L, 'orcamento', null)$q$, gen_random_uuid()), 'OS_NAO_ENCONTRADA');
  -- a aplicação ligando a marca sozinha não marca entregue (só a função de entrega, como dono)
  PERFORM set_config('gestorcell.entregando_os', 'on', true);
  PERFORM teste_esperar_erro(format($q$UPDATE os SET status = 'entregue' WHERE id = %L$q$, v_os), 'OS_ENTREGA_PELO_FATURAMENTO');
  PERFORM set_config('gestorcell.entregando_os', 'off', true);
END $$;
ROLLBACK;

\echo '30. orçamento da OS: itens só em Orçamento, total conferido, decisão pelo link sem empresa, recusa volta para Orçamento'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
  v_serv uuid;
  v_peca uuid;
  v_r jsonb;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente orçamento', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Moto G84')
  RETURNING id INTO v_os;
  INSERT INTO servico (empresa_id, nome, preco) VALUES (empresa_atual(), 'Troca de tela', 35000) RETURNING id INTO v_serv;
  PERFORM teste_esperar_erro($q$INSERT INTO servico (empresa_id, nome) VALUES (empresa_atual(), 'troca de tela')$q$, 'servico_nome');
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Tela Moto G84', 'peca', 18000) RETURNING id INTO v_peca;
  PERFORM teste_esperar_erro(format($q$SELECT enviar_orcamento(%L, 0)$q$, v_os), 'ORCAMENTO_VAZIO');
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, servico_id, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'servico', v_serv, 'Troca de tela', 1, 15000);
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, produto_id, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'peca', v_peca, 'Tela Moto G84', 2, 9000);
  PERFORM teste_esperar_erro(format($q$INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
    VALUES (empresa_atual(), %L, 'peca', 'Peça solta', 1, 100)$q$, v_os), 'os_orcamento_item_check');
  PERFORM teste_esperar_erro(format($q$SELECT enviar_orcamento(%L, 1)$q$, v_os), 'ORCAMENTO_TOTAL_DIVERGENTE');
  PERFORM enviar_orcamento(v_os, 33000);
  IF (SELECT status FROM os WHERE id = v_os) <> 'aguardando_aprovacao' OR (SELECT orcamento_total FROM os WHERE id = v_os) <> 33000 THEN
    RAISE EXCEPTION 'envio não mudou a OS';
  END IF;
  -- enviado: itens travados
  PERFORM teste_esperar_erro(format($q$DELETE FROM os_orcamento_item WHERE os_id = %L$q$, v_os), 'ORCAMENTO_FECHADO');
  -- link do cliente mostra o orçamento; recusa sem empresa ligada
  UPDATE os SET acompanhar_token = repeat('o', 40) WHERE id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  v_r := os_publica(repeat('o', 40));
  IF (v_r #>> '{orcamento,total}')::bigint <> 33000 OR jsonb_array_length(v_r #> '{orcamento,itens}') <> 2 THEN RAISE EXCEPTION 'orçamento fora do link: %', v_r; END IF;
  PERFORM teste_esperar_erro($q$SELECT decidir_orcamento_publico(repeat('o', 40), 'aprovado', 100)$q$, 'ORCAMENTO_TOTAL_DIVERGENTE');
  PERFORM teste_esperar_erro($q$SELECT decidir_orcamento_publico(repeat('x', 40), 'aprovado', 33000)$q$, 'OS_NAO_ENCONTRADA');
  PERFORM decidir_orcamento_publico(repeat('o', 40), 'recusado', 33000);
  IF empresa_atual() IS NOT NULL THEN RAISE EXCEPTION 'empresa ficou ligada'; END IF;
  PERFORM set_config('app.empresa_id', current_setting('teste.emp_a', true), true);
  IF (SELECT status FROM os WHERE id = v_os) <> 'orcamento' OR (SELECT orcamento_recusado_em FROM os WHERE id = v_os) IS NULL THEN
    RAISE EXCEPTION 'recusa não voltou para Orçamento';
  END IF;
  IF (SELECT nota FROM os_historico WHERE os_id = v_os ORDER BY id DESC LIMIT 1) <> 'Cliente recusou o orçamento pelo link' THEN
    RAISE EXCEPTION 'recusa fora do histórico';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT decidir_orcamento(%L, 'aprovado', 33000, null)$q$, v_os), 'ORCAMENTO_SEM_ENVIO');
  -- revisa (tira a peça), reenvia e a loja registra a aprovação do balcão
  DELETE FROM os_orcamento_item WHERE os_id = v_os AND tipo = 'peca';
  PERFORM enviar_orcamento(v_os, 15000);
  IF (SELECT orcamento_recusado_em FROM os WHERE id = v_os) IS NOT NULL THEN RAISE EXCEPTION 'reenvio manteve a recusa'; END IF;
  PERFORM decidir_orcamento(v_os, 'aprovado', 15000, 'Aprovou por telefone');
  IF (SELECT status FROM os WHERE id = v_os) <> 'em_reparo' OR (SELECT orcamento_aprovado_em FROM os WHERE id = v_os) IS NULL THEN
    RAISE EXCEPTION 'aprovação não foi para Em reparo';
  END IF;
  PERFORM teste_esperar_erro(format($q$INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
    VALUES (empresa_atual(), %L, 'servico', 'Extra', 1, 100)$q$, v_os), 'ORCAMENTO_FECHADO');
  PERFORM teste_esperar_erro(format($q$UPDATE os_orcamento_item SET preco_unitario = 1 WHERE os_id = %L$q$, v_os), 'permission denied');
END $$;
ROLLBACK;

\echo '31. entrega da OS: venda com os itens do orçamento, peça sai do estoque, caixa, garantia; só pela entrega; venda da OS não cancela'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
  v_os2 uuid;
  v_peca uuid;
  v_cx uuid;
  v_r jsonb;
  v_corpo jsonb;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente entrega', true) RETURNING id INTO v_cli;
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Conector USB-C', 'peca', 4000) RETURNING id INTO v_peca;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_peca, 'entrada', 2, 1500);
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Galaxy A54')
  RETURNING id INTO v_os;
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'servico', 'Troca de conector', 1, 8000);
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, produto_id, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'peca', v_peca, 'Conector USB-C', 1, 4000);
  PERFORM enviar_orcamento(v_os, 12000);
  PERFORM decidir_orcamento(v_os, 'aprovado', 12000, null);
  -- ainda em reparo: não entrega
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, null, null, 90)$q$, v_os), 'OS_NAO_PRONTA');
  PERFORM mudar_status_os(v_os, 'pronto', null);
  -- pronta com valor: precisa de pagamento
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, null, null, 90)$q$, v_os), 'ENTREGA_SEM_PAGAMENTO');
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_corpo := jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 12000, 'desconto', 1000, 'total', 11000,
    'itens', jsonb_build_array(
      jsonb_build_object('descricao', 'Troca de conector', 'quantidade', 1, 'preco_unitario', 8000, 'desconto', 667, 'total', 7333, 'garantia_fim', '2030-01-01'),
      jsonb_build_object('produto_id', v_peca, 'quantidade', 1, 'preco_unitario', 4000, 'desconto', 333, 'total', 3667, 'garantia_fim', '2030-01-01')),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 11000)));
  -- preço diferente do orçamento é recusado
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, %L, null, 90)$q$, v_os,
    jsonb_set(v_corpo, '{itens,0,preco_unitario}', '7000')), 'ENTREGA_ITENS_DIVERGENTES');
  -- linha de serviço fora da entrega não passa na venda comum
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_corpo), 'PRODUTO_NAO_ENCONTRADO');
  -- a aplicação ligando as marcas sozinha não fatura serviço nem entrega
  PERFORM set_config('gestorcell.faturando_os', 'on', true);
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_corpo), 'PRODUTO_NAO_ENCONTRADO');
  PERFORM set_config('gestorcell.faturando_os', '', true);
  v_r := entregar_os(v_os, v_corpo, 'Conector trocado e testado', 90);
  IF (SELECT status FROM os WHERE id = v_os) <> 'entregue' OR (SELECT venda_id FROM os WHERE id = v_os) IS DISTINCT FROM (v_r ->> 'venda_id')::uuid THEN
    RAISE EXCEPTION 'OS não ficou entregue com a venda: %', v_r;
  END IF;
  IF (SELECT garantia_reparo_fim FROM os WHERE id = v_os) <> (now() AT TIME ZONE 'America/Sao_Paulo')::date + 90 THEN RAISE EXCEPTION 'garantia do reparo errada'; END IF;
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_peca) <> 1 THEN RAISE EXCEPTION 'peça não saiu do estoque'; END IF;
  IF (SELECT cliente_id FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> v_cli THEN RAISE EXCEPTION 'venda sem o cliente da OS'; END IF;
  IF (SELECT custo FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 1500 THEN RAISE EXCEPTION 'custo da venda da OS errado'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND valor = 11000) THEN RAISE EXCEPTION 'entrega fora do caixa'; END IF;
  IF (SELECT nota FROM os_historico WHERE os_id = v_os AND status_para = 'entregue') NOT LIKE 'Entregue ao cliente · VD %' THEN RAISE EXCEPTION 'entrega fora do histórico'; END IF;
  IF (os_entrega_json(v_os) ->> 'laudo') <> 'Conector trocado e testado' THEN RAISE EXCEPTION 'laudo fora do json'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, null, null, 90)$q$, v_os), 'OS_NAO_PRONTA');
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, 'teste')$q$, v_r ->> 'venda_id'), 'VENDA_DA_OS');
  PERFORM teste_esperar_erro(format($q$UPDATE os SET entregue_em = now() WHERE id = %L$q$, v_os), 'permission denied');
  -- sem conserto: entrega sem cobrar e sem garantia
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Moto E22')
  RETURNING id INTO v_os2;
  PERFORM mudar_status_os(v_os2, 'sem_conserto', 'Placa sem reparo');
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, %L, null, 0)$q$, v_os2, v_corpo), 'OS_SEM_COBRANCA');
  v_r := entregar_os(v_os2, null, 'Placa em curto, sem reparo', 90);
  IF (SELECT status FROM os WHERE id = v_os2) <> 'entregue' OR (SELECT garantia_reparo_fim FROM os WHERE id = v_os2) IS NOT NULL
     OR (v_r ->> 'venda_id') IS NOT NULL THEN
    RAISE EXCEPTION 'sem conserto entregue errado: %', v_r;
  END IF;
END $$;
ROLLBACK;

\echo '32. sinal da OS: entra no caixa, só um, devolve com estorno, abate na entrega sem entrar de novo no caixa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
  v_cx uuid;
  v_r jsonb;
  v_corpo jsonb;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente sinal', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'iPhone 12')
  RETURNING id INTO v_os;
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 1000, 'pix')$q$, v_os), 'SINAL_SEM_ORCAMENTO');
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'servico', 'Troca de bateria', 1, 30000);
  PERFORM enviar_orcamento(v_os, 30000);
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 9000, 'pix')$q$, v_os), 'CAIXA_FECHADO');
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 30001, 'pix')$q$, v_os), 'SINAL_INVALIDO');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 9000, 'credito')$q$, v_os), 'SINAL_INVALIDO');
  PERFORM registrar_sinal_os(v_os, 9000, 'pix');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 9000, 'pix')$q$, v_os), 'SINAL_JA_REGISTRADO');
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = v_os AND tipo = 'sinal' AND forma = 'pix' AND valor = 9000) THEN RAISE EXCEPTION 'sinal fora do caixa'; END IF;
  -- devolver e registrar de novo (em dinheiro)
  PERFORM teste_esperar_erro(format($q$SELECT devolver_sinal_os(%L, '  ')$q$, v_os), 'MOTIVO_OBRIGATORIO');
  PERFORM devolver_sinal_os(v_os, 'Cliente desistiu');
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = v_os AND tipo = 'estorno' AND valor = 9000) THEN RAISE EXCEPTION 'devolução sem estorno'; END IF;
  IF (SELECT sinal_valor FROM os WHERE id = v_os) IS NOT NULL THEN RAISE EXCEPTION 'sinal não saiu da OS'; END IF;
  PERFORM registrar_sinal_os(v_os, 10000, 'dinheiro');
  PERFORM teste_esperar_erro(format($q$UPDATE os SET sinal_valor = 1 WHERE id = %L$q$, v_os), 'permission denied');
  -- o link mostra o sinal e o Pix da loja (com percentual configurado)
  UPDATE empresa SET pix_chave = '+5511987654321', sinal_bps = 3000;
  UPDATE os SET acompanhar_token = repeat('s', 40) WHERE id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  v_r := os_publica(repeat('s', 40));
  PERFORM set_config('app.empresa_id', current_setting('teste.emp_a', true), true);
  IF (v_r #>> '{sinal,valor}')::bigint <> 10000 OR (v_r #>> '{pix,chave}') <> '+5511987654321' THEN RAISE EXCEPTION 'link sem sinal ou Pix: %', v_r; END IF;
  -- entrega: o sinal abate e não entra de novo no caixa
  PERFORM decidir_orcamento(v_os, 'aprovado', 30000, null);
  PERFORM mudar_status_os(v_os, 'pronto', null);
  v_corpo := jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 30000, 'desconto', 0, 'total', 30000,
    'itens', jsonb_build_array(jsonb_build_object('descricao', 'Troca de bateria', 'quantidade', 1, 'preco_unitario', 30000, 'desconto', 0, 'total', 30000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 30000)));
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, %L, null, 90)$q$, v_os, v_corpo), 'ENTREGA_SINAL_DIVERGENTE');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_set(v_corpo, '{pagamentos}',
    '[{"forma": "sinal", "valor": 10000}, {"forma": "pix", "valor": 20000}]'::jsonb)), 'PRODUTO_NAO_ENCONTRADO');
  v_corpo := jsonb_set(v_corpo, '{pagamentos}', '[{"forma": "sinal", "valor": 10000}, {"forma": "pix", "valor": 20000}]'::jsonb);
  v_r := entregar_os(v_os, v_corpo, null, 90);
  IF (SELECT count(*) FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid) <> 1
     OR NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND forma = 'pix' AND valor = 20000) THEN
    RAISE EXCEPTION 'sinal entrou de novo no caixa na entrega';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM venda_pagamento WHERE venda_id = (v_r ->> 'venda_id')::uuid AND forma = 'sinal' AND valor = 10000) THEN
    RAISE EXCEPTION 'sinal fora dos pagamentos da venda';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT devolver_sinal_os(%L, 'x')$q$, v_os), 'SINAL_INEXISTENTE');
END $$;
ROLLBACK;

\echo '33. fotos da OS: caminho pela empresa, só da empresa da sessão'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente foto', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Redmi Note 12')
  RETURNING id INTO v_os;
  INSERT INTO os_foto (empresa_id, os_id, caminho, tipo, tamanho)
  VALUES (empresa_atual(), v_os, empresa_atual()::text || '/os/' || v_os::text || '/a.jpg', 'image/jpeg', 1000);
  PERFORM teste_esperar_erro(format($q$INSERT INTO os_foto (empresa_id, os_id, caminho, tipo, tamanho)
    VALUES (empresa_atual(), %L, 'outra-empresa/os/x.jpg', 'image/jpeg', 1000)$q$, v_os), 'os_foto_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO os_foto (empresa_id, os_id, caminho, tipo, tamanho)
    VALUES (%L, %L, %L, 'image/jpeg', 1000)$q$, current_setting('teste.emp_b', true), v_os,
    current_setting('teste.emp_b', true) || '/os/x.jpg'), 'row-level security');
  PERFORM teste_esperar_erro($q$UPDATE os_foto SET tamanho = 1$q$, 'permission denied');
  DELETE FROM os_foto WHERE os_id = v_os;
END $$;
ROLLBACK;

\echo '34. contas a pagar e receber: baixa parcial até quitar, baixa só inclusão, cancelamento só sem baixa e manual'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_l uuid;
  v_r jsonb;
BEGIN
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, categoria, natureza, grupo_id, parcela, parcelas)
  VALUES (empresa_atual(), 'pagar', 'Aluguel 1/2', 150000, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'manual', 'Aluguel', 'fixa', gen_random_uuid(), 1, 2)
  RETURNING id INTO v_l;
  PERFORM teste_esperar_erro(format($q$SELECT baixar_lancamento(%L, 150001, (now() AT TIME ZONE 'America/Sao_Paulo')::date, null)$q$, v_l), 'BAIXA_INVALIDA');
  PERFORM teste_esperar_erro(format($q$SELECT baixar_lancamento(%L, 100, (now() AT TIME ZONE 'America/Sao_Paulo')::date + 5, null)$q$, v_l), 'BAIXA_DATA');
  v_r := baixar_lancamento(v_l, 50000, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'Metade em dinheiro');
  IF (v_r ->> 'quitado')::boolean OR (SELECT pago_em FROM lancamento WHERE id = v_l) IS NOT NULL THEN RAISE EXCEPTION 'baixa parcial quitou'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_lancamento(%L)$q$, v_l), 'LANCAMENTO_COM_BAIXA');
  v_r := baixar_lancamento(v_l, 100000, (now() AT TIME ZONE 'America/Sao_Paulo')::date, null);
  IF NOT (v_r ->> 'quitado')::boolean OR (SELECT pago_em FROM lancamento WHERE id = v_l) IS NULL THEN RAISE EXCEPTION 'não quitou'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT baixar_lancamento(%L, 1, (now() AT TIME ZONE 'America/Sao_Paulo')::date, null)$q$, v_l), 'LANCAMENTO_PAGO');
  IF (SELECT count(*) FROM lancamento_baixa WHERE lancamento_id = v_l) <> 2 THEN RAISE EXCEPTION 'baixas não registradas'; END IF;
  PERFORM teste_esperar_erro($q$UPDATE lancamento_baixa SET valor = 1$q$, 'permission denied');
  -- conta gravada já paga (como a entrada paga na hora) fica com o valor todo pago
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, pago_em, origem)
  VALUES (empresa_atual(), 'pagar', 'Compra paga', 9000, (now() AT TIME ZONE 'America/Sao_Paulo')::date, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'entrada') RETURNING id INTO v_l;
  IF (SELECT valor_pago FROM lancamento WHERE id = v_l) <> 9000 THEN RAISE EXCEPTION 'valor pago não completou'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_lancamento(%L)$q$, v_l), 'LANCAMENTO_AUTOMATICO');
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem)
  VALUES (empresa_atual(), 'receber', 'Serviço', 3000, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'manual') RETURNING id INTO v_l;
  PERFORM cancelar_lancamento(v_l);
  PERFORM teste_esperar_erro(format($q$SELECT baixar_lancamento(%L, 100, (now() AT TIME ZONE 'America/Sao_Paulo')::date, null)$q$, v_l), 'LANCAMENTO_CANCELADO');
  PERFORM teste_esperar_erro($q$INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, parcela)
    VALUES (empresa_atual(), 'pagar', 'x', 100, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'manual', 2)$q$, 'lancamento_parcela_de');
END $$;
ROLLBACK;

\echo '35. contas do dinheiro: contas iniciais, saldo pelo extrato, transferência, baixa na conta e fechamento do caixa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_caixa_conta uuid := (SELECT conta_dinheiro_id FROM empresa);
  v_banco uuid := (SELECT conta_pix_id FROM empresa);
  v_nova uuid;
  v_l uuid;
  v_cx uuid;
BEGIN
  IF v_caixa_conta IS NULL OR v_banco IS NULL OR (SELECT count(*) FROM conta_financeira) < 2 THEN RAISE EXCEPTION 'empresa sem contas iniciais'; END IF;
  v_nova := criar_conta_financeira('Banco do bairro', 'banco', 10000);
  PERFORM teste_esperar_erro($q$SELECT criar_conta_financeira('banco do bairro', 'banco', 0)$q$, 'CONTA_DUPLICADA');
  PERFORM transferir_entre_contas(v_nova, v_caixa_conta, 3000, v_hoje, 'troco');
  PERFORM teste_esperar_erro(format($q$SELECT transferir_entre_contas(%L, %L, 100, %L, null)$q$, v_nova, v_nova, v_hoje), 'TRANSFERENCIA_MESMA_CONTA');
  IF (SELECT sum(valor) FROM conta_movimento WHERE conta_id = v_nova) <> 7000 THEN RAISE EXCEPTION 'saldo da conta nova errado'; END IF;
  -- baixa: receber entra, pagar sai
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) VALUES (empresa_atual(), 'receber', 'Cartão a receber', 5000, v_hoje, 'manual')
  RETURNING id INTO v_l;
  PERFORM teste_esperar_erro(format($q$SELECT baixar_lancamento(%L, 2000, %L, null, %L)$q$, v_l, v_hoje, gen_random_uuid()), 'CONTA_NAO_ENCONTRADA');
  PERFORM baixar_lancamento(v_l, 2000, v_hoje, null, v_banco);
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) VALUES (empresa_atual(), 'pagar', 'Internet', 1500, v_hoje, 'manual')
  RETURNING id INTO v_l;
  PERFORM baixar_lancamento(v_l, 1500, v_hoje, null, v_banco);
  IF (SELECT sum(valor) FROM conta_movimento WHERE conta_id = v_banco AND origem = 'baixa') <> 500 THEN RAISE EXCEPTION 'baixas na conta erradas'; END IF;
  -- fechamento: Pix conferido e dinheiro do dia
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor, descricao) VALUES
    (empresa_atual(), v_cx, 'abertura', 'dinheiro', 10000, 'troco'),
    (empresa_atual(), v_cx, 'venda', 'dinheiro', 5000, 'venda'),
    (empresa_atual(), v_cx, 'sangria', 'dinheiro', 2000, 'depósito'),
    (empresa_atual(), v_cx, 'venda', 'pix', 3000, 'venda');
  UPDATE caixa SET status = 'fechado', fechado_em = now(), esperado = '{"dinheiro": 13000, "pix": 3000, "debito": 0, "credito": 0}',
                   contado = '{"dinheiro": 13000, "pix": 3000, "debito": 0, "credito": 0}', diferenca = 0 WHERE id = v_cx;
  IF (SELECT valor FROM conta_movimento WHERE origem_id = v_cx AND conta_id = v_caixa_conta) <> 5000 THEN RAISE EXCEPTION 'dinheiro do dia errado'; END IF;
  IF (SELECT valor FROM conta_movimento WHERE origem_id = v_cx AND conta_id = v_banco) <> 3000 THEN RAISE EXCEPTION 'Pix do dia errado'; END IF;
  PERFORM teste_esperar_erro($q$UPDATE conta_movimento SET valor = 1$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$INSERT INTO conta_movimento (empresa_id, conta_id, origem, valor, descricao, data)
    VALUES (empresa_atual(), (SELECT conta_pix_id FROM empresa), 'caixa', 1, 'x', current_date)$q$, 'permission denied');
END $$;
ROLLBACK;

\echo '36. crediário: parcelas a receber dentro do limite, fora do caixa; cancelar a venda cancela as parcelas se nada foi pago'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_cli uuid;
  v_sem uuid;
  v_prod uuid;
  v_cx uuid;
  v_r jsonb;
  v_corpo jsonb;
  v_l uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, limite_crediario) VALUES (empresa_atual(), 'Cliente crediário', true, 50000) RETURNING id INTO v_cli;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente sem limite', true) RETURNING id INTO v_sem;
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Fone crediário', 'acessorio', 30000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 10000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_corpo := jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'cliente_id', v_cli, 'subtotal', 30000, 'desconto', 0, 'total', 30000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 30000, 'desconto', 0, 'total', 30000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'crediario', 'valor', 30000, 'parcelas', 3, 'vencimento', v_hoje + 30)));
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_corpo - 'cliente_id'), 'CREDIARIO_SEM_CLIENTE');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_set(v_corpo, '{cliente_id}', to_jsonb(v_sem))), 'CREDIARIO_SEM_LIMITE');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, jsonb_set(v_corpo, '{pagamentos,0,vencimento}', to_jsonb(v_hoje - 1))), 'CREDIARIO_VENCIMENTO');
  v_r := registrar_venda(v_corpo);
  IF (SELECT count(*) FROM lancamento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND crediario) <> 3
     OR (SELECT sum(valor) FROM lancamento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND crediario) <> 30000 THEN
    RAISE EXCEPTION 'parcelas do crediário erradas';
  END IF;
  IF EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid) THEN RAISE EXCEPTION 'crediário entrou no caixa'; END IF;
  IF (SELECT vencimento FROM lancamento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND parcela = 3) <> (v_hoje + 30 + interval '2 months')::date THEN
    RAISE EXCEPTION 'vencimento da 3ª parcela errado';
  END IF;
  -- limite: devendo 300 de 500, outra de 300 não passa
  PERFORM teste_esperar_erro(format($q$SELECT registrar_venda(%L)$q$, v_corpo), 'CREDIARIO_LIMITE');
  -- cancelar sem nada pago: parcelas canceladas, sem estorno no caixa
  PERFORM cancelar_venda((v_r ->> 'venda_id')::uuid, 'Desistiu');
  IF EXISTS (SELECT 1 FROM lancamento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND cancelado_em IS NULL) THEN RAISE EXCEPTION 'parcelas não cancelaram'; END IF;
  IF EXISTS (SELECT 1 FROM caixa_movimento WHERE origem_id = (v_r ->> 'venda_id')::uuid) THEN RAISE EXCEPTION 'cancelar crediário estornou no caixa'; END IF;
  -- com parcela paga, não cancela
  v_r := registrar_venda(v_corpo);
  SELECT id INTO v_l FROM lancamento WHERE origem_id = (v_r ->> 'venda_id')::uuid AND parcela = 1;
  PERFORM baixar_lancamento(v_l, 1000, v_hoje, null, (SELECT conta_dinheiro_id FROM empresa));
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, 'x')$q$, v_r ->> 'venda_id'), 'CREDIARIO_COM_PAGAMENTO');
END $$;
ROLLBACK;

\echo '37. clientes: aniversário com ou sem ano, e-mail conferido, só da empresa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE v_c uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, aniversario, email, endereco)
  VALUES (empresa_atual(), 'Cliente aniversário', true, '1904-02-29', 'cliente@exemplo.com', 'Rua A, 10') RETURNING id INTO v_c;
  PERFORM teste_esperar_erro($q$INSERT INTO pessoa (empresa_id, nome, eh_cliente, email) VALUES (empresa_atual(), 'X', true, 'sem-arroba')$q$, 'pessoa_email_check');
  PERFORM teste_esperar_erro($q$INSERT INTO pessoa (empresa_id, nome, eh_cliente, aniversario) VALUES (empresa_atual(), 'X', true, '1800-01-01')$q$, 'pessoa_aniversario_check');
  UPDATE pessoa SET aniversario = '1990-03-15', observacao = 'Prefere WhatsApp' WHERE id = v_c;
  PERFORM teste_esperar_erro(format($q$INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (%L, 'X', true)$q$, current_setting('teste.emp_b', true)), 'row-level security');
END $$;
ROLLBACK;

\echo '38. comissão: percentual do vendedor gravado na venda e do técnico na entrega; a aplicação não muda depois'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_eu uuid := (SELECT id FROM usuario WHERE auth_id = 'auth|a');
  v_cli uuid;
  v_prod uuid;
  v_cx uuid;
  v_os uuid;
  v_r jsonb;
  v_corpo jsonb;
BEGIN
  PERFORM set_config('app.usuario_id', v_eu::text, true);
  UPDATE usuario SET comissao_venda_bps = 500, comissao_servico_bps = 3000 WHERE id = v_eu;
  PERFORM teste_esperar_erro(format($q$UPDATE usuario SET comissao_venda_bps = 10000 WHERE id = %L$q$, v_eu), 'usuario_comissao_venda_bps_check');
  UPDATE empresa SET comissao_base = 'total';
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente comissão', true) RETURNING id INTO v_cli;
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capa comissão', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 2000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000))));
  IF (SELECT comissao_bps FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 500
     OR (SELECT comissao_base FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 'total' THEN
    RAISE EXCEPTION 'comissão não gravada na venda';
  END IF;
  -- mudar o percentual depois não muda a venda; a aplicação não grava a comissão da venda
  UPDATE usuario SET comissao_venda_bps = 800 WHERE id = v_eu;
  IF (SELECT comissao_bps FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 500 THEN RAISE EXCEPTION 'comissão da venda mudou'; END IF;
  PERFORM teste_esperar_erro(format($q$UPDATE venda SET comissao_bps = 9000 WHERE id = %L$q$, v_r ->> 'venda_id'), 'permission denied');
  -- OS: técnico ganha sobre serviços; a venda da entrega não dá comissão de venda
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, tecnico_id) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Galaxy A15', v_eu)
  RETURNING id INTO v_os;
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario) VALUES (empresa_atual(), v_os, 'servico', 'Troca de tela', 1, 20000);
  PERFORM enviar_orcamento(v_os, 20000);
  PERFORM decidir_orcamento(v_os, 'aprovado', 20000, null);
  PERFORM mudar_status_os(v_os, 'pronto', null);
  IF (SELECT comissao_tecnico_bps FROM os WHERE id = v_os) <> 0 THEN RAISE EXCEPTION 'comissão antes da entrega'; END IF;
  v_r := entregar_os(v_os, jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 20000, 'desconto', 0, 'total', 20000,
    'itens', jsonb_build_array(jsonb_build_object('descricao', 'Troca de tela', 'quantidade', 1, 'preco_unitario', 20000, 'desconto', 0, 'total', 20000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 20000))), null, 90);
  IF (SELECT comissao_tecnico_bps FROM os WHERE id = v_os) <> 3000 OR (SELECT comissao_tecnico_id FROM os WHERE id = v_os) <> v_eu THEN
    RAISE EXCEPTION 'comissão do técnico não gravada na entrega';
  END IF;
  IF (SELECT comissao_bps FROM venda WHERE id = (v_r ->> 'venda_id')::uuid) <> 0 THEN RAISE EXCEPTION 'venda da OS deu comissão de venda'; END IF;
  PERFORM teste_esperar_erro(format($q$UPDATE os SET comissao_tecnico_bps = 9000 WHERE id = %L$q$, v_os), 'permission denied');
END $$;
ROLLBACK;

\echo '39. crediário importado: parcela a receber sem venda, só de crediário e com cliente'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_cli uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente antigo', true) RETURNING id INTO v_cli;
  INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas)
  VALUES (empresa_atual(), 'receber', 'Crediário do sistema anterior', v_cli, 15000, current_date - 10, 'migracao', true, 2, 5);
  PERFORM teste_esperar_erro(format($q$INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario)
    VALUES (empresa_atual(), 'receber', 'X', %L, 100, current_date, 'migracao', false)$q$, v_cli), 'lancamento_migracao_crediario');
  PERFORM teste_esperar_erro($q$INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, crediario)
    VALUES (empresa_atual(), 'receber', 'X', 100, current_date, 'migracao', true)$q$, 'lancamento_migracao_crediario');
  PERFORM teste_esperar_erro($q$INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem)
    VALUES (empresa_atual(), 'receber', 'X', 100, current_date, 'outra')$q$, 'lancamento_origem_check');
END $$;
ROLLBACK;

\echo '40. IMEI pendente: aparelho entra sem IMEI, mas só vende depois de informar'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_item uuid;
BEGIN
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, condicao, custo, status)
  VALUES (empresa_atual(), v_loja, 'iphone-13-128-estelar', 'seminovo', 100000, 'disponivel') RETURNING id INTO v_item;
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'vendido' WHERE id = %L$q$, v_item), 'IMEI_PENDENTE');
  PERFORM teste_esperar_erro($q$INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, condicao, custo, status)
    VALUES (empresa_atual(), (SELECT id FROM loja LIMIT 1), 'iphone-13-128-estelar', 'seminovo', 1, 'vendido')$q$, 'IMEI_PENDENTE');
  UPDATE item_serializado SET imei1 = '356938035643809' WHERE id = v_item;
  UPDATE item_serializado SET status = 'vendido' WHERE id = v_item;
END $$;
ROLLBACK;

\echo '41. catálogo: linha Apple além do iPhone e modelo da loja que só ela enxerga'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_id text;
  v_mesmo text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM modelo WHERE categoria = 'tablet' AND nome LIKE 'iPad%')
     OR NOT EXISTS (SELECT 1 FROM modelo WHERE categoria = 'notebook' AND nome LIKE 'MacBook%')
     OR NOT EXISTS (SELECT 1 FROM modelo WHERE categoria = 'relogio') OR NOT EXISTS (SELECT 1 FROM modelo WHERE nome LIKE 'AirPods%') THEN
    RAISE EXCEPTION 'linha Apple incompleta';
  END IF;
  v_id := criar_modelo_loja('{"marca":"Samsung","categoria":"celular","nome":"Galaxy S23","capacidade_gb":"256","cor":"Preto"}');
  IF v_id NOT LIKE 'loja-%' THEN RAISE EXCEPTION 'id do modelo da loja errado: %', v_id; END IF;
  v_mesmo := criar_modelo_loja('{"marca":"Samsung","categoria":"celular","nome":"galaxy  s23","capacidade_gb":"256","cor":"preto"}');
  IF v_mesmo <> v_id THEN RAISE EXCEPTION 'cadastrou o mesmo modelo duas vezes'; END IF;
  IF criar_modelo_loja('{"marca":"Apple","categoria":"celular","nome":"iPhone 15","capacidade_gb":"128","cor":"Preto"}') <> 'iphone-15-128-preto' THEN
    RAISE EXCEPTION 'deveria devolver o modelo do catálogo';
  END IF;
  PERFORM teste_esperar_erro($q$SELECT criar_modelo_loja('{"marca":"Marca nenhuma","nome":"X1"}')$q$, 'MODELO_MARCA');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo (id, marca_id, categoria, nome) VALUES ('global-x', 1, 'celular', 'Global X')$q$, 'row-level security');
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, serial, condicao, custo)
  VALUES (empresa_atual(), (SELECT id FROM loja LIMIT 1), v_id, 'R5CT12ABCDE', 'seminovo', 150000);
  -- a outra loja não vê o modelo, mas vê o catálogo
  PERFORM set_config('app.empresa_id', current_setting('teste.emp_b'), true);
  IF EXISTS (SELECT 1 FROM modelo WHERE id = v_id) THEN RAISE EXCEPTION 'outra loja viu o modelo da loja'; END IF;
  IF NOT EXISTS (SELECT 1 FROM modelo WHERE id = 'iphone-15-128-preto') THEN RAISE EXCEPTION 'outra loja não viu o catálogo'; END IF;
END $$;
ROLLBACK;

\echo '42. devolução parcial: valor pelo que foi pago, estoque, reembolso no caixa, sem passar do resto; venda com devolução não cancela'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_prod uuid;
  v_cx uuid;
  v_r jsonb;
  v_venda uuid;
  v_item bigint;
  v_d jsonb;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capa devolução', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 2000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 15000, 'desconto', 1000, 'total', 14000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 3, 'preco_unitario', 5000, 'desconto', 1000, 'total', 14000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 14000))));
  v_venda := (v_r ->> 'venda_id')::uuid;
  SELECT id INTO v_item FROM venda_item WHERE venda_id = v_venda;
  PERFORM teste_esperar_erro(format($q$SELECT devolver_itens(%L)$q$, jsonb_build_object('venda_id', v_venda, 'forma', 'pix', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 1)))), 'MOTIVO_OBRIGATORIO');
  PERFORM teste_esperar_erro(format($q$SELECT devolver_itens(%L)$q$, jsonb_build_object('venda_id', v_venda, 'motivo', 'x', 'forma', 'credito', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 1)))), 'DEVOLUCAO_FORMA');
  v_d := devolver_itens(jsonb_build_object('venda_id', v_venda, 'motivo', 'Não serviu', 'forma', 'pix', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 1))));
  IF (v_d ->> 'valor')::bigint <> 4667 THEN RAISE EXCEPTION 'valor da 1ª devolução errado: %', v_d; END IF;
  IF (SELECT quantidade FROM produto_saldo WHERE produto_id = v_prod) <> 3 THEN RAISE EXCEPTION 'capa não voltou ao estoque'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE caixa_id = v_cx AND tipo = 'estorno' AND forma = 'pix' AND valor = 4667) THEN RAISE EXCEPTION 'reembolso fora do caixa'; END IF;
  IF (SELECT custo FROM devolucao WHERE id = (v_d ->> 'devolucao_id')::uuid) <> 2000 THEN RAISE EXCEPTION 'custo da devolução errado'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT devolver_itens(%L)$q$, jsonb_build_object('venda_id', v_venda, 'motivo', 'x', 'forma', 'pix', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 3)))), 'DEVOLUCAO_ACIMA');
  -- as duas últimas fecham os centavos
  v_d := devolver_itens(jsonb_build_object('venda_id', v_venda, 'motivo', 'Desistiu', 'forma', 'dinheiro', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 2))));
  IF (v_d ->> 'valor')::bigint <> 9333 THEN RAISE EXCEPTION 'valor da 2ª devolução errado: %', v_d; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT devolver_itens(%L)$q$, jsonb_build_object('venda_id', v_venda, 'motivo', 'x', 'forma', 'pix', 'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_item, 'quantidade', 1)))), 'DEVOLUCAO_ACIMA');
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, 'x')$q$, v_venda), 'VENDA_COM_DEVOLUCAO');
  PERFORM teste_esperar_erro($q$INSERT INTO devolucao (empresa_id, venda_id, motivo, forma, destino, valor, custo, caixa_id) VALUES (empresa_atual(), gen_random_uuid(), 'x', 'pix', 'disponivel', 1, 1, gen_random_uuid())$q$, 'permission denied');
END $$;
ROLLBACK;

\echo '43. recebimento do crediário no caixa: entra no caixa aberto e baixa a parcela; sem caixa, recusa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_cli uuid;
  v_l uuid;
  v_cx uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente balcão', true) RETURNING id INTO v_cli;
  INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario)
  VALUES (empresa_atual(), 'receber', 'Parcela balcão', v_cli, 30000, current_date, 'migracao', true) RETURNING id INTO v_l;
  PERFORM teste_esperar_erro(format($q$SELECT receber_no_caixa(%L, 30000, 'dinheiro', null)$q$, v_l), 'CAIXA_FECHADO');
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), (SELECT id FROM loja LIMIT 1)) RETURNING id INTO v_cx;
  PERFORM teste_esperar_erro(format($q$SELECT receber_no_caixa(%L, 30000, 'credito', null)$q$, v_l), 'RECEBIMENTO_FORMA');
  PERFORM receber_no_caixa(v_l, 30000, 'pix', null);
  IF (SELECT pago_em FROM lancamento WHERE id = v_l) IS NULL THEN RAISE EXCEPTION 'parcela não foi baixada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE caixa_id = v_cx AND tipo = 'recebimento' AND forma = 'pix' AND valor = 30000) THEN RAISE EXCEPTION 'recebimento fora do caixa'; END IF;
  IF EXISTS (SELECT 1 FROM conta_movimento WHERE origem_id = v_l) THEN RAISE EXCEPTION 'recebimento no caixa não deveria ir direto para a conta'; END IF;
END $$;
ROLLBACK;

\echo '44. orçamento de venda: número, link do cliente só do seu token, aceitar só aberto e dentro da validade'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_id uuid;
  v_r jsonb;
  v_token text := 'orcamentoTesteToken0123456789abcdefXYZ';
BEGIN
  INSERT INTO orcamento_venda (empresa_id, numero, carrinho, resumo, total, validade, token)
  VALUES (empresa_atual(), proximo_numero('orcamento'), '{}', '{"total":311900}', 311900, current_date + 7, v_token) RETURNING id INTO v_id;
  IF (SELECT numero FROM orcamento_venda WHERE id = v_id) <> 1 THEN RAISE EXCEPTION 'numeração do orçamento errada'; END IF;
  -- sem empresa na sessão, como o link do cliente
  PERFORM set_config('app.empresa_id', '', true);
  IF EXISTS (SELECT 1 FROM orcamento_venda) THEN RAISE EXCEPTION 'orçamento visível sem empresa e sem token'; END IF;
  v_r := orcamento_publico(v_token);
  IF v_r IS NULL OR (v_r -> 'resumo' ->> 'total')::bigint <> 311900 OR v_r ->> 'status' <> 'aberto' THEN RAISE EXCEPTION 'orçamento público errado: %', v_r; END IF;
  IF orcamento_publico('outroTokenQueNaoExiste0123456789abcdef') IS NOT NULL THEN RAISE EXCEPTION 'token errado devolveu orçamento'; END IF;
  PERFORM aceitar_orcamento_publico(v_token);
  PERFORM aceitar_orcamento_publico(v_token); -- tocar de novo não dá erro
END $$;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_id uuid := (SELECT id FROM orcamento_venda LIMIT 1);
BEGIN
  IF (SELECT status FROM orcamento_venda WHERE id = v_id) <> 'aceito' OR (SELECT aceito_em FROM orcamento_venda WHERE id = v_id) IS NULL THEN
    RAISE EXCEPTION 'aceitar pelo link não marcou';
  END IF;
  PERFORM teste_esperar_erro(format($q$UPDATE orcamento_venda SET status = 'aberto' WHERE id = %L$q$, v_id), 'ORCAMENTO_SITUACAO');
  PERFORM teste_esperar_erro(format($q$UPDATE orcamento_venda SET status = 'vendido' WHERE id = %L$q$, v_id), 'check');
  UPDATE orcamento_venda SET status = 'cancelado' WHERE id = v_id;
  INSERT INTO orcamento_venda (empresa_id, numero, carrinho, resumo, total, validade, token)
  VALUES (empresa_atual(), proximo_numero('orcamento'), '{}', '{}', 1, (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1, 'orcamentoVencidoToken0123456789abcdefXY');
  PERFORM set_config('app.empresa_id', '', true);
  PERFORM teste_esperar_erro($q$SELECT aceitar_orcamento_publico('orcamentoVencidoToken0123456789abcdefXY')$q$, 'ORCAMENTO_VENCIDO');
END $$;
ROLLBACK;

\echo '45. passos dispensados do "Começar a usar": só os opcionais, e só na própria empresa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT passos_dispensados FROM empresa) <> '{}'::text[] THEN RAISE EXCEPTION 'loja deveria nascer sem passo dispensado'; END IF;
  UPDATE empresa SET passos_dispensados = '{equipe,maquininha}';
  IF (SELECT count(*) FROM empresa WHERE passos_dispensados = '{equipe,maquininha}') <> 1 THEN RAISE EXCEPTION 'passo dispensado não gravou'; END IF;
  PERFORM teste_esperar_erro($q$UPDATE empresa SET passos_dispensados = '{venda}'$q$, 'check');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET passos_dispensados = '{conta}'$q$, 'check');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF (SELECT passos_dispensados FROM empresa) <> '{}'::text[] THEN RAISE EXCEPTION 'passo dispensado vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '46. cancelar OS: só pela função, com motivo, sem sinal guardado e antes de entregar; cancelada não muda mais'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente cancela', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'iPhone 13')
  RETURNING id INTO v_os;
  -- a aplicação não marca cancelada sozinha
  PERFORM teste_esperar_erro(format($q$UPDATE os SET status = 'cancelada' WHERE id = %L$q$, v_os), 'OS_CANCELAR_PELA_FICHA');
  PERFORM teste_esperar_erro(format($q$SELECT mudar_status_os(%L, 'cancelada', 'x')$q$, v_os), 'OS_CANCELAR_PELA_FICHA');
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_os(%L, '   ')$q$, v_os), 'MOTIVO_OBRIGATORIO');
  -- com sinal guardado, pede para devolver antes
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'servico', 'Troca de tela', 1, 50000);
  PERFORM enviar_orcamento(v_os, 50000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja);
  PERFORM registrar_sinal_os(v_os, 10000, 'pix');
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_os(%L, 'Cliente desistiu')$q$, v_os), 'OS_COM_SINAL');
  PERFORM devolver_sinal_os(v_os, 'Cliente desistiu');
  PERFORM cancelar_os(v_os, '  Aberta em duplicidade  ');
  IF (SELECT status FROM os WHERE id = v_os) <> 'cancelada' THEN RAISE EXCEPTION 'OS não foi cancelada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM os_historico WHERE os_id = v_os AND status_de = 'aguardando_aprovacao' AND status_para = 'cancelada'
                 AND nota = 'Cancelada · Aberta em duplicidade') THEN RAISE EXCEPTION 'cancelamento fora do histórico'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE entidade = 'os' AND entidade_id = v_os::text AND acao = 'cancelar'
                 AND dados ->> 'motivo' = 'Aberta em duplicidade') THEN RAISE EXCEPTION 'cancelamento fora da auditoria'; END IF;
  -- cancelada não muda mais
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_os(%L, 'de novo')$q$, v_os), 'OS_CANCELADA');
  PERFORM teste_esperar_erro(format($q$SELECT mudar_status_os(%L, 'orcamento', null)$q$, v_os), 'OS_CANCELADA');
  PERFORM teste_esperar_erro(format($q$SELECT registrar_sinal_os(%L, 10000, 'pix')$q$, v_os), 'OS_CANCELADA');
  PERFORM teste_esperar_erro(format($q$SELECT decidir_orcamento(%L, 'aprovado', 50000, null)$q$, v_os), 'ORCAMENTO_SEM_ENVIO');
  PERFORM teste_esperar_erro(format($q$SELECT entregar_os(%L, null, null, 0)$q$, v_os), 'OS_NAO_PRONTA');
  INSERT INTO os_historico (empresa_id, os_id, nota) VALUES (empresa_atual(), v_os, 'Cliente avisado'); -- anotar continua valendo
END $$;
ROLLBACK;

\echo '47. devolver valor da entrega da OS: reembolso no caixa, peça não volta ao estoque, nota na OS; cancelar continua recusado'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cli uuid;
  v_os uuid;
  v_peca uuid;
  v_cx uuid;
  v_r jsonb;
  v_d jsonb;
  v_venda uuid;
  v_serv bigint;
  v_item_peca bigint;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente reembolso OS', true) RETURNING id INTO v_cli;
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Bateria A54', 'peca', 6000) RETURNING id INTO v_peca;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_peca, 'entrada', 1, 2500);
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'Galaxy A54')
  RETURNING id INTO v_os;
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'servico', 'Troca de bateria', 1, 5000);
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, produto_id, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'peca', v_peca, 'Bateria A54', 1, 6000);
  PERFORM enviar_orcamento(v_os, 11000);
  PERFORM decidir_orcamento(v_os, 'aprovado', 11000, null);
  PERFORM mudar_status_os(v_os, 'pronto', null);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_r := entregar_os(v_os, jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 11000, 'desconto', 0, 'total', 11000,
    'itens', jsonb_build_array(
      jsonb_build_object('descricao', 'Troca de bateria', 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000),
      jsonb_build_object('produto_id', v_peca, 'quantidade', 1, 'preco_unitario', 6000, 'desconto', 0, 'total', 6000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 11000))), null, 90);
  v_venda := (v_r ->> 'venda_id')::uuid;
  SELECT id INTO v_serv FROM venda_item WHERE venda_id = v_venda AND produto_id IS NULL;
  SELECT id INTO v_item_peca FROM venda_item WHERE venda_id = v_venda AND produto_id = v_peca;
  -- cancelar continua recusado, agora apontando para "Devolver valor"
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_venda(%L, 'teste')$q$, v_venda), 'Devolver valor');
  -- devolve o serviço e a peça: o valor sai do caixa, a peça não volta ao estoque
  v_d := devolver_itens(jsonb_build_object('venda_id', v_venda, 'motivo', 'Cliente desistiu', 'forma', 'pix',
    'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_serv, 'quantidade', 1), jsonb_build_object('venda_item_id', v_item_peca, 'quantidade', 1))));
  IF (v_d ->> 'valor')::bigint <> 11000 THEN RAISE EXCEPTION 'valor devolvido errado: %', v_d; END IF;
  IF coalesce((SELECT quantidade FROM produto_saldo WHERE produto_id = v_peca), 0) <> 0 THEN RAISE EXCEPTION 'peça da OS voltou ao estoque'; END IF;
  IF (SELECT custo FROM devolucao WHERE id = (v_d ->> 'devolucao_id')::uuid) <> 0 THEN RAISE EXCEPTION 'custo da peça saiu do gasto'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE caixa_id = v_cx AND tipo = 'estorno' AND forma = 'pix' AND valor = 11000) THEN RAISE EXCEPTION 'reembolso fora do caixa'; END IF;
  IF (SELECT status FROM os WHERE id = v_os) <> 'entregue' THEN RAISE EXCEPTION 'OS saiu de entregue'; END IF;
  IF NOT EXISTS (SELECT 1 FROM os_historico WHERE os_id = v_os AND nota LIKE 'Valor devolvido ao cliente: R$ 110,00 em Pix · Cliente desistiu · VD %')
    THEN RAISE EXCEPTION 'devolução fora do histórico da OS'; END IF;
  -- nada mais a devolver
  PERFORM teste_esperar_erro(format($q$SELECT devolver_itens(%L)$q$, jsonb_build_object('venda_id', v_venda, 'motivo', 'x', 'forma', 'pix',
    'itens', jsonb_build_array(jsonb_build_object('venda_item_id', v_serv, 'quantidade', 1)))), 'DEVOLUCAO_ACIMA');
END $$;
ROLLBACK;

\echo '48. clientes: indicado por outro cliente da mesma loja; pós-venda feito só inclui, uma vez por venda e marco; link de avaliação só https'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_quem uuid;
  v_novo uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Quem indicou', true) RETURNING id INTO v_quem;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, origem, indicado_por) VALUES (empresa_atual(), 'Indicado', true, 'Indicação', v_quem) RETURNING id INTO v_novo;
  IF (SELECT count(*) FROM pessoa WHERE indicado_por = v_quem) <> 1 THEN RAISE EXCEPTION 'indicação não gravou'; END IF;
  PERFORM teste_esperar_erro(format($q$UPDATE pessoa SET indicado_por = id WHERE id = %L$q$, v_quem), 'pessoa_indicado_por_outro');
  -- quem não é cliente desta loja não serve (FK composta com a empresa)
  PERFORM teste_esperar_erro(format($q$UPDATE pessoa SET indicado_por = %L WHERE id = %L$q$, gen_random_uuid(), v_novo), 'pessoa_indicado_por_fk');
  -- apagar quem indicou (o "apagar dados de exemplo" apaga clientes) só tira a indicação
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'pessoa_indicado_por_fk') NOT LIKE '%ON DELETE SET NULL (indicado_por)%'
    THEN RAISE EXCEPTION 'apagar quem indicou deveria só limpar a indicação'; END IF;
END $$;
ROLLBACK;
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_prod uuid;
  v_cx uuid;
  v_venda uuid;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capinha pós-venda', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 1, 1000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_venda := (registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000)))) ->> 'venda_id')::uuid;
  INSERT INTO posvenda_feito (empresa_id, venda_id, marco) VALUES (empresa_atual(), v_venda, 7);
  INSERT INTO posvenda_feito (empresa_id, venda_id, marco) VALUES (empresa_atual(), v_venda, 15);
  PERFORM teste_esperar_erro(format($q$INSERT INTO posvenda_feito (empresa_id, venda_id, marco) VALUES (empresa_atual(), %L, 7)$q$, v_venda), 'posvenda_feito_empresa_id_venda_id_marco_key');
  PERFORM teste_esperar_erro(format($q$INSERT INTO posvenda_feito (empresa_id, venda_id, marco) VALUES (empresa_atual(), %L, 8)$q$, v_venda), 'posvenda_feito_marco_check');
  PERFORM teste_esperar_erro($q$UPDATE posvenda_feito SET marco = 30$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM posvenda_feito$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$INSERT INTO posvenda_feito (empresa_id, venda_id, marco, usuario_id) VALUES (empresa_atual(), gen_random_uuid(), 30, gen_random_uuid())$q$, 'permission denied');
  -- link de avaliação: só https
  UPDATE empresa SET avaliacao_google = 'https://g.page/r/exemplo/review';
  PERFORM teste_esperar_erro($q$UPDATE empresa SET avaliacao_google = 'http://g.page/r/exemplo'$q$, 'empresa_avaliacao_google_check');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET avaliacao_google = 'javascript:alert(1)'$q$, 'empresa_avaliacao_google_check');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM posvenda_feito) THEN RAISE EXCEPTION 'pós-venda feito vazou para outra empresa'; END IF;
  PERFORM teste_esperar_erro($q$INSERT INTO posvenda_feito (empresa_id, venda_id, marco) VALUES (empresa_atual(), gen_random_uuid(), 7)$q$, 'posvenda_feito_empresa_id_venda_id_fkey');
END $$;
ROLLBACK;

\echo '49. marcadores do aparelho: até 10, de 1 a 30 letras, sem repetir; só na própria empresa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_item uuid;
BEGIN
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, serial, condicao, custo, status)
  VALUES (empresa_atual(), (SELECT id FROM loja LIMIT 1), 'iphone-15-128-preto', 'MARC49X', 'seminovo', 100000, 'disponivel')
  RETURNING id INTO v_item;
  IF (SELECT marcadores FROM item_serializado WHERE id = v_item) <> '{}'::text[] THEN RAISE EXCEPTION 'aparelho deveria nascer sem marcador'; END IF;
  UPDATE item_serializado SET marcadores = '{"Bateria trocada","Anunciado no Instagram"}' WHERE id = v_item;
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET marcadores = '{"Bateria trocada","bateria trocada"}' WHERE id = %L$q$, v_item), 'item_marcadores_validos');
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET marcadores = '{""}' WHERE id = %L$q$, v_item), 'item_marcadores_validos');
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET marcadores = ARRAY[repeat('x', 31)] WHERE id = %L$q$, v_item), 'item_marcadores_validos');
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET marcadores = ARRAY(SELECT 'm' || g FROM generate_series(1, 11) g) WHERE id = %L$q$, v_item), 'item_marcadores_validos');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM item_serializado WHERE serial = 'MARC49X') THEN RAISE EXCEPTION 'aparelho com marcador vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '50. lista de etiquetas de aparelho: loja nasce com 4, nome de até 30 letras'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT array_agg(nome ORDER BY ordem) FROM lista_opcao WHERE tipo = 'marcador') <> ARRAY['Vitrine', 'Anunciado no Instagram', 'Bateria trocada', 'Tela trocada'] THEN
    RAISE EXCEPTION 'empresa nova deveria nascer com as etiquetas padrão';
  END IF;
  INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'marcador', 'Caixa original');
  PERFORM teste_esperar_erro(format($q$INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'marcador', %L)$q$, repeat('x', 31)), 'lista_marcador_curto');
  -- outras listas continuam aceitando até 60
  INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'defeito', repeat('y', 45));
END $$;
ROLLBACK;

\echo '51. produto de qualquer tipo: outro produto, categoria da loja de até 40 letras; lista de categorias padrão'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT array_agg(nome ORDER BY ordem) FROM lista_opcao WHERE tipo = 'categoria_produto') <> ARRAY['Capas e películas', 'Carregadores e cabos', 'Fones e caixas de som', 'Informática', 'Games', 'Mobilidade elétrica'] THEN
    RAISE EXCEPTION 'empresa nova deveria nascer com as categorias de produto padrão';
  END IF;
  INSERT INTO produto (empresa_id, nome, categoria, grupo) VALUES (empresa_atual(), 'Caixa de som', 'outro', 'Fones e caixas de som');
  PERFORM teste_esperar_erro(format($q$INSERT INTO produto (empresa_id, nome, categoria, grupo) VALUES (empresa_atual(), 'X', 'outro', %L)$q$, repeat('x', 41)), 'produto_grupo_valido');
  PERFORM teste_esperar_erro($q$INSERT INTO produto (empresa_id, nome, categoria, grupo) VALUES (empresa_atual(), 'X', 'outro', ' Som')$q$, 'produto_grupo_valido');
  PERFORM teste_esperar_erro($q$INSERT INTO produto (empresa_id, nome, categoria) VALUES (empresa_atual(), 'X', 'servico')$q$, 'produto_categoria_check');
  PERFORM teste_esperar_erro(format($q$INSERT INTO lista_opcao (empresa_id, tipo, nome) VALUES (empresa_atual(), 'categoria_produto', %L)$q$, repeat('x', 41)), 'lista_categoria_produto_curta');
END $$;
ROLLBACK;

\echo '52. compra de cliente: CPF, conta desvinculada e caixa aberto; entrada do cliente, saída do caixa e desfazer com limite'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_cli uuid;
  v_outro uuid;
  v_cx uuid;
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_ok jsonb := '{"conta":true,"liga":true,"tela":false}';
  v_p jsonb;
  v_r jsonb;
  v_r2 jsonb;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Vendedor do usado', true) RETURNING id INTO v_cli;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, documento) VALUES (empresa_atual(), 'Outro cliente', true, '11144477735') RETURNING id INTO v_outro;
  v_p := jsonb_build_object('loja_id', v_loja, 'cliente_id', v_cli, 'cpf', '52998224725', 'forma', 'dinheiro',
    'data', current_date, 'total', 150000,
    'itens', jsonb_build_array(jsonb_build_object('modelo_id', 'iphone-15-128-preto', 'serial', 'COMPRA52A', 'condicao', 'usado',
      'custo', 150000, 'preco', 199000, 'checklist', v_ok)));
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p), 'CAIXA_FECHADO');
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), v_cx, 'abertura', 'dinheiro', 200000);
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p || '{"forma":"credito"}'), 'COMPRA_FORMA');
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p || '{"cpf":"123"}'), 'COMPRA_SEM_CPF');
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p || '{"cpf":"11144477735"}'), 'CPF_DE_OUTRO_CLIENTE');
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p || '{"total":100}'), 'TOTAL_NAO_CONFERE');
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', jsonb_set(v_p, '{itens,0,checklist}', '{"conta":false}')), 'COMPRA_BLOQUEADA');
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', v_p #- '{itens,0,checklist}'), 'COMPRA_BLOQUEADA');
  v_r := registrar_compra_cliente(v_p);
  IF NOT EXISTS (SELECT 1 FROM entrada WHERE id = (v_r ->> 'entrada_id')::uuid AND tipo = 'cliente' AND cliente_id = v_cli AND total = 150000) THEN
    RAISE EXCEPTION 'entrada do cliente errada'; END IF;
  IF (SELECT documento FROM pessoa WHERE id = v_cli) <> '52998224725' THEN RAISE EXCEPTION 'o CPF deveria ficar no cadastro do cliente'; END IF;
  IF (SELECT status FROM item_serializado WHERE serial = 'COMPRA52A') <> 'em_revisao' THEN RAISE EXCEPTION 'aparelho comprado deveria entrar em revisão'; END IF;
  IF (SELECT checklist ->> 'tela' FROM compra_cliente_item c JOIN item_serializado i ON i.id = c.item_id WHERE i.serial = 'COMPRA52A') <> 'false' THEN
    RAISE EXCEPTION 'checklist da avaliação não ficou guardado'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE caixa_id = v_cx AND tipo = 'compra' AND forma = 'dinheiro' AND valor = 150000 AND origem_id = (v_r ->> 'entrada_id')::uuid) THEN
    RAISE EXCEPTION 'pagamento ao cliente fora do caixa'; END IF;
  IF EXISTS (SELECT 1 FROM lancamento WHERE origem_id = (v_r ->> 'entrada_id')::uuid) THEN RAISE EXCEPTION 'compra de cliente não gera conta a pagar'; END IF;
  -- cadastro com outro CPF: o banco não troca o CPF sozinho
  PERFORM teste_esperar_erro(format('SELECT registrar_compra_cliente(%L)', jsonb_set(v_p || '{"cpf":"11144477735"}', '{itens,0,serial}', '"COMPRA52B"')), 'CPF_DIFERENTE');
  -- direto na tabela: sem cliente, checklist sem a conta ou forma fora de dinheiro/Pix, o banco recusa
  PERFORM teste_esperar_erro(format($q$INSERT INTO entrada (empresa_id, loja_id, numero, tipo, data, total) VALUES (empresa_atual(), %L, 999052, 'cliente', current_date, 1)$q$, v_loja), 'entrada_cliente_completa');
  PERFORM teste_esperar_erro(format($q$INSERT INTO compra_cliente_item (empresa_id, entrada_id, item_id, checklist) SELECT empresa_atual(), %L, id, '{"conta":false}' FROM item_serializado WHERE serial = 'COMPRA52A'$q$, v_r ->> 'entrada_id'), 'compra_cliente_item_conta_desvinculada');
  PERFORM teste_esperar_erro(format($q$INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), %L, 'compra', 'debito', 100)$q$, v_cx), 'caixa_movimento_compra_forma');
  PERFORM teste_esperar_erro($q$UPDATE compra_desfeita SET motivo = 'x'$q$, 'permission denied');

  -- desfazer: motivo obrigatório; aparelho em conserto impede; depois volta o dinheiro e baixa o aparelho, uma vez só
  PERFORM teste_esperar_erro(format('SELECT desfazer_compra_cliente(%L, %L)', v_r ->> 'entrada_id', ' '), 'MOTIVO_OBRIGATORIO');
  UPDATE item_serializado SET status = 'em_conserto' WHERE serial = 'COMPRA52A';
  PERFORM teste_esperar_erro(format('SELECT desfazer_compra_cliente(%L, %L)', v_r ->> 'entrada_id', 'desistiu'), 'COMPRA_COM_APARELHO_MOVIDO');
  UPDATE item_serializado SET status = 'disponivel' WHERE serial = 'COMPRA52A';
  v_r2 := desfazer_compra_cliente((v_r ->> 'entrada_id')::uuid, 'cliente desistiu');
  IF (v_r2 ->> 'itens')::int <> 1 OR (v_r2 ->> 'valor')::bigint <> 150000 THEN RAISE EXCEPTION 'resultado do desfazer errado: %', v_r2; END IF;
  IF (SELECT status FROM item_serializado WHERE serial = 'COMPRA52A') <> 'baixado' THEN RAISE EXCEPTION 'aparelho da compra desfeita deveria ser baixado'; END IF;
  IF NOT EXISTS (SELECT 1 FROM caixa_movimento WHERE caixa_id = v_cx AND tipo = 'compra_desfeita' AND forma = 'dinheiro' AND valor = 150000) THEN
    RAISE EXCEPTION 'dinheiro da compra desfeita não voltou ao caixa'; END IF;
  IF NOT EXISTS (SELECT 1 FROM compra_desfeita WHERE entrada_id = (v_r ->> 'entrada_id')::uuid AND motivo = 'cliente desistiu') THEN
    RAISE EXCEPTION 'compra desfeita sem registro'; END IF;
  PERFORM teste_esperar_erro(format('SELECT desfazer_compra_cliente(%L, %L)', v_r ->> 'entrada_id', 'de novo'), 'COMPRA_JA_DESFEITA');
  PERFORM teste_esperar_erro(format('SELECT desfazer_compra_cliente(%L, %L)', gen_random_uuid(), 'x'), 'COMPRA_NAO_ENCONTRADA');

  -- outra compra (Pix): com o caixa fechado não se desfaz mais
  v_r := registrar_compra_cliente(jsonb_set(v_p || '{"forma":"pix"}', '{itens,0,serial}', '"COMPRA52C"'));
  UPDATE caixa SET status = 'fechado', fechado_em = now(), esperado = '{}', contado = '{}', diferenca = 0 WHERE id = v_cx;
  PERFORM teste_esperar_erro(format('SELECT desfazer_compra_cliente(%L, %L)', v_r ->> 'entrada_id', 'tarde'), 'CAIXA_JA_FECHADO');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM entrada WHERE tipo = 'cliente') OR EXISTS (SELECT 1 FROM compra_cliente_item) OR EXISTS (SELECT 1 FROM compra_desfeita) THEN
    RAISE EXCEPTION 'compra de cliente vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '53. modelos de etiqueta: loja nasce com 3 (um padrão por uso), campos da lista, logo só na pasta da empresa'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT array_agg(nome || ':' || uso || ':' || tamanho || ':' || padrao ORDER BY ordem) FROM modelo_etiqueta)
     <> ARRAY['Vitrine:aparelho:60x40:true', 'Acessórios:produto:50x25:true', 'Interna:aparelho:50x25:false'] THEN
    RAISE EXCEPTION 'empresa nova deveria nascer com os modelos de etiqueta padrão';
  END IF;
  INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'Balcão', 'aparelho', 'a4', ARRAY['modelo', 'qr', 'logo']);
  -- dois padrões para aparelho, nome repetido, campo inventado, bateria em produto, tamanho fora da lista
  PERFORM teste_esperar_erro($q$UPDATE modelo_etiqueta SET padrao = true WHERE nome = 'Interna'$q$, 'modelo_etiqueta_um_padrao');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'vitrine', 'aparelho', 'a4', ARRAY['modelo'])$q$, 'modelo_etiqueta_nome');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'X', 'aparelho', 'a4', ARRAY['custo'])$q$, 'modelo_etiqueta_campos_validos');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'X', 'produto', 'a4', ARRAY['modelo', 'bateria'])$q$, 'modelo_etiqueta_campos_validos');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'X', 'aparelho', '70x30', ARRAY['modelo'])$q$, 'modelo_etiqueta_tamanho_check');
  PERFORM teste_esperar_erro($q$INSERT INTO modelo_etiqueta (empresa_id, nome, uso, tamanho, campos) VALUES (empresa_atual(), 'X', 'aparelho', 'a4', ARRAY[]::text[])$q$, 'modelo_etiqueta_campos_validos');
  -- logo: só dentro da pasta da própria empresa
  UPDATE empresa SET logo_caminho = id::text || '/logo/0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f.png' WHERE id = empresa_atual();
  PERFORM teste_esperar_erro($q$UPDATE empresa SET logo_caminho = gen_random_uuid()::text || '/logo/0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f.png' WHERE id = empresa_atual()$q$, 'empresa_logo_na_pasta_da_empresa');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM modelo_etiqueta WHERE nome = 'Balcão') THEN RAISE EXCEPTION 'modelo de etiqueta vazou para outra empresa'; END IF;
  IF (SELECT count(*) FROM modelo_etiqueta) <> 3 THEN RAISE EXCEPTION 'cada empresa tem os seus modelos'; END IF;
END $$;
ROLLBACK;

\echo '54. WhatsApp do dono: só dígitos com DDD (sem o 55), opcional, cada empresa o seu'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT whatsapp_dono FROM empresa WHERE id = empresa_atual()) IS NOT NULL THEN RAISE EXCEPTION 'empresa nova nasce sem WhatsApp do dono'; END IF;
  UPDATE empresa SET whatsapp_dono = '11987654321' WHERE id = empresa_atual();
  UPDATE empresa SET whatsapp_dono = '1133334444' WHERE id = empresa_atual();
  UPDATE empresa SET whatsapp_dono = NULL WHERE id = empresa_atual();
  PERFORM teste_esperar_erro($q$UPDATE empresa SET whatsapp_dono = '5511987654321' WHERE id = empresa_atual()$q$, 'empresa_whatsapp_dono_valido');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET whatsapp_dono = '(11) 98765-4321' WHERE id = empresa_atual()$q$, 'empresa_whatsapp_dono_valido');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET whatsapp_dono = '01987654321' WHERE id = empresa_atual()$q$, 'empresa_whatsapp_dono_valido');
  UPDATE empresa SET whatsapp_dono = '21999998888' WHERE id = empresa_atual();
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM empresa WHERE whatsapp_dono = '21999998888') THEN RAISE EXCEPTION 'WhatsApp do dono vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '55. checklist de entrada e margens-alvo: só ajustes válidos, conta desvinculada fixa, nome não muda, cada empresa o seu'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a_55', :'emp_a', true) \gset
DO $$
DECLARE v_loja uuid; v_cli uuid; v_os uuid; v_r jsonb;
BEGIN
  IF EXISTS (SELECT 1 FROM checklist_item) OR EXISTS (SELECT 1 FROM margem_alvo) THEN RAISE EXCEPTION 'empresa nova nasce sem ajustes (vale o padrão do core)'; END IF;
  -- item padrão: liga/desliga e, na troca, obrigatório; próprio: p1 a p15 com nome
  INSERT INTO checklist_item (empresa_id, uso, chave, obrigatorio, ativo) VALUES (empresa_atual(), 'troca', 'sinal', false, false);
  INSERT INTO checklist_item (empresa_id, uso, chave, obrigatorio) VALUES (empresa_atual(), 'troca', 'cameras', true);
  INSERT INTO checklist_item (empresa_id, uso, chave, rotulo, obrigatorio) VALUES (empresa_atual(), 'troca', 'p1', 'Caixa original', true);
  INSERT INTO checklist_item (empresa_id, uso, chave, rotulo) VALUES (empresa_atual(), 'os', 'p1', 'Chip na gaveta');
  INSERT INTO checklist_item (empresa_id, uso, chave, ativo) VALUES (empresa_atual(), 'os', 'molhado', false);
  UPDATE checklist_item SET ativo = false, obrigatorio = false WHERE uso = 'troca' AND chave = 'p1';
  -- conta desvinculada não tem ajuste; obrigatório só na troca; chave inventada, p16, nome em item padrão, sem nome em próprio, nome repetido
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave, ativo) VALUES (empresa_atual(), 'troca', 'conta', false)$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave, obrigatorio) VALUES (empresa_atual(), 'os', 'liga', true)$q$, 'checklist_item_obrigatorio_so_troca');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave) VALUES (empresa_atual(), 'os', 'inventada')$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave) VALUES (empresa_atual(), 'troca', 'carcaca')$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave, rotulo) VALUES (empresa_atual(), 'os', 'p16', 'Demais')$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave, rotulo) VALUES (empresa_atual(), 'os', 'liga', 'Liga bem')$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave) VALUES (empresa_atual(), 'os', 'p2')$q$, 'checklist_item_chave_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave, rotulo) VALUES (empresa_atual(), 'os', 'p2', 'chip na gaveta')$q$, 'checklist_item_rotulo');
  PERFORM teste_esperar_erro($q$INSERT INTO checklist_item (empresa_id, uso, chave) VALUES (empresa_atual(), 'troca', 'sinal')$q$, 'checklist_item_empresa_id_uso_chave_key');
  -- nome e chave não mudam (o que foi conferido nas trocas e OS antigas continua igual), nada se apaga
  PERFORM teste_esperar_erro($q$UPDATE checklist_item SET rotulo = 'Outro nome' WHERE chave = 'p1'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE checklist_item SET chave = 'p2' WHERE chave = 'p1'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$DELETE FROM checklist_item$q$, 'permission denied');
  -- margens: de 0 a 90%, categoria da lista, uma por categoria
  INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (empresa_atual(), 'seminovo', 3000);
  UPDATE margem_alvo SET margem_bps = 9000, atualizado_em = now() WHERE categoria = 'seminovo';
  INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (empresa_atual(), 'acessorio', 0);
  PERFORM teste_esperar_erro($q$UPDATE margem_alvo SET margem_bps = 9001 WHERE categoria = 'seminovo'$q$, 'margem_alvo_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (empresa_atual(), 'usado', -1)$q$, 'margem_alvo_valida');
  PERFORM teste_esperar_erro($q$INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (empresa_atual(), 'iphone', 2000)$q$, 'margem_alvo_categoria_check');
  PERFORM teste_esperar_erro($q$INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (empresa_atual(), 'seminovo', 2000)$q$, 'margem_alvo_pkey');
  PERFORM teste_esperar_erro($q$DELETE FROM margem_alvo$q$, 'permission denied');
  -- link do cliente da OS traz o nome dos itens próprios do checklist da OS (só os da OS)
  SELECT id INTO v_loja FROM loja LIMIT 1;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente Checklist', true) RETURNING id INTO v_cli;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho, checklist)
  VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, 'iPhone 12', '{"liga": "ok", "p1": "problema"}') RETURNING id INTO v_os;
  UPDATE os SET acompanhar_token = repeat('k', 40) WHERE id = v_os;
  PERFORM set_config('app.empresa_id', '', true);
  v_r := os_publica(repeat('k', 40));
  IF v_r -> 'checklist_proprios' <> '{"p1": "Chip na gaveta"}'::jsonb THEN RAISE EXCEPTION 'link da OS sem os itens próprios: %', v_r -> 'checklist_proprios'; END IF;
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM checklist_item) OR EXISTS (SELECT 1 FROM margem_alvo) THEN RAISE EXCEPTION 'checklist ou margem vazou para outra empresa'; END IF;
  PERFORM teste_esperar_erro(format($q$INSERT INTO margem_alvo (empresa_id, categoria, margem_bps) VALUES (%L, 'usado', 2000)$q$, current_setting('teste.emp_a_55', true)), 'row-level security');
END $$;
ROLLBACK;

\echo '56. apagar exemplos: cliente de exemplo usado numa OS, espera ou orçamento fica (vira cadastro comum); o resto sai'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_loja uuid; v_os uuid; v_espera uuid; v_orc uuid; v_solto uuid;
BEGIN
  SELECT id INTO v_loja FROM loja LIMIT 1;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, exemplo) VALUES (empresa_atual(), 'Cliente OS (exemplo)', true, true) RETURNING id INTO v_os;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, exemplo) VALUES (empresa_atual(), 'Cliente espera (exemplo)', true, true) RETURNING id INTO v_espera;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, exemplo) VALUES (empresa_atual(), 'Cliente orçamento (exemplo)', true, true) RETURNING id INTO v_orc;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente, exemplo) VALUES (empresa_atual(), 'Cliente solto (exemplo)', true, true) RETURNING id INTO v_solto;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, aparelho) VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_os, 'iPhone 11');
  INSERT INTO venda_espera (empresa_id, descricao, cliente_id, carrinho) VALUES (empresa_atual(), 'Guardado', v_espera, '{}');
  INSERT INTO orcamento_venda (empresa_id, numero, cliente_id, carrinho, resumo, total, validade, token)
  VALUES (empresa_atual(), 9056, v_orc, '{}', '{}', 0, current_date + 7, repeat('o', 40));
  PERFORM apagar_dados_exemplo();
  IF EXISTS (SELECT 1 FROM pessoa WHERE id = v_solto) THEN RAISE EXCEPTION 'cliente de exemplo sem uso devia sair'; END IF;
  IF (SELECT count(*) FROM pessoa WHERE id IN (v_os, v_espera, v_orc)) <> 3 THEN RAISE EXCEPTION 'cliente de exemplo usado pela loja não pode sair'; END IF;
  IF EXISTS (SELECT 1 FROM pessoa WHERE exemplo) THEN RAISE EXCEPTION 'o que ficou deixa de ser exemplo'; END IF;
  IF (SELECT dados ->> 'pessoas' FROM auditoria WHERE acao = 'apagar_exemplos' ORDER BY id DESC LIMIT 1) IS NULL THEN RAISE EXCEPTION 'auditoria sem a contagem de cadastros'; END IF;
END $$;
ROLLBACK;

\echo '57. apagar exemplos: peça de exemplo no orçamento de uma OS fica (vira cadastro comum); aparelho de exemplo ligado a uma OS sai e a OS perde só o vínculo'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_loja uuid; v_cli uuid; v_os uuid; v_item uuid; v_peca uuid; v_solta uuid; v_r jsonb;
BEGIN
  SELECT id INTO v_loja FROM loja LIMIT 1;
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente OS 57', true) RETURNING id INTO v_cli;
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, exemplo)
  VALUES (empresa_atual(), v_loja, 'iphone-13-128-estelar', '001000000000579', 'seminovo', 1, true) RETURNING id INTO v_item;
  INSERT INTO produto (empresa_id, nome, categoria, exemplo) VALUES (empresa_atual(), 'Tela iPhone 11 (exemplo)', 'peca', true) RETURNING id INTO v_peca;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_peca, 'entrada', 2, 18000);
  INSERT INTO produto (empresa_id, nome, categoria, exemplo) VALUES (empresa_atual(), 'Película (exemplo)', 'acessorio', true) RETURNING id INTO v_solta;
  INSERT INTO os (empresa_id, loja_id, numero, cliente_id, item_id, aparelho, imei)
  VALUES (empresa_atual(), v_loja, proximo_numero('os'), v_cli, v_item, 'iPhone 13 128 GB', '001000000000579') RETURNING id INTO v_os;
  INSERT INTO os_orcamento_item (empresa_id, os_id, tipo, produto_id, descricao, quantidade, preco_unitario)
  VALUES (empresa_atual(), v_os, 'peca', v_peca, 'Tela iPhone 11', 1, 30000);
  -- antes da 0053 isto dava erro de chave estrangeira (os_orcamento_item e os) e a loja ficava presa com os exemplos
  v_r := apagar_dados_exemplo();
  IF EXISTS (SELECT 1 FROM item_serializado WHERE id = v_item) THEN RAISE EXCEPTION 'aparelho de exemplo ligado à OS devia sair'; END IF;
  IF (SELECT item_id FROM os WHERE id = v_os) IS NOT NULL THEN RAISE EXCEPTION 'OS devia perder o vínculo com o aparelho de exemplo'; END IF;
  IF (SELECT aparelho || imei FROM os WHERE id = v_os) <> 'iPhone 13 128 GB001000000000579' THEN RAISE EXCEPTION 'OS perdeu aparelho ou IMEI escritos'; END IF;
  IF NOT EXISTS (SELECT 1 FROM produto WHERE id = v_peca AND NOT exemplo) THEN RAISE EXCEPTION 'peça no orçamento da OS devia ficar e deixar de ser exemplo'; END IF;
  IF NOT EXISTS (SELECT 1 FROM os_orcamento_item WHERE os_id = v_os AND produto_id = v_peca) THEN RAISE EXCEPTION 'orçamento da OS perdeu a peça'; END IF;
  IF (SELECT sum(quantidade) FROM produto_saldo WHERE produto_id = v_peca) <> 2 THEN RAISE EXCEPTION 'peça que ficou devia manter o estoque'; END IF;
  IF EXISTS (SELECT 1 FROM produto WHERE id = v_solta) THEN RAISE EXCEPTION 'produto de exemplo sem uso devia sair'; END IF;
  IF EXISTS (SELECT 1 FROM produto WHERE exemplo) OR EXISTS (SELECT 1 FROM item_serializado WHERE exemplo) THEN RAISE EXCEPTION 'sobrou exemplo'; END IF;
  IF (SELECT (dados ->> 'produtos_mantidos')::int FROM auditoria WHERE acao = 'apagar_exemplos' ORDER BY id DESC LIMIT 1) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'auditoria sem os produtos mantidos'; END IF;
END $$;
ROLLBACK;

\echo '58. aceite dos termos: só inclusão, só o próprio usuário da sessão, versão com data, cada empresa o seu'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE v_dono uuid; v_outro uuid; v_id uuid;
BEGIN
  SELECT id INTO v_dono FROM usuario ORDER BY criado_em LIMIT 1;
  PERFORM set_config('app.usuario_id', v_dono::text, true);
  INSERT INTO aceite_termos (empresa_id, documento, versao, origem, aceito_em, ip, navegador)
  VALUES (empresa_atual(), 'termos', '2026-12-04', 'cadastro', now() - interval '2 days', '200.1.2.3', 'Mozilla/5.0')
  RETURNING id INTO v_id;
  INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'privacidade', '2026-12-04', 'cadastro');
  IF (SELECT count(*) FROM aceite_termos WHERE usuario_id = v_dono) <> 2 THEN RAISE EXCEPTION 'aceite devia ficar com o usuário da sessão'; END IF;
  -- prova do aceite: não muda nem some
  PERFORM teste_esperar_erro(format($q$UPDATE aceite_termos SET versao = '2027-01-01' WHERE id = %L$q$, v_id), 'permission denied');
  PERFORM teste_esperar_erro(format($q$DELETE FROM aceite_termos WHERE id = %L$q$, v_id), 'permission denied');
  -- o mesmo documento e versão só uma vez por usuário
  PERFORM teste_esperar_erro($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'termos', '2026-12-04', 'acesso')$q$, 'duplicate key');
  PERFORM teste_esperar_erro($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'contrato', '2026-12-04', 'cadastro')$q$, 'check constraint');
  PERFORM teste_esperar_erro($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'termos', 'v1', 'cadastro')$q$, 'check constraint');
  PERFORM teste_esperar_erro($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'termos', '2027-01-01', 'outro')$q$, 'check constraint');
  -- aceite no futuro não existe
  PERFORM teste_esperar_erro($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem, aceito_em) VALUES (empresa_atual(), 'termos', '2027-01-01', 'acesso', now() + interval '1 day')$q$, 'check constraint');
  -- ninguém aceita por outro usuário
  PERFORM teste_esperar_erro(format($q$INSERT INTO aceite_termos (empresa_id, usuario_id, documento, versao, origem) VALUES (empresa_atual(), %L, 'termos', '2027-01-01', 'acesso')$q$, v_dono), 'permission denied');
  -- sem usuário na sessão não grava
  PERFORM set_config('app.usuario_id', '', true);
  BEGIN
    INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (empresa_atual(), 'termos', '2027-01-01', 'acesso');
    RAISE EXCEPTION 'sem usuário na sessão o aceite não devia gravar';
  EXCEPTION WHEN not_null_violation OR insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('app.usuario_id', v_dono::text, true);
  -- nem na outra empresa
  PERFORM teste_esperar_erro(format($q$INSERT INTO aceite_termos (empresa_id, documento, versao, origem) VALUES (%L, 'termos', '2027-01-01', 'acesso')$q$, current_setting('teste.emp_b', true)), 'row-level security');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM aceite_termos) THEN RAISE EXCEPTION 'aceite vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '59. liberação de loja nova: começa liberada (0063), só quem administra recusa ou aprova, a aplicação não muda a situação'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE v_n int; v_a uuid := current_setting('teste.emp_a')::uuid; v_b uuid := current_setting('teste.emp_b')::uuid;
BEGIN
  -- loja criada pelo cadastro já começa liberada (o teste de 7 dias começa aí)
  IF sessao_por_auth('auth|a') ->> 'situacao' <> 'liberada' THEN RAISE EXCEPTION 'loja nova devia começar liberada'; END IF;
  -- a aplicação muda os dados da loja, mas não a situação
  UPDATE empresa SET nome = nome;
  PERFORM teste_esperar_erro($q$UPDATE empresa SET situacao = 'liberada'$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE empresa SET situacao_em = now()$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$SELECT * FROM administrador_plataforma$q$, 'permission denied');
  PERFORM teste_esperar_erro($q$INSERT INTO administrador_plataforma (email) VALUES ('eu@exemplo.com.br')$q$, 'permission denied');
  -- ligar app.plataforma por conta própria não abre as outras empresas
  PERFORM set_config('app.plataforma', 'sim', true);
  IF (SELECT count(*) FROM empresa) <> 1 THEN RAISE EXCEPTION 'app.plataforma abriu outra empresa para a aplicação'; END IF;
  UPDATE empresa SET nome = 'Invasão' WHERE id = v_b;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'app.plataforma deixou a aplicação mudar outra empresa'; END IF;
END $$;
DO $$
DECLARE v_lista jsonb; v_a uuid := current_setting('teste.emp_a')::uuid; v_b uuid := current_setting('teste.emp_b')::uuid;
BEGIN
  PERFORM set_config('app.plataforma', '', true);
  IF (SELECT nome FROM empresa WHERE id = v_b) IS NOT NULL THEN RAISE EXCEPTION 'empresa B visível para A'; END IF;
  -- só quem administra vê e decide
  PERFORM teste_esperar_erro($q$SELECT lojas_para_liberar('vitor@exemplo.com.br')$q$, 'SEM_PERMISSAO');
  PERFORM teste_esperar_erro($q$SELECT lojas_para_liberar(NULL)$q$, 'SEM_PERMISSAO');
  PERFORM teste_esperar_erro(format($q$SELECT decidir_liberacao('vitor@exemplo.com.br', %L, 'liberada')$q$, v_a), 'SEM_PERMISSAO');
  IF eh_administrador_plataforma('vitor@exemplo.com.br') OR NOT eh_administrador_plataforma(' Plataforma@Exemplo.com.br ') THEN
    RAISE EXCEPTION 'eh_administrador_plataforma errado';
  END IF;
  v_lista := lojas_para_liberar('plataforma@exemplo.com.br');
  IF jsonb_array_length(v_lista) <> 2 THEN RAISE EXCEPTION 'lista devia ter as duas lojas novas: %', v_lista; END IF;
  IF NOT v_lista @> jsonb_build_array(jsonb_build_object('empresa_id', v_a, 'empresa', 'Mais iPhones', 'loja', 'Centro', 'dono', 'Vitor', 'email', 'vitor@exemplo.com.br', 'situacao', 'liberada')) THEN
    RAISE EXCEPTION 'lista sem os dados da loja A: %', v_lista;
  END IF;
  -- a função não deixa contexto para trás
  IF empresa_atual() IS DISTINCT FROM v_a OR coalesce(current_setting('app.plataforma', true), '') <> '' THEN
    RAISE EXCEPTION 'lojas_para_liberar mexeu no contexto de quem chamou';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT decidir_liberacao('plataforma@exemplo.com.br', %L, 'apagada')$q$, v_a), 'DECISAO_INVALIDA');
  PERFORM teste_esperar_erro($q$SELECT decidir_liberacao('plataforma@exemplo.com.br', gen_random_uuid(), 'liberada')$q$, 'LOJA_NAO_ENCONTRADA');
  -- aprovar a liberada avisa; recusar bloqueia; recusada pode voltar
  PERFORM teste_esperar_erro(format($q$SELECT decidir_liberacao('plataforma@exemplo.com.br', %L, 'liberada')$q$, v_b), 'LOJA_JA_LIBERADA');
  PERFORM decidir_liberacao('Plataforma@exemplo.com.br', v_a, 'recusada');
  IF sessao_por_auth('auth|a') ->> 'situacao' <> 'recusada' THEN RAISE EXCEPTION 'loja A devia estar recusada'; END IF;
  IF sessao_por_auth('auth|b') ->> 'situacao' <> 'liberada' THEN RAISE EXCEPTION 'loja B devia continuar liberada'; END IF;
  -- a empresa A é a do contexto: dá para ver quem recusou e quando
  IF (SELECT situacao_por FROM empresa WHERE id = v_a) <> 'plataforma@exemplo.com.br' OR (SELECT situacao_em FROM empresa WHERE id = v_a) IS NULL THEN
    RAISE EXCEPTION 'recusa sem quem e quando';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT decidir_liberacao('plataforma@exemplo.com.br', %L, 'recusada')$q$, v_a), 'LOJA_JA_RECUSADA');
  -- a recusada continua na lista (nova ou não)
  v_lista := lojas_para_liberar('plataforma@exemplo.com.br');
  IF NOT v_lista @> jsonb_build_array(jsonb_build_object('empresa_id', v_a, 'situacao', 'recusada')) THEN RAISE EXCEPTION 'lista sem a recusada: %', v_lista; END IF;
  PERFORM decidir_liberacao('plataforma@exemplo.com.br', v_a, 'liberada');
  IF sessao_por_auth('auth|a') ->> 'situacao' <> 'liberada' THEN RAISE EXCEPTION 'recusada aprovada depois devia voltar a liberada'; END IF;
END $$;
ROLLBACK;

\echo '60. estornar baixa: só pela função, com motivo, volta em revisão; baixa do sistema e IMEI já em estoque recusados; histórico e auditoria só crescem'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_dono uuid := (SELECT id FROM usuario ORDER BY criado_em LIMIT 1);
  v_a uuid; v_b uuid; v_c uuid;
BEGIN
  PERFORM set_config('app.usuario_id', v_dono::text, true);
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, preco)
  VALUES (empresa_atual(), v_loja, 'iphone-15-128-preto', '359000000000017', 'seminovo', 150000, 260000) RETURNING id INTO v_a;
  UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Perda: caiu na bancada' WHERE id = v_a;
  -- a aplicação não tira da baixa sozinha, nem para em revisão
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'em_revisao' WHERE id = %L$q$, v_a), 'ESTORNO_PELA_FICHA');
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'disponivel' WHERE id = %L$q$, v_a), 'TRANSICAO_INVALIDA');
  -- nem marcando a variável por conta própria (fora da função o usuário corrente é o da conexão)
  PERFORM set_config('gestorcell.estornando_baixa', 'on', true);
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'em_revisao' WHERE id = %L$q$, v_a), 'ESTORNO_PELA_FICHA');
  PERFORM set_config('gestorcell.estornando_baixa', '', true);
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, '   ')$q$, v_a), 'MOTIVO_OBRIGATORIO');
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'x')$q$, gen_random_uuid()), 'APARELHO_NAO_ENCONTRADO');
  PERFORM estornar_baixa(v_a, '  Achado   no balcão ');
  IF (SELECT status || '|' || coalesce(motivo_baixa, '-') || '|' || preco FROM item_serializado WHERE id = v_a) <> 'em_revisao|-|260000' THEN
    RAISE EXCEPTION 'estorno devia voltar em revisão, sem motivo de baixa e com o preço';
  END IF;
  IF (SELECT string_agg(coalesce(de_status, '-') || '>' || para_status || ':' || coalesce(motivo, '-') || ':' || (usuario_id = v_dono), ',' ORDER BY id)
        FROM movimento_estoque WHERE item_id = v_a)
     <> '->disponivel:-:true,disponivel>baixado:Perda: caiu na bancada:true,baixado>em_revisao:Achado no balcão:true' THEN
    RAISE EXCEPTION 'histórico do estorno incorreto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE entidade = 'aparelho' AND entidade_id = v_a::text AND acao = 'estornar_baixa'
                 AND dados ->> 'motivo' = 'Achado no balcão' AND dados ->> 'motivo_baixa' = 'Perda: caiu na bancada' AND usuario_id = v_dono) THEN
    RAISE EXCEPTION 'estorno fora da auditoria';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'de novo')$q$, v_a), 'APARELHO_NAO_BAIXADO');
  -- a marca não fica ligada depois da função: baixar de novo e tirar direto continua recusado
  UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Uso interno' WHERE id = v_a;
  PERFORM teste_esperar_erro(format($q$UPDATE item_serializado SET status = 'em_revisao' WHERE id = %L$q$, v_a), 'ESTORNO_PELA_FICHA');
  -- baixa feita pelo sistema (troca devolvida ao cliente, compra desfeita) não se estorna
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo)
  VALUES (empresa_atual(), v_loja, 'iphone-15-128-preto', '359000000000025', 'usado', 90000) RETURNING id INTO v_b;
  UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Devolvido ao cliente: cancelamento da venda #7' WHERE id = v_b;
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'engano')$q$, v_b), 'BAIXA_DO_SISTEMA');
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo)
  VALUES (empresa_atual(), v_loja, 'iphone-15-128-preto', '359000000000033', 'usado', 90000) RETURNING id INTO v_c;
  UPDATE item_serializado SET status = 'baixado', motivo_baixa = 'Compra desfeita: valor errado' WHERE id = v_c;
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'engano')$q$, v_c), 'BAIXA_DO_SISTEMA');
  -- o mesmo IMEI já voltou ao estoque em outro registro (troca): recusa com mensagem clara
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, status)
  VALUES (empresa_atual(), v_loja, 'iphone-15-128-preto', '359000000000017', 'seminovo', 140000, 'em_revisao');
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'engano')$q$, v_a), 'IMEI_EM_ESTOQUE');
  IF (SELECT status FROM item_serializado WHERE id = v_a) <> 'baixado' THEN RAISE EXCEPTION 'estorno recusado mudou o aparelho'; END IF;
  -- histórico só cresce
  PERFORM teste_esperar_erro(format($q$DELETE FROM movimento_estoque WHERE item_id = %L$q$, v_a), 'permission denied');
  PERFORM teste_esperar_erro(format($q$UPDATE movimento_estoque SET motivo = 'x' WHERE item_id = %L$q$, v_a), 'permission denied');
  PERFORM set_config('teste.item_estorno', v_a::text, true);
END $$;
-- outra empresa não estorna o aparelho desta
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  PERFORM teste_esperar_erro(format($q$SELECT estornar_baixa(%L, 'engano')$q$, current_setting('teste.item_estorno')), 'APARELHO_NAO_ENCONTRADO');

END $$;
ROLLBACK;

\echo '61. venda guardada sem internet: a mesma chave não grava duas vezes, até 3 dias, só inclusão, usuário da sessão, cada empresa o seu'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_dono uuid := (SELECT id FROM usuario ORDER BY criado_em LIMIT 1);
  v_cx uuid; v_item uuid; v_r jsonb; v_venda uuid; v_chave uuid := gen_random_uuid();
BEGIN
  PERFORM set_config('app.usuario_id', v_dono::text, true);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  INSERT INTO caixa_movimento (empresa_id, caixa_id, tipo, forma, valor) VALUES (empresa_atual(), v_cx, 'abertura', 'dinheiro', 10000);
  INSERT INTO item_serializado (empresa_id, loja_id, modelo_id, imei1, condicao, custo, preco)
  VALUES (empresa_atual(), v_loja, 'iphone-15-128-preto', '359000000000025', 'seminovo', 150000, 260000) RETURNING id INTO v_item;
  v_r := registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 260000, 'desconto', 0, 'total', 260000,
    'itens', jsonb_build_array(jsonb_build_object('item_id', v_item, 'quantidade', 1, 'preco_unitario', 260000, 'desconto', 0, 'total', 260000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'dinheiro', 'valor', 260000))));
  v_venda := (v_r ->> 'venda_id')::uuid;
  INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), v_chave, v_venda, now() - interval '2 hours');
  IF (SELECT usuario_id FROM venda_envio WHERE chave = v_chave) <> v_dono THEN RAISE EXCEPTION 'venda guardada devia ficar com o usuário da sessão'; END IF;
  -- a mesma chave não grava duas vezes, nem a mesma venda com outra chave
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), %L, %L, now())$q$, v_chave, v_venda), 'duplicate key');
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), gen_random_uuid(), %L, now())$q$, v_venda), 'duplicate key');
  -- só inclusão
  PERFORM teste_esperar_erro(format($q$UPDATE venda_envio SET vendida_em = now() WHERE chave = %L$q$, v_chave), 'permission denied');
  PERFORM teste_esperar_erro(format($q$DELETE FROM venda_envio WHERE chave = %L$q$, v_chave), 'permission denied');
  -- venda que não existe não entra
  PERFORM teste_esperar_erro($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), gen_random_uuid(), gen_random_uuid(), now())$q$, 'foreign key');
END $$;
-- prazo e relógio (a venda acima serve de alvo: a recusa vem antes da chave única)
DO $$
DECLARE v_venda uuid := (SELECT venda_id FROM venda_envio LIMIT 1); v_dono uuid := (SELECT id FROM usuario ORDER BY criado_em LIMIT 1);
BEGIN
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), gen_random_uuid(), %L, now() - interval '3 days 1 minute')$q$, v_venda), 'check constraint');
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (empresa_atual(), gen_random_uuid(), %L, now() + interval '6 minutes')$q$, v_venda), 'check constraint');
  -- ninguém envia em nome de outro usuário
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, usuario_id, vendida_em) VALUES (empresa_atual(), gen_random_uuid(), %L, %L, now())$q$, v_venda, v_dono), 'permission denied');
  -- nem na outra empresa
  PERFORM teste_esperar_erro(format($q$INSERT INTO venda_envio (empresa_id, chave, venda_id, vendida_em) VALUES (%L, gen_random_uuid(), %L, now())$q$, current_setting('teste.emp_b', true), v_venda), 'row-level security');
END $$;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM venda_envio) THEN RAISE EXCEPTION 'venda guardada vazou para outra empresa'; END IF;
END $$;
ROLLBACK;

\echo '65. fornecedores: aparelhos e contas no mesmo cadastro; toda pessoa tem pelo menos um papel'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO pessoa (empresa_id, nome, eh_fornecedor_conta) VALUES (empresa_atual(), 'Companhia de energia', true) RETURNING id INTO v_id;
  IF (SELECT eh_fornecedor OR eh_cliente OR NOT fornecedor_ativo OR NOT fornecedor_conta_ativo FROM pessoa WHERE id = v_id) THEN
    RAISE EXCEPTION 'fornecedor de contas não entra nas outras listas, e nasce ativo';
  END IF;
  UPDATE pessoa SET eh_fornecedor = true, fornecedor_conta_ativo = false WHERE id = v_id;
  PERFORM teste_esperar_erro(format($q$UPDATE pessoa SET eh_fornecedor = false, eh_fornecedor_conta = false WHERE id = %L$q$, v_id), 'check constraint');
  PERFORM teste_esperar_erro($q$INSERT INTO pessoa (empresa_id, nome) VALUES (empresa_atual(), 'Ninguém')$q$, 'check constraint');
END $$;
ROLLBACK;

\echo '66. editar conta: só o que a origem deixa, valor acima do já pago, próximas em aberto, auditoria; cancela importada'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_g uuid := gen_random_uuid();
  v_cli uuid;
  v_1 uuid;
  v_2 uuid;
  v_3 uuid;
  v_l uuid;
BEGIN
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, grupo_id, parcela, parcelas)
  VALUES (empresa_atual(), 'pagar', 'Aluguel (1/3)', 100000, DATE '2027-01-31', 'manual', v_g, 1, 3) RETURNING id INTO v_1;
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, grupo_id, parcela, parcelas)
  VALUES (empresa_atual(), 'pagar', 'Aluguel (2/3)', 100000, DATE '2027-02-28', 'manual', v_g, 2, 3) RETURNING id INTO v_2;
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, grupo_id, parcela, parcelas)
  VALUES (empresa_atual(), 'pagar', 'Aluguel (3/3)', 100000, DATE '2027-03-31', 'manual', v_g, 3, 3) RETURNING id INTO v_3;

  -- com baixa parcial: o valor novo precisa passar do que já foi pago
  PERFORM baixar_lancamento(v_1, 40000, v_hoje, null);
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor": 40000}')$q$, v_1), 'VALOR_MENOR_QUE_PAGO');
  IF editar_lancamento(v_1, '{"valor": 50000}') <> 1 THEN RAISE EXCEPTION 'devia mudar uma'; END IF;

  -- esta e as próximas em aberto; a que teve baixa fica
  PERFORM baixar_lancamento(v_3, 100, v_hoje, null);
  IF editar_lancamento(v_1, '{"descricao": "Aluguel da loja", "vencimento": "2027-01-31"}', true) <> 2 THEN
    RAISE EXCEPTION 'próximas: devia mudar a primeira e a segunda';
  END IF;
  IF (SELECT descricao FROM lancamento WHERE id = v_2) <> 'Aluguel da loja (2/3)'
     OR (SELECT vencimento FROM lancamento WHERE id = v_2) <> DATE '2027-02-28'
     OR (SELECT descricao FROM lancamento WHERE id = v_3) <> 'Aluguel (3/3)' THEN
    RAISE EXCEPTION 'próximas erradas';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE acao = 'editar' AND entidade_id = v_1::text
                    AND dados -> 'antes' ->> 'valor' = '100000' AND dados -> 'depois' ->> 'valor' = '50000') THEN
    RAISE EXCEPTION 'auditoria sem o antes e o depois';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor_pago": 0}')$q$, v_2), 'LANCAMENTO_CAMPO_TRAVADO');

  -- paga: valor e vencimento ficam
  PERFORM baixar_lancamento(v_2, 100000, v_hoje, null);
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor": 1}')$q$, v_2), 'LANCAMENTO_CAMPO_TRAVADO');
  PERFORM editar_lancamento(v_2, '{"categoria": "Aluguel"}');

  -- gerada por entrada: só vencimento, categoria e observação; não cancela
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem)
  VALUES (empresa_atual(), 'pagar', 'Entrada', 9000, v_hoje, 'entrada') RETURNING id INTO v_l;
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor": 1}')$q$, v_l), 'LANCAMENTO_CAMPO_TRAVADO');
  PERFORM editar_lancamento(v_l, '{"vencimento": "2027-05-10", "observacao": "Prorrogada"}');
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"observacao": "x"}', true)$q$, v_l), 'LANCAMENTO_SEM_PROXIMAS');
  PERFORM teste_esperar_erro(format($q$SELECT cancelar_lancamento(%L)$q$, v_l), 'LANCAMENTO_AUTOMATICO');

  -- crediário importado errado: corrige e cancela
  INSERT INTO pessoa (empresa_id, nome, eh_cliente) VALUES (empresa_atual(), 'Cliente importado', true) RETURNING id INTO v_cli;
  INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario, parcela, parcelas)
  VALUES (empresa_atual(), 'receber', 'Crediário', v_cli, 5000, v_hoje, 'migracao', true, 1, 2) RETURNING id INTO v_l;
  PERFORM editar_lancamento(v_l, '{"valor": 6000, "descricao": "Crediário antigo"}');
  IF (SELECT descricao FROM lancamento WHERE id = v_l) <> 'Crediário antigo' THEN RAISE EXCEPTION 'importada não ganha sufixo'; END IF;
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"pessoa_id": null}')$q$, v_l), 'LANCAMENTO_SEM_CLIENTE');
  PERFORM cancelar_lancamento(v_l);
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor": 1}')$q$, v_l), 'LANCAMENTO_CANCELADO');

  -- parcela de crediário de uma venda não se edita aqui
  INSERT INTO lancamento (empresa_id, tipo, descricao, pessoa_id, valor, vencimento, origem, crediario)
  VALUES (empresa_atual(), 'receber', 'Venda · Crediário 1/1', v_cli, 5000, v_hoje, 'venda', true) RETURNING id INTO v_l;
  PERFORM teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"vencimento": "2027-01-01"}')$q$, v_l), 'LANCAMENTO_AUTOMATICO');
END $$;
-- a conta de uma loja não é achada pela outra
INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem)
VALUES (empresa_atual(), 'pagar', 'Só da loja A', 100, current_date, 'manual') RETURNING id AS conta_a \gset
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
SELECT teste_esperar_erro(format($q$SELECT editar_lancamento(%L, '{"valor": 1}')$q$, :'conta_a'), 'LANCAMENTO_NAO_ENCONTRADO');
ROLLBACK;

\echo '67. ajustar saldo da conta: entrada ou saída com motivo, extrato e auditoria; só conta ativa da própria loja'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_conta uuid := (SELECT conta_dinheiro_id FROM empresa);
  v_antes bigint := (SELECT coalesce(sum(valor), 0) FROM conta_movimento WHERE conta_id = (SELECT conta_dinheiro_id FROM empresa));
BEGIN
  PERFORM ajustar_saldo_conta(v_conta, 626413, v_hoje, '  Dinheiro que a loja já tinha  antes do sistema ');
  PERFORM ajustar_saldo_conta(v_conta, -1000, v_hoje, 'Troco perdido');
  IF (SELECT sum(valor) FROM conta_movimento WHERE conta_id = v_conta) <> v_antes + 625413 THEN RAISE EXCEPTION 'saldo errado depois dos ajustes'; END IF;
  IF NOT EXISTS (SELECT 1 FROM conta_movimento WHERE conta_id = v_conta AND origem = 'ajuste' AND descricao = 'Ajuste: Dinheiro que a loja já tinha antes do sistema') THEN
    RAISE EXCEPTION 'extrato sem o ajuste';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE acao = 'ajustar_saldo' AND entidade_id = v_conta::text AND (dados ->> 'valor')::bigint = 626413) THEN
    RAISE EXCEPTION 'auditoria sem o ajuste';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT ajustar_saldo_conta(%L, 0, %L, 'Motivo')$q$, v_conta, v_hoje), 'AJUSTE_VALOR');
  PERFORM teste_esperar_erro(format($q$SELECT ajustar_saldo_conta(%L, 100, %L, '  ')$q$, v_conta, v_hoje), 'AJUSTE_MOTIVO');
  PERFORM teste_esperar_erro(format($q$SELECT ajustar_saldo_conta(%L, 100, %L, 'Motivo')$q$, v_conta, v_hoje + 1), 'AJUSTE_DATA');
  PERFORM teste_esperar_erro(format($q$SELECT ajustar_saldo_conta(%L, 100, %L, 'Motivo')$q$, gen_random_uuid(), v_hoje), 'CONTA_NAO_ENCONTRADA');
  PERFORM teste_esperar_erro($q$UPDATE conta_movimento SET valor = 1 WHERE origem = 'ajuste'$q$, 'permission denied');
END $$;
SELECT id AS conta_a FROM conta_financeira WHERE empresa_id = :'emp_a' LIMIT 1 \gset
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
SELECT teste_esperar_erro(format($q$SELECT ajustar_saldo_conta(%L, 100, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'Invasão')$q$, :'conta_a'), 'CONTA_NAO_ENCONTRADA');
ROLLBACK;

\echo '68. assinatura: loja nova em teste sem cartão; a aplicação só lê; liga o cliente da Stripe pela função; avisos aplicados uma vez, na ordem, cada loja a sua'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
DO $$
DECLARE v_a uuid := current_setting('teste.emp_a')::uuid;
BEGIN
  -- loja criada depois da migração começa os 7 dias de teste, sem cartão
  IF (SELECT situacao || '/' || (teste_ate - (now() AT TIME ZONE 'America/Sao_Paulo')::date) FROM assinatura) IS DISTINCT FROM 'em_teste/6' THEN
    RAISE EXCEPTION 'loja nova devia começar em teste até o 7º dia: %', (SELECT row_to_json(a) FROM assinatura a);
  END IF;
  IF (SELECT stripe_cliente FROM assinatura) IS NOT NULL THEN RAISE EXCEPTION 'loja nova não tem cliente na Stripe'; END IF;
  -- a aplicação não grava direto
  PERFORM teste_esperar_erro(format($q$INSERT INTO assinatura (empresa_id, situacao) VALUES (%L, 'ativa')$q$, v_a), 'permission denied');
  PERFORM teste_esperar_erro($q$UPDATE assinatura SET situacao = 'ativa'$q$, 'permission denied');
  PERFORM teste_esperar_erro(format($q$INSERT INTO evento_cobranca (empresa_id, evento_id, tipo, evento_em, aplicado) VALUES (%L, 'evt_x', 'x', now(), true)$q$, v_a), 'permission denied');
  -- ligar app.stripe por conta própria não abre nada
  PERFORM set_config('app.stripe', 'sim', true);
  PERFORM teste_esperar_erro($q$UPDATE assinatura SET situacao = 'ativa'$q$, 'permission denied');
  PERFORM set_config('app.stripe', '', true);

  PERFORM teste_esperar_erro($q$SELECT ligar_cliente_stripe('qualquer')$q$, 'CLIENTE_STRIPE_INVALIDO');
  PERFORM ligar_cliente_stripe('cus_LojaA1');
  PERFORM ligar_cliente_stripe('cus_LojaA1');  -- de novo, o mesmo: nada muda
  IF (SELECT situacao || '/' || stripe_cliente FROM assinatura) <> 'em_teste/cus_LojaA1' THEN RAISE EXCEPTION 'cliente não ficou ligado'; END IF;
  PERFORM teste_esperar_erro($q$SELECT ligar_cliente_stripe('cus_Outro')$q$, 'CLIENTE_STRIPE_JA_LIGADO');
  IF NOT EXISTS (SELECT 1 FROM auditoria WHERE acao = 'ligar_cliente_stripe' AND dados ->> 'cliente' = 'cus_LojaA1') THEN RAISE EXCEPTION 'auditoria sem a ligação'; END IF;
END $$;
-- a loja B não usa o cliente da A
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
SELECT teste_esperar_erro($q$SELECT ligar_cliente_stripe('cus_LojaA1')$q$, 'CLIENTE_STRIPE_JA_LIGADO');
SELECT ligar_cliente_stripe('cus_LojaB1');
-- avisos chegam sem loja na sessão (a rota da Stripe não tem login)
SELECT set_config('app.empresa_id', '', true) \gset
DO $$
DECLARE
  v_a uuid := current_setting('teste.emp_a')::uuid;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  t timestamptz := now() - interval '1 hour';
BEGIN
  IF registrar_evento_stripe('evt_1', 'checkout.session.completed', t, 'cus_Ninguem', 'sub_1', 'em_teste', v_hoje + 7, 5900) <> 'desconhecido' THEN
    RAISE EXCEPTION 'cliente de nenhuma loja devia ser ignorado';
  END IF;
  IF registrar_evento_stripe('evt_1', 'customer.subscription.created', t, 'cus_LojaA1', 'sub_A', 'em_teste', v_hoje + 7, 5900) <> 'aplicado' THEN
    RAISE EXCEPTION 'primeiro aviso devia ser aplicado';
  END IF;
  IF registrar_evento_stripe('evt_1', 'customer.subscription.created', t, 'cus_LojaA1', 'sub_A', 'em_teste', v_hoje + 7, 5900) <> 'repetido' THEN
    RAISE EXCEPTION 'aviso repetido devia ser ignorado';
  END IF;
  -- pagamento falha: marca o dia; outra falha não muda o dia
  PERFORM registrar_evento_stripe('evt_2', 'customer.subscription.updated', t + interval '1 minute', 'cus_LojaA1', 'sub_A', 'atrasada', NULL, NULL);
  PERFORM registrar_evento_stripe('evt_3', 'invoice.payment_failed', t + interval '2 minutes', 'cus_LojaA1', NULL, NULL, NULL, NULL);
  -- aviso velho chegando atrasado fica registrado, mas não volta a situação
  IF registrar_evento_stripe('evt_0', 'customer.subscription.created', t - interval '1 day', 'cus_LojaA1', 'sub_A', 'ativa', NULL, NULL) <> 'antigo' THEN
    RAISE EXCEPTION 'aviso mais velho devia ser só registrado';
  END IF;
  -- sem loja na sessão, a aplicação não lê nada
  IF EXISTS (SELECT 1 FROM assinatura) OR EXISTS (SELECT 1 FROM evento_cobranca) THEN RAISE EXCEPTION 'assinatura visível sem loja na sessão'; END IF;
  IF coalesce(current_setting('app.stripe', true), '') <> '' THEN RAISE EXCEPTION 'registrar_evento_stripe deixou app.stripe ligado'; END IF;
  PERFORM teste_esperar_erro($q$SELECT registrar_evento_stripe('evt_9', 'x', now(), 'cus_LojaA1', NULL, 'cortesia', NULL, NULL)$q$, 'EVENTO_STRIPE_INVALIDO');
  PERFORM teste_esperar_erro($q$SELECT registrar_evento_stripe('qualquer', 'x', now(), 'cus_LojaA1', NULL, NULL, NULL, NULL)$q$, 'EVENTO_STRIPE_INVALIDO');
END $$;
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_a assinatura%ROWTYPE;
BEGIN
  SELECT * INTO v_a FROM assinatura;
  IF v_a.situacao <> 'atrasada' OR v_a.atrasada_desde <> v_hoje OR v_a.teste_ate <> v_hoje + 7 OR v_a.preco <> 5900 OR v_a.stripe_assinatura <> 'sub_A' THEN
    RAISE EXCEPTION 'assinatura da loja A errada: %', row_to_json(v_a);
  END IF;
  IF (SELECT count(*) FROM evento_cobranca) <> 4 OR (SELECT count(*) FROM evento_cobranca WHERE NOT aplicado) <> 1 THEN RAISE EXCEPTION 'registro dos avisos errado'; END IF;
  PERFORM teste_esperar_erro($q$UPDATE evento_cobranca SET tipo = 'x'$q$, 'permission denied');
END $$;
-- pagou: volta a ativa e limpa o atraso
SELECT set_config('app.empresa_id', '', true) \gset
SELECT registrar_evento_stripe('evt_4', 'customer.subscription.updated', now(), 'cus_LojaA1', 'sub_A', 'ativa', NULL, NULL);
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
BEGIN
  IF (SELECT situacao FROM assinatura) <> 'ativa' OR (SELECT atrasada_desde FROM assinatura) IS NOT NULL THEN RAISE EXCEPTION 'pagamento devia limpar o atraso'; END IF;
END $$;
-- a loja B continua sem assinatura e não vê os avisos da A
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF (SELECT situacao FROM assinatura) <> 'em_teste' OR EXISTS (SELECT 1 FROM evento_cobranca) THEN RAISE EXCEPTION 'aviso da loja A vazou para a B'; END IF;
END $$;
ROLLBACK;


\echo '69. logo pelo link do cliente: só a logo da empresa do token, sem empresa ligada depois'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
INSERT INTO orcamento_venda (empresa_id, numero, carrinho, resumo, total, validade, token)
VALUES (empresa_atual(), proximo_numero('orcamento'), '{}', '{"total":100}', 100, current_date + 7, 'logoTokenDaLojaB0123456789abcdefXYZ');
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_caminho text;
BEGIN
  UPDATE empresa SET logo_caminho = id::text || '/logo/0b7f5c1e-9a1d-4c2b-8f3e-1a2b3c4d5e6f.png' WHERE id = empresa_atual() RETURNING logo_caminho INTO v_caminho;
  INSERT INTO orcamento_venda (empresa_id, numero, carrinho, resumo, total, validade, token)
  VALUES (empresa_atual(), proximo_numero('orcamento'), '{}', '{"total":100}', 100, current_date + 7, 'logoTokenDaLojaA0123456789abcdefXYZ');
  PERFORM set_config('app.empresa_id', '', true);
  IF logo_do_link('orcamento', 'logoTokenDaLojaA0123456789abcdefXYZ') IS DISTINCT FROM v_caminho THEN RAISE EXCEPTION 'link da loja A devia trazer a logo dela'; END IF;
  -- a loja B não tem logo: a da loja A não vaza para o link da B
  IF logo_do_link('orcamento', 'logoTokenDaLojaB0123456789abcdefXYZ') IS NOT NULL THEN RAISE EXCEPTION 'logo vazou para o link de outra loja'; END IF;
  IF logo_do_link('recibo', 'logoTokenDaLojaA0123456789abcdefXYZ') IS NOT NULL OR logo_do_link('os', 'logoTokenDaLojaA0123456789abcdefXYZ') IS NOT NULL
     OR logo_do_link('outro', 'logoTokenDaLojaA0123456789abcdefXYZ') IS NOT NULL OR logo_do_link('orcamento', 'x') IS NOT NULL THEN
    RAISE EXCEPTION 'token de outro tipo ou inválido não pode trazer logo';
  END IF;
  IF coalesce(current_setting('app.empresa_id', true), '') <> '' OR coalesce(current_setting('app.orcamento_token', true), '') <> '' THEN
    RAISE EXCEPTION 'empresa ou token ficou ligado depois da função';
  END IF;
END $$;
ROLLBACK;

\echo '70. cortesia: só quem administra dá ou tira; tirar dá 7 dias de teste; quem paga pela Stripe não ganha; contexto e auditoria'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_b', true), set_config('teste.emp_a', :'emp_a', true), set_config('teste.emp_b', :'emp_b', true) \gset
SELECT ligar_cliente_stripe('cus_CortesiaB70');
SELECT set_config('app.empresa_id', '', true);
SELECT registrar_evento_stripe('evt_CortesiaB70', 'customer.subscription.created', now(), 'cus_CortesiaB70', 'sub_CortesiaB70', 'ativa', NULL, 5990);
SELECT set_config('app.empresa_id', :'emp_a', true) \gset
DO $$
DECLARE v_lista jsonb; v_a uuid := current_setting('teste.emp_a')::uuid; v_b uuid := current_setting('teste.emp_b')::uuid;
BEGIN
  -- só quem administra
  PERFORM teste_esperar_erro($q$SELECT lojas_da_plataforma('vitor@exemplo.com.br')$q$, 'SEM_PERMISSAO');
  PERFORM teste_esperar_erro(format($q$SELECT definir_cortesia('vitor@exemplo.com.br', %L, true)$q$, v_a), 'SEM_PERMISSAO');
  PERFORM teste_esperar_erro($q$SELECT definir_cortesia('plataforma@exemplo.com.br', gen_random_uuid(), true)$q$, 'LOJA_NAO_ENCONTRADA');
  -- ligar app.plataforma por conta própria não abre a assinatura das outras
  PERFORM set_config('app.plataforma', 'sim', true);
  IF (SELECT count(*) FROM assinatura) <> 1 THEN RAISE EXCEPTION 'app.plataforma abriu a assinatura de outra loja'; END IF;
  PERFORM set_config('app.plataforma', '', true);
  -- a lista traz todas as lojas, com a assinatura
  v_lista := lojas_da_plataforma('plataforma@exemplo.com.br');
  IF jsonb_array_length(v_lista) <> 2
     OR NOT v_lista @> jsonb_build_array(jsonb_build_object('empresa_id', v_a, 'assinatura', 'em_teste', 'paga_stripe', false))
     OR NOT v_lista @> jsonb_build_array(jsonb_build_object('empresa_id', v_b, 'assinatura', 'ativa', 'paga_stripe', true)) THEN
    RAISE EXCEPTION 'lista de lojas errada: %', v_lista;
  END IF;
  -- quem paga pela Stripe não ganha cortesia (a Stripe continuaria cobrando)
  PERFORM teste_esperar_erro(format($q$SELECT definir_cortesia('plataforma@exemplo.com.br', %L, true)$q$, v_b), 'PAGA_PELA_STRIPE');
  PERFORM teste_esperar_erro(format($q$SELECT definir_cortesia('plataforma@exemplo.com.br', %L, false)$q$, v_a), 'SEM_CORTESIA');
  -- dar a cortesia à loja A (a do contexto); a função devolve o contexto como estava
  PERFORM definir_cortesia(' Plataforma@exemplo.com.br ', v_a, true);
  IF (SELECT situacao FROM assinatura) <> 'cortesia' OR (SELECT teste_ate FROM assinatura) IS NOT NULL THEN RAISE EXCEPTION 'loja A devia estar em cortesia'; END IF;
  IF empresa_atual() IS DISTINCT FROM v_a OR coalesce(current_setting('app.plataforma', true), '') <> '' THEN
    RAISE EXCEPTION 'definir_cortesia mexeu no contexto de quem chamou';
  END IF;
  PERFORM teste_esperar_erro(format($q$SELECT definir_cortesia('plataforma@exemplo.com.br', %L, true)$q$, v_a), 'JA_EM_CORTESIA');
  -- tirar a cortesia dá 7 dias de teste contando hoje
  PERFORM definir_cortesia('plataforma@exemplo.com.br', v_a, false);
  IF (SELECT situacao || '/' || (teste_ate - (now() AT TIME ZONE 'America/Sao_Paulo')::date) FROM assinatura) IS DISTINCT FROM 'em_teste/6' THEN
    RAISE EXCEPTION 'tirar a cortesia devia dar 7 dias de teste: %', (SELECT row_to_json(a) FROM assinatura a);
  END IF;
  IF (SELECT count(*) FROM auditoria WHERE acao IN ('dar_cortesia', 'tirar_cortesia') AND dados ->> 'por' = 'plataforma@exemplo.com.br') <> 2 THEN
    RAISE EXCEPTION 'auditoria sem quem deu e tirou a cortesia';
  END IF;
END $$;
-- a loja B continua paga, sem cortesia
SELECT set_config('app.empresa_id', :'emp_b', true) \gset
DO $$
BEGIN
  IF (SELECT situacao FROM assinatura) <> 'ativa' THEN RAISE EXCEPTION 'loja B não devia mudar'; END IF;
  IF EXISTS (SELECT 1 FROM auditoria WHERE acao IN ('dar_cortesia', 'tirar_cortesia')) THEN RAISE EXCEPTION 'auditoria da A vazou para a B'; END IF;
END $$;
ROLLBACK;

\echo '71. prazo dos links do cliente: data do link pelo banco, prazo nas regras e link novo fecha o anterior'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a_71', :'emp_a', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid;
  v_prod uuid;
  v_v uuid;
  v_em timestamptz;
BEGIN
  -- regras do prazo: recibo 1 ano; OS aberta sempre, encerrada 90 dias; orçamento 90 dias depois de vencer
  IF NOT link_recibo_aberto(now() - interval '364 days') OR link_recibo_aberto(now() - interval '366 days') THEN RAISE EXCEPTION 'prazo do recibo errado'; END IF;
  IF NOT link_os_aberto('em_reparo', now() - interval '400 days', now() - interval '400 days') THEN RAISE EXCEPTION 'OS aberta devia abrir'; END IF;
  IF NOT link_os_aberto('entregue', now() - interval '89 days', now() - interval '400 days')
     OR link_os_aberto('entregue', now() - interval '91 days', now() - interval '400 days')
     OR link_os_aberto('cancelada', now() - interval '91 days', now() - interval '91 days')
     OR link_os_aberto('sem_conserto', now() - interval '91 days', now() - interval '92 days') THEN
    RAISE EXCEPTION 'prazo da OS encerrada errado';
  END IF;
  -- link gerado de novo depois de encerrar: conta de quando foi gerado
  IF NOT link_os_aberto('entregue', now() - interval '200 days', now() - interval '1 day') THEN RAISE EXCEPTION 'link novo da OS devia abrir'; END IF;
  IF NOT link_orcamento_aberto(current_date - 89, now() - interval '400 days')
     OR link_orcamento_aberto(current_date - 92, now() - interval '400 days')
     OR NOT link_orcamento_aberto(current_date - 200, now() - interval '2 days') THEN
    RAISE EXCEPTION 'prazo do orçamento errado';
  END IF;

  -- a data do link é do banco, na hora em que o token muda; a aplicação não grava a data
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capinha link', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 1, 100);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_v := (registrar_venda(jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000)))) ->> 'venda_id')::uuid;
  IF (SELECT recibo_token_em FROM venda WHERE id = v_v) IS NOT NULL THEN RAISE EXCEPTION 'venda sem link não tem data do link'; END IF;
  PERFORM teste_esperar_erro(format($q$UPDATE venda SET recibo_token_em = now() WHERE id = %L$q$, v_v), 'permission denied');
  UPDATE venda SET recibo_token = repeat('k', 40) WHERE id = v_v;
  v_em := (SELECT recibo_token_em FROM venda WHERE id = v_v);
  IF v_em IS NULL THEN RAISE EXCEPTION 'link sem data'; END IF;
  -- mudar outra coisa da venda não muda a data do link
  UPDATE venda SET recibo_token = recibo_token WHERE id = v_v;
  IF (SELECT recibo_token_em FROM venda WHERE id = v_v) IS DISTINCT FROM v_em THEN RAISE EXCEPTION 'data do link mudou sem trocar o link'; END IF;

  -- link novo: o anterior para de abrir, o novo abre (recibo e logo)
  PERFORM set_config('app.empresa_id', '', true);
  IF recibo_publico(repeat('k', 40)) IS NULL THEN RAISE EXCEPTION 'link do recibo devia abrir'; END IF;
  PERFORM set_config('app.empresa_id', current_setting('teste.emp_a_71'), true);
  UPDATE venda SET recibo_token = repeat('m', 40) WHERE id = v_v;
  PERFORM set_config('app.empresa_id', '', true);
  IF recibo_publico(repeat('k', 40)) IS NOT NULL THEN RAISE EXCEPTION 'link antigo do recibo continuou abrindo'; END IF;
  IF recibo_publico(repeat('m', 40)) IS NULL THEN RAISE EXCEPTION 'link novo do recibo não abriu'; END IF;
  IF coalesce(current_setting('app.empresa_id', true), '') <> '' OR coalesce(current_setting('app.recibo_token', true), '') <> '' THEN
    RAISE EXCEPTION 'empresa ou token ficou ligado depois da função';
  END IF;
END $$;
ROLLBACK;

\echo '73. custos da venda: soma no custo, conta ligada uma vez só, remover, cancelar e isolamento'
BEGIN;
SELECT set_config('app.empresa_id', :'emp_a', true), set_config('teste.emp_a_73', :'emp_a', true), set_config('teste.emp_b_73', :'emp_b', true) \gset
DO $$
DECLARE
  v_loja uuid := (SELECT id FROM loja LIMIT 1);
  v_cx uuid; v_prod uuid; v_v uuid; v_v2 uuid; v_conta uuid; v_exemplo uuid; v_c1 uuid; v_c2 uuid; v_base bigint;
  v_venda jsonb;
BEGIN
  INSERT INTO produto (empresa_id, nome, categoria, preco) VALUES (empresa_atual(), 'Capinha custo', 'acessorio', 5000) RETURNING id INTO v_prod;
  INSERT INTO produto_movimento (empresa_id, loja_id, produto_id, tipo, quantidade, custo_unitario) VALUES (empresa_atual(), v_loja, v_prod, 'entrada', 5, 1000);
  INSERT INTO caixa (empresa_id, loja_id) VALUES (empresa_atual(), v_loja) RETURNING id INTO v_cx;
  v_venda := jsonb_build_object('loja_id', v_loja, 'caixa_id', v_cx, 'subtotal', 5000, 'desconto', 0, 'total', 5000,
    'itens', jsonb_build_array(jsonb_build_object('produto_id', v_prod, 'quantidade', 1, 'preco_unitario', 5000, 'desconto', 0, 'total', 5000)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma', 'pix', 'valor', 5000)));
  v_v := (registrar_venda(v_venda) ->> 'venda_id')::uuid;
  v_v2 := (registrar_venda(v_venda) ->> 'venda_id')::uuid;
  v_base := (SELECT custo FROM venda WHERE id = v_v);
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem) VALUES (empresa_atual(), 'pagar', 'Capinhas', 2000, current_date, 'manual') RETURNING id INTO v_conta;
  INSERT INTO lancamento (empresa_id, tipo, descricao, valor, vencimento, origem, exemplo) VALUES (empresa_atual(), 'pagar', 'Exemplo', 2000, current_date, 'manual', true) RETURNING id INTO v_exemplo;

  -- entradas recusadas
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, NULL, NULL)', v_v, 'gorjeta', 'Algo'), 'CUSTO_TIPO');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, NULL, NULL)', v_v, 'brinde', ' '), 'CUSTO_DESCRICAO');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 0, NULL, NULL)', v_v, 'brinde', 'Algo'), 'CUSTO_VALOR');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, %L, current_date)', v_v, 'brinde', 'Algo', v_conta), 'CUSTO_CONTA');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, %L, NULL)', v_v, 'brinde', 'Algo', v_exemplo), 'CUSTO_CONTA_INVALIDA');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, NULL, NULL)', gen_random_uuid(), 'brinde', 'Algo'), 'VENDA_NAO_ENCONTRADA');
  PERFORM teste_esperar_erro(format('INSERT INTO venda_custo (empresa_id, venda_id, tipo, descricao, valor) VALUES (empresa_atual(), %L, %L, %L, 1)', v_v, 'brinde', 'Direto'), 'permission denied');

  -- uma conta dividida em duas vendas, sem passar do valor dela
  v_c1 := adicionar_custo_venda(v_v, 'brinde', 'Capinha', 1500, v_conta, NULL);
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 501, %L, NULL)', v_v2, 'brinde', 'Capinha', v_conta), 'CUSTO_MAIOR_QUE_CONTA');
  PERFORM adicionar_custo_venda(v_v2, 'brinde', 'Capinha', 500, v_conta, NULL);
  -- criar a conta junto
  v_c2 := adicionar_custo_venda(v_v, 'frete', 'Entrega', 10000, NULL, current_date);
  IF (SELECT custo FROM venda WHERE id = v_v) <> v_base + 11500 THEN RAISE EXCEPTION 'custo da venda não somou'; END IF;
  IF (SELECT total FROM venda WHERE id = v_v) <> 5000 THEN RAISE EXCEPTION 'total não podia mudar'; END IF;
  IF NOT EXISTS (SELECT 1 FROM lancamento l JOIN venda_custo c ON c.lancamento_id = l.id
                  WHERE c.id = v_c2 AND l.tipo = 'pagar' AND l.origem = 'manual' AND l.valor = 10000 AND l.categoria = 'Frete' AND l.vencimento = current_date AND l.pago_em IS NULL) THEN
    RAISE EXCEPTION 'conta do frete errada';
  END IF;

  -- conta ligada: não cancela nem fica menor que o ligado; pode crescer
  PERFORM teste_esperar_erro(format('SELECT cancelar_lancamento(%L)', v_conta), 'CONTA_LIGADA_A_VENDA');
  PERFORM teste_esperar_erro(format('UPDATE lancamento SET valor = 1999 WHERE id = %L', v_conta), 'CONTA_LIGADA_A_VENDA');
  UPDATE lancamento SET valor = 2500 WHERE id = v_conta;

  -- remover: baixa do custo, guarda a linha e a conta continua
  PERFORM remover_custo_venda(v_v, v_c1);
  PERFORM teste_esperar_erro(format('SELECT remover_custo_venda(%L, %L)', v_v, v_c1), 'CUSTO_NAO_ENCONTRADO');
  IF (SELECT custo FROM venda WHERE id = v_v) <> v_base + 10000 THEN RAISE EXCEPTION 'remover não baixou o custo'; END IF;
  IF (SELECT removido_em FROM venda_custo WHERE id = v_c1) IS NULL THEN RAISE EXCEPTION 'custo removido devia ficar no histórico'; END IF;
  IF (SELECT cancelado_em FROM lancamento WHERE id = v_conta) IS NOT NULL THEN RAISE EXCEPTION 'conta devia continuar'; END IF;
  IF (SELECT count(*) FROM auditoria WHERE entidade = 'venda' AND entidade_id = v_v::text AND acao IN ('custo_adicionar', 'custo_remover')) <> 3 THEN RAISE EXCEPTION 'auditoria dos custos incompleta'; END IF;

  -- venda cancelada: não muda mais os custos, e a conta fica solta (a pagar)
  PERFORM cancelar_venda(v_v2, 'Cliente desistiu');
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, NULL, NULL)', v_v2, 'outro', 'Algo'), 'VENDA_JA_CANCELADA');
  IF (SELECT cancelado_em FROM lancamento WHERE id = v_conta) IS NOT NULL THEN RAISE EXCEPTION 'cancelar a venda não cancela a conta'; END IF;
  PERFORM cancelar_lancamento(v_conta);
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, %L, NULL)', v_v, 'brinde', 'Algo', v_conta), 'LANCAMENTO_CANCELADO');

  -- a loja B não vê nem mexe
  PERFORM set_config('app.empresa_id', current_setting('teste.emp_b_73'), true);
  IF EXISTS (SELECT 1 FROM venda_custo) THEN RAISE EXCEPTION 'custo da A vazou para a B'; END IF;
  PERFORM teste_esperar_erro(format('SELECT adicionar_custo_venda(%L, %L, %L, 100, NULL, NULL)', v_v, 'brinde', 'Algo'), 'VENDA_NAO_ENCONTRADA');
  PERFORM teste_esperar_erro(format('SELECT remover_custo_venda(%L, %L)', v_v, v_c2), 'VENDA_NAO_ENCONTRADA');
END $$;
ROLLBACK;

\echo 'ok: todos os testes do banco passaram'
