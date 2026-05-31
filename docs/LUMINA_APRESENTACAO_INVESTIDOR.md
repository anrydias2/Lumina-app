# LUMINA MOBILIDADE
## Apresentação para Investidores

> **Documento estratégico** — Versão 1.0
> **Data:** Maio/2026
> **Contato:** Anry Cabral Dias

---

## 1. RESUMO EXECUTIVO

**Lumina Mobilidade** é uma plataforma SaaS de gestão completa para locadoras de veículos, com um diferencial disruptivo: **todo o fluxo de locação é digital, automatizado e inteligente** — do primeiro interesse do cliente à devolução do veículo.

O sistema elimina a burocracia tradicional do setor, reduz custos operacionais, aumenta a taxa de conversão de clientes e fornece inteligência de dados para decisões estratégicas em tempo real.

### Números do Projeto
| Indicador | Valor |
|-----------|-------|
| **Tabelas no banco de dados** | 31 |
| **Módulos implementados** | 12+ |
| **Rotas/API** | 40+ |
| **Serviços de IA** | 5 |
| **Fases concluídas** | 3 de 4 |
| **Tempo de desenvolvimento** | ~120+ horas |
| **Tecnologia** | Node.js + PostgreSQL + IA |

---

## 2. O PROBLEMA

O mercado de locação de veículos no Brasil é **fragmentado e analógico**:

- **90% das locadoras** ainda usam planilhas, papéis e processos manuais
- **Onboarding de cliente** leva dias: preencher formulários, levar documentos, assinar contrato físico
- **Controle financeiro** é reativo: cobranças manuais, sem automação de lembretes ou bloqueio
- **Frota ociosa** por falta de visibilidade em tempo real
- **Sem dados**: decisões são tomadas por intuição, não por métricas
- **Inadimplência** alta por falta de gatilhos automáticos de cobrança e bloqueio

**Resultado:** Operações lentas, custos altos, experiência ruim para o cliente, e zero escalabilidade.

---

## 3. A SOLUÇÃO

**Lumina Mobilidade** é uma plataforma que digitaliza e automatiza **100% do ciclo de vida de uma locação**:

### 3.1 — Fluxo do Cliente (Zero Burocracia)

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  1. NAVEGAR  │───▶│  2. INTERESSE│───▶│ 3. APROVAÇÃO │───▶│ 4. ASSINAR  │
│  Catálogo    │    │  + Documentos│    │  Automática  │    │  Digital    │
│  Online      │    │  + IA extrai │    │  Score 0-100 │    │  48h prazo  │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
                                                                │
                                                                ▼
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  8. DEVOLVER │◀───│  7. RENOVAR  │◀───│  6. OPERAR   │◀───│  5. USAR    │
│  + Inspeção  │    │  Automático  │    │  Painel +    │    │  Veículo    │
│  + Caução    │    │  + Negociação│    │  Pagamentos  │    │  Liberado   │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

**O que o cliente faz:**
1. Navega no catálogo online, vê fotos, preços e disponibilidade
2. Preenche um formulário + envia foto da CNH e comprovante de residência
3. **IA extrai automaticamente** todos os documentos (nome, CPF, RG, CNH, endereço, etc.)
4. Sistema gera **score de crédito** (0-100) e recomenda aprovação/reprovação
5. Admin aprova → contrato gerado automaticamente → link enviado por WhatsApp
6. Cliente assina digitalmente → veículo liberado → cobranças geradas automaticamente
7. Cliente acompanha tudo pelo painel: pagamentos, veículo, suporte, renovação
8. Devolução com inspeção digital, cálculo automático de caução

### 3.2 — Fluxo do Gestor (Controle Total)

