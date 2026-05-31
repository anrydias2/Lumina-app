# FLUXO COMPLETO DE LOCAÇÃO — LUMINA APP (PARTE 3/4)

> Continuação da Parte 2

---

## 📋 ETAPA 5: CICLO DE VIDA DA LOCAÇÃO

### 5.1 — Renovação (`POST /admin/contratos/:id/renovar`)
**Rota:** `POST /admin/contratos/:id/renovar` (admin.js)

**O que funciona:**
- Cria nova locação com base na anterior, +90 dias, gera novos pagamentos

**O que precisa melhorar:**
- ⚠️ Só admin pode renovar — cliente não pode solicitar
- ⚠️ SEM notificação de vencimento
- ⚠️ SEM negociação de valor
- ⚠️ SEM histórico de renovações

**Conexões necessárias:**
```
Renovação
     ├──▶ Notificação 30 dias antes (cron)
     ├──▶ Cliente pode solicitar pelo painel
     ├──▶ Admin aprova com possível ajuste de valor
     ├──▶ Nova locação gerada
     └──▶ Histórico preservado (locacao_origem_id)
```

### 5.2 — Encerramento (NÃO IMPLEMENTADO)
**Status:** ❌ Não existe rota de encerramento

**O que precisa ser criado:**
```
POST /admin/contratos/:id/encerrar
     ├──▶ Solicita km_final
     ├──▶ Calcula km_excedido (se houver)
     ├──▶ Gera cobrança de km extra
     ├──▶ Solicita laudo de inspeção
     ├──▶ Status: locacoes.status = 'encerrada'
     ├──▶ Veículo: veiculos.estado = 'disponivel' (ou 'manutencao')
     ├──▶ Motorista: veiculos.motorista_atual_id = NULL
     ├──▶ Gera nota de encerramento
     └──▶ Devolve caução (ou desconta danos/multas)
```

### 5.3 — Devolução + Inspeção (NÃO IMPLEMENTADO)
**Status:** ❌ Não existe módulo de devolução

**O que precisa ser criado:**
```
/admin/contratos/:id/devolucao
     ├──▶ Formulário de inspeção (checklist por item)
     ├──▶ Upload de fotos do veículo (antes/depois)
     ├──▶ Registro de avarias encontradas
     ├──▶ Cálculo de custos de reparo
     ├──▶ Aprovação do cliente (assinatura digital)
     ├──▶ Devolução de caução (total ou parcial)
     └──▶ Histórico de inspeção no perfil do cliente
```

---

## 📋 ETAPA 6: MÓDULOS AUXILIARES

### 6.1 — Multas (`/admin/multas`)
**Conexões necessárias:**
```
Multas → Notifica cliente → Aparece no painel → Desconta da caução → Histórico
```

### 6.2 — Manutenção (`/admin/manutencao`)
**Conexões necessárias:**
```
Manutenção → Notifica cliente → Agenda substituto → Atualiza km → Registra custo
```

### 6.3 — Bloqueio/Desbloqueio (`/admin/veiculos/:id/bloquear`)
**Conexões necessárias:**
```
Bloqueio → Automático por inadimplência → Notifica cliente → Impede renovação → Dashboard destaca
```

### 6.4 — Sinistros (`/admin/sinistros`)
**Conexões necessárias:**
```
Sinistro → Notifica seguradora → Veículo 'sinistrado' → Gera suporte → Relatório
```

### 6.5 — Rastreamento (`/admin/rastreio`)
**Conexões necessárias:**
```
Rastreamento → Cliente vê localização → Alerta cerca violada → Alerta ignição → Histórico rotas
```

---

## 📋 ETAPA 7: PÚBLICO — PÁGINAS INFORMATIVAS

### 7.1 — Landing Page (`/`)
**O que precisa melhorar:**
- ⚠️ SEM seção "Como Funciona", FAQ, calculadora de preço, chat/widget WhatsApp, SEO

### 7.2 — Sobre (`/sobre`)
**Status:** ✅ Básico, funcional

### 7.3 — Contato (`/contato`)
**O que precisa melhorar:**
- ⚠️ SEM envio de email — mensagem só fica no copiloto
- ⚠️ SEM confirmação visual adequada

---

> **Continua em:** FLUXO_LOCACAO_PARTE4.md (Gaps Críticos + Mapa de Rotas + Crons + Priorização)
