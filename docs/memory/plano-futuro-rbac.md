# Feature Futura — RBAC Completo (Role-Based Access Control)

> Criado: 26/05/2026 | Prioridade: 🔴 Alta

## Descrição
Sistema de controle de acesso baseado em cargos com permissões configuráveis.

## Escopo
1. **Tabela de cargos** com permissões configuráveis (JSONB)
2. **Interface admin** para criar/editar cargos e definir quais módulos cada cargo visualiza
3. **Middleware de verificação de permissões** dinâmico (substitui requireAdmin/requireCliente)
4. **Sidebar dinâmica** que exibe apenas módulos permitidos por cargo
5. **Cargos padrão:**
   - `admin` — Acesso total
   - `funcionario` — Acesso a operações (leads, contratos, veículos, financeiro)
   - `secretaria` — Acesso limitado (clientes, agendamentos)
   - `motorista` — Acesso apenas ao próprio contrato/veículo

## Status
- [x] Etapa 1 (correção imediata) — Funcionário redirecionado para /admin/dashboard com acesso total
- [ ] Etapa 2 (RBAC completo) — Pendente