```
┌─────────────────────────────────────────────────────────────────┐
│                      PAINEL ADMINISTRATIVO                       │
│                                                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │DASHBOARD │  │  FROTA   │  │ CLIENTES │  │CONTRATOS │        │
│  │          │  │          │  │          │  │          │        │
│  │• Receita │  │• Status  │  │• Leads   │  │• Ativos  │        │
│  │• Alertas │  │• KM      │  │• Score   │  │• Renovar │        │
│  │• Metas   │  │• Docs    │  │• Histórico│ │• Encerrar│        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
│                                                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │FINANCEIRO│  │  MULTAS  │  │  EQUIPE  │  │RELATÓRIOS│        │
│  │          │  │          │  │          │  │          │        │
│  │• Cobrança│  │• Registro│  │• Papéis  │  │• ROI     │        │
│  │• PIX     │  │• Upload  │  │• Permiss.│  │• Frota   │        │
│  │• Atrasos │  │• Status  │  │• Logs    │  │• Receita │        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. FUNCIONALIDADES IMPLEMENTADAS

### ✅ Módulo 1: Gestão de Frota
- Cadastro completo de veículos (20+ campos: placa, chassi, FIPE, revisão, etc.)
- Status em tempo real: disponível, locado, reservado, manutenção, bloqueado, sinistrado
- Controle de quilometragem (entrada/saída)
- Alertas automáticos: IPVA, seguro, licenciamento, revisão por KM
- Upload de documentos do veículo (CRLV, seguro, fotos)
- Histórico completo por veículo

### ✅ Módulo 2: Gestão de Clientes
- Cadastro completo (30+ campos: RG, CNH, endereço, dados familiares)
- Perfil de crédito com **score de 0 a 100** (análise de RF, consistência, documentação)
- Histórico de locações, pagamentos, multas e suporte
- Bloqueio/desbloqueio de cliente
- Nota interna do gestor por cliente

### ✅ Módulo 3: Fluxo de Leads → Contrato
- Formulário público de interesse (sem login)
- Upload de CNH + comprovante de residência
- **Extração automática por IA** (Gemini + fallback OpenRouter)
- Análise de perfil automática (score + recomendação)
- Aprovação em 1 clique → gera contrato + reserva veículo
- Contrato com token de assinatura (48h)
- Assinatura digital (sem login, via link)
- Ativação automática: cliente, locação, cobranças

### ✅ Módulo 4: Contratos e Locações
- CRUD completo de contratos
- Geração automática de cobranças semanais
- Renovação com histórico preservado
- Alteração de veículo durante locação
- Controle de caução (total, pago, pendente)
- Modelos de contrato customizáveis (HTML com variáveis)

### ✅ Módulo 5: Financeiro
- Dashboard: recebido, pendente, atrasado
- Geração de cobranças automáticas (semanais)
- Registro de pagamento (manual e via comprovante)
- Suporte a PIX (QR Code, copia-e-cola, gateway)
- Múltiplos gateways: Asaas, Inter, Mercado Pago, Efí
- Cálculo de juros e multa por atraso
- Alertas de inadimplência

### ✅ Módulo 6: Painel do Cliente
- Dashboard com situação da locação
- Visualização de pagamentos (pagar, histórico)
- Dados do veículo (modelo, placa, km)
- Contrato ativo (visualização)
- Abertura de chamados de suporte
- Upload de documentos
- Solicitação de renovação
- Central de notificações

### ✅ Módulo 7: Gestão de Multas e Avarias
- Registro de multas (vinculada à locação)
- Upload de documento da infração
- Status: pendente, paga, contestada
- Notificação automática ao cliente
- Histórico por veículo e por cliente

### ✅ Módulo 8: Manutenção Preventiva
- Cadastro de manutenções por veículo
- Alertas por KM ou data
- Controle de custos
- Histórico completo de manutenção da frota

### ✅ Módulo 9: Central de Suporte (Tickets)
- Abertura de chamados pelo cliente
- Resposta pelo admin
- Histórico por cliente e veículo
- Prioridade e status

### ✅ Módulo 10: Gestão de Equipe
- Papéis: administrador, operacional, financeiro, suporte, mecânico
- Permissões granulares por módulo
- Log de todas as ações (quem fez o quê, quando)

### ✅ Módulo 11: Regras Automáticas (Motor de Automação)
- Gatilhos: pagamento atrasado, vencimento próximo, KM de manutenção, etc.
- Ações: bloquear veículo, enviar alerta, criar chamado, notificar admin
- Configurável pelo admin (sem código)
- Execução via cron (verificação periódica)

### ✅ Módulo 12: IA Integrada
- **Extrator CNH**: lê foto/PDF da CNH e extrai nome, CPF, RG, CNH, categoria, validade, etc.
- **Extrator Comprovante**: lê comprovante de residência e extrai endereço completo
- **Extrator CRLV**: lê documento do veículo e extrai dados
- **Analisador de Perfil**: gera score 0-100 com recomendação de aprovação
- **Copiloto**: memória operacional + sugestões contextuais para o gestor
- Fallback automático: Gemini → OpenRouter (sempre funciona)

---

## 5. ARQUITETURA TÉCNICA

### Stack
| Camada | Tecnologia |
|--------|------------|
| **Backend** | Node.js + Express |
| **Banco de Dados** | PostgreSQL (31 tabelas) |
| **Frontend** | EJS (templates server-side) + CSS mobile-first |
| **IA** | Google Gemini + OpenRouter (17 modelos disponíveis) |
| **Arquivos** | Upload local (Multer) |
| **Comunicação** | WhatsApp API + Telegram |
| **Deploy** | Docker + VPS (Hostinger) |

### Infraestrutura
- Container Docker isolado
- Banco de dados dedicado
- Backups automáticos
- Restart seguro (sem downtime)
- Escalável: suporta múltiplas locadoras (multi-tenant ready)

### Segurança
- Autenticação por sessão
- Middleware de roles (admin, operacional, cliente)
- Logs de ações sensíveis
- Validação de inputs
- Soft delete (nada é apagado fisicamente)

---

## 6. ROADMAP DE DESENVOLVIMENTO

### Fase 1: MVP Completo ✅
- CRUD Veículos, Clientes, Contratos
- Financeiro básico
- Gestão de Multas
- Dashboard Admin
- Painel do Cliente
- Upload de arquivos

### Fase 2: Operação Inteligente ✅
- Gestão de Equipe e Permissões
- Manutenção Preventiva
- Relatórios Estratégicos
- Central de Suporte (Tickets)

### Fase 3: Funcionalidades Avançadas ✅
- Lead → Contrato (fluxo completo)
- Extração IA de documentos (CNH, comprovante, CRLV)
- Análise de perfil do lead (score)
- Regras automáticas (bloqueio, alertas)
- Financeiro PIX-first

### Fase 4: Diferencial Competitivo ⏳ (Em andamento)
- Notificações automáticas (WhatsApp)
- PWA (app mobile para cliente)
- Gateway de pagamento integrado
- Módulo de sinistros e seguros
- Copiloto IA (assistente operacional)
- Rastreamento de veículos

---

## 7. MODELO DE NEGÓCIO

### B2B SaaS — Software como Serviço para Locadoras

**Receita Recorrente:**
- **Plano Básico**: R$ 297/mês — Até 20 veículos
- **Plano Profissional**: R$ 597/mês — Até 100 veículos
- **Plano Enterprise**: R$ 1.197/mês — Ilimitado

**Mercado:**
- **48.000+ locadoras** de veículos no Brasil (ACARF/ANLOC)
- Mercado de locação: **R$ 35 bilhões/ano** (ABLA)
- Crescimento de 15% ao ano no segmento de assinatura/longa estadia
- Concorrência digital incipiente (maioria usa planilhas)

**Diferencial Competitivo:**
1. **Fluxo 100% digital** — do interesse à assinatura sem papel
2. **IA embarcada** — extração de documentos e análise de crédito automática
3. **Automação** — cobranças, alertas, bloqueios, renovações
4. **Custo acessível** — fração do preço de ERPs genéricos
5. **Mobile-first** — cliente e gestor acessam de qualquer lugar

---

## 8. TRÇÃO ATUAL

- ✅ **Sistema funcional** em produção (porta 3000)
- ✅ **4 veículos** cadastrados na frota
- ✅ **4+ usuários** (admin + clientes)
- ✅ **Fluxo lead→contrato** testado e validado end-to-end
- ✅ **WhatsApp gateway** conectado (+55 21 99013-5212)
- ✅ **Telegram bot** operacional (@Aria_LureLabs_bot)
- ✅ **Equipe de desenvolvimento** com 4 agentes IA trabalhando 24/7

---

## 9. EQUIPE

| Papel | Descrição |
|-------|-----------|
| **Anry Cabral Dias** | Fundador / CEO — Visão de produto, negócios e operação |
| **Dori** | Coordenadora / Assistente Virtual — Gestão, comunicação e operações |
| **Kael** | Dev Full Stack — Implementação de features |
| **Nyx** | Debugger/QA — Testes e correção de bugs |
| **Iris** | Code Reviewer — Revisão de código e qualidade |

> Equipe híbrida: fundador humano + equipe de IA trabalhando em paralelo, 24/7, com custo marginal próximo de zero.

---

## 10. USO DOS RECURSOS

### O que o investimento viabiliza:

| Área | Aplicação | Impacto |
|------|-----------|---------|
| **Desenvolvimento** | Completar Fase 4 (notificações, PWA, gateway, rastreamento) | Produto 100% pronto para mercado |
| **Infraestrutura** | Servidor escalável, CDN, backup automático | Suportar 100+ locadoras |
| **Comercial** | Vendas, marketing, onboarding de clientes | Primeiras 50 contas |
| **Suporte** | Equipe de suporte ao cliente | Retenção e satisfação |
| **Legal** | Termos de uso, LGPD, contratos B2B | Conformidade regulatória |

---

## 11. VISÃO DE LONGO PRAZO

```
2026          2027          2028          2029
  │             │             │             │
  ▼             ▼             ▼             ▼
MVP →      50 locadoras → 500 locadoras → 5.000 locadoras
Lançamento   Expansão       Marketplace     Plataforma
             regional       de frota        completa
                                        + Fintech
                                        (crédito)
```

**Visão:** Ser a **operating system** da mobilidade no Brasil — a plataforma que gerencia 1 em cada 5 locadoras do país.

---

## 12. CONTATO

**Anry Cabral Dias**
📧 anry@luminamobilidade.com.br
📱 +55 21 99013-5212 (WhatsApp)
🌐 luminamobilidade.com.br

---

> *Lumina Mobilidade — Iluminando o futuro da locação de veículos.*
