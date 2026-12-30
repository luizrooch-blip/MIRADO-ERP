# Guia de Personalização do Dashboard — MIRADO ERP

O **Dashboard** do MIRADO foi projetado para que cada ateliê escolha quais indicadores acompanhar primeiro, mantendo suas preferências salvas entre sessões.

## Como personalizar passo a passo

1. **Abra o painel de ajustes**
   No topo do Dashboard, clique no botão **Personalizar**.

2. **Exibir ou ocultar indicadores**
   Na aba **Organização (Widgets)**, clique no ícone de **olho** ao lado de cada bloco (KPIs, Visão Financeira, Agenda, Chão de Fábrica, Saúde do Estoque, Produtos em Destaque e Alertas).
   - Olho aberto = bloco visível.
   - Olho fechado = bloco oculto (você pode reativar quando quiser).

3. **Organizar a disposição (ordem)**
   - **Arrastar e soltar:** segure o ícone de pontos à esquerda de cada bloco e arraste para a posição desejada.
   - **Setas:** clique nas setas para cima/baixo caso prefira ajustar pelo teclado ou celular.
   - **Fixar no topo:** clique no ícone de brilho/destaque para manter o bloco sempre no início do painel.

4. **Ajustar largura de cada bloco**
   Use o seletor de largura para adaptar o painel ao tamanho da sua tela:
   - **100% Largura** (ideal para KPIs e alertas);
   - **Principal (66%)** (gráficos e produção);
   - **Metade (50%)** (comparações lado a lado);
   - **Lateral (33%)** (agenda diária e metas).

5. **Personalizar título e metas do mês**
   - Na aba **Cabeçalho**, edite o título, descrição ou oculte a faixa de boas-vindas.
   - Na aba **Metas do Mês**, defina suas metas de faturamento, lucro líquido, pedidos vendidos e peças concluídas.

6. **Persistência automática**
   Toda mudança é salva imediatamente no navegador (`localStorage`) e sincronizada com as preferências da sua organização (`/api/settings` / Supabase `tenant_settings.settings.dashboardPreferences`).

7. **Restaurar configuração padrão**
   Caso deseje voltar ao layout original do MIRADO, clique em **Restaurar Padrões** no canto superior direito do painel de personalização.
