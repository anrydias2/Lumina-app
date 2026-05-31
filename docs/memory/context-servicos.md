# Contexto: Serviços (src/services/)

> Resumo do que cada serviço faz. Não reler os arquivos inteiros.

| Serviço | Arquivo | O que faz |
|---------|---------|-----------|
| **notificacoes** | `notificacoes.js` | Cria notificações no banco + envia pendentes. Templates: pagamento_pendente, pagamento_atrasado, vencimento_cnh, vencimento_licenciamento, manutencao_proxima, chamado_novo, contrato_criado, bloqueio, desbloqueio |
| **copiloto** | `copiloto.js` | Memória operacional + sugestões IA. Funções: registrarMemoria, buscarMemoria, criarSugestao, buscarSugestoes, analisarOperacao, getEstatisticas |
| **cnhExtractor** | `cnhExtractor.js` | Extrai dados da CNH via IA (Gemini → OpenRouter fallback) |
| **residenciaExtractor** | `residenciaExtractor.js` | Extrai endereço do comprovante via IA |
| **crlvExtractor** | `crlvExtractor.js` | Extrai dados do CRLV via IA |
| **perfilAnalyzer** | `perfilAnalyzer.js` | Analisa perfil do lead (score 0-100). Fatores: RF, consistência, idade, estado civil, docs, CNH |
| **gateway** | `gateway.js` | Gateway de pagamento. Suporta: Asaas, Mercado Pago, Inter, Efi. Funções: criarCobranca, consultarCobranca, processarWebhook |
| **rastreamento** | `rastreamento.js` | Rastreadores GPS, localizações, cercas, alertas |
| **mensagens** | `mensagens.js` | **NOVO** — Envio de WhatsApp/email. Templates: lead_criado, contrato_aprovado, contrato_assinado, pagamento_lembrete, pagamento_atrasado, contrato_vencendo, devolucao_confirmada |
| **cronjobs** | `cronjobs.js` | **NOVO** — Tarefas agendadas: verificarPagamentosAtrasados, verificarContratosVencendo, verificarContratosAssinaturaExpirados, verificarPagamentosParaVencer |
| **regras** | `regras.js` | **NOVO** — Motor de regras automáticas: alerta 7 dias, bloqueio 14 dias, alertas de vencimento |

> Atualizado: 22/05/2026
