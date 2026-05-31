# Contexto: Tabelas do Banco (lumina_db)

> Resumo das tabelas. Não reler o banco inteiro — consultar este arquivo.

## Tabelas Principais (Fluxo de Locação)
| Tabela | Descrição | Colunas-chave |
|--------|-----------|---------------|
| `users` | Clientes e admins | id, nome, email, password_hash, role(admin/cliente/funcionario), ativo, telefone, whatsapp, cpf, rg, cnh, cnh_validade, endereco, cidade, estado |
| `veiculos` | Frota | id, marca, modelo, ano, placa, cor, chassi, estado(disponivel/locado/reservado/manutencao/bloqueado/sinistrado), km_rodado, motorista_atual_id, valor_semanal, valor_caucao, seguradora, status_seguro, licenciamento, vencimento_licenciamento |
| `leads` | Interessados | id, nome, email, whatsapp, veiculo_id, status(novo/aprovado/reprovado/expirado), contrato_id, contrato_status, token_assinatura, cnh_pdf_url, cnh_extraida_*, rg, orgao_expeditor, uf_expeditor, data_nascimento, nome_mae, nome_pai, categoria_cnh, comprovante_residencia_url, endereco_*, perfil_analisado, perfil_score, perfil_recomendacao |
| `locacoes` | Contratos de locação | id, cliente_id, veiculo_id, lead_id, contrato_id, data_inicio, data_fim_prevista, data_fim_real, valor_semanal, caucao, caucao_pago, km_inicial, km_atual, status(ativa/encerrada/inadimplente/cancelada/aguardando_assinatura), observacoes |
| `contratos` | Contratos gerados | id, lead_id, locacao_id, cliente_id, veiculo_id, template, conteudo_gerado, status(aguardando_assinatura/assinado/expirado), token_assinatura, data_envio, data_expiracao, data_assinatura |
| `contrato_modelos` | Templates de contrato | id, nome, conteudo(HTML), padrao |
| `pagamentos` | Cobranças semanais | id, locacao_id, semana_numero, data_inicio_semana, data_fim_semana, data_vencimento, valor, valor_pago, status(pago/pendente/atrasado), metodo_pagamento, data_pagamento |
| `multas` | Multas e avarias | id, locacao_id, tipo, descricao, valor, data_ocorrencia, data_vencimento, status(pago/pendente/cancelado), data_pagamento |

## Tabelas de Operação
| Tabela | Descrição |
|--------|-----------|
| `manutencao_planos` | Planos de manutenção preventiva por veículo |
| `manutencao_historico` | Histórico de manutenções realizadas |
| `seguros` | Seguros dos veículos |
| `sinistros` | Sinistros registrados |
| `sinistro_documentos` | Documentos de sinistros |
| `chamados` | Chamados de suporte |
| `bloqueio_logs` | Histórico de bloqueios |
| `rastreadores` | Rastreadores GPS |
| `localizacoes` | Localizações dos rastreadores |
| `cercas_virtuais` | Cercas geográficas |
| `alertas_rastreamento` | Alertas de rastreamento |

## Tabelas de Sistema
| Tabela | Descrição |
|--------|-----------|
| `notificacoes` | Central de notificações |
| `eventos` | Central de eventos |
| `regras` | Motor de regras e automações |
| `memoria_operacional` | Memória do copiloto IA |
| `copiloto_sugestoes` | Sugestões do copiloto |
| `mensagens_log` | Log de mensagens enviadas (NOVO) |
| `devolucoes` | Registros de devolução (NOVO) |
| `devolucao_inspecao` | Itens inspecionados na devolução (NOVO) |
| `devolucao_fotos` | Fotos da devolução (NOVO) |
| `renovacoes_solicitacoes` | Solicitações de renovação (NOVO) |
| `gateway_config` | Configuração de gateways de pagamento |
| `cobrancas` | Cobranças geradas via gateway |
| `uploads` | Arquivos uploadados |
| `veiculo_fotos` | Fotos dos veículos |
| `depoimentos` | Depoimentos de clientes |
| `user_roles` | Papéis da equipe |
| `roles` | Definição de papéis |
| `user_sessions` | Sessões (connect-pg-simple) |
| `sistema_config` | Configurações do sistema (NOVO) |

## Constraints Importantes
- `leads_status_check`: novo, aprovado, reprovado, expirado
- `locacoes_status_check`: ativa, encerrada, inadimplente, cancelada, aguardando_assinatura
- `veiculos_estado_check`: disponivel, locado, reservado, manutencao, bloqueado, sinistrado
- `pagamentos_status_check`: pago, pendente, atrasado
- `multas_status_check`: pago, pendente, cancelado
- `contratos_status_check`: aguardando_assinatura, assinado, expirado

> Atualizado: 22/05/2026
