-- Preços definidos: Básico R$ 69,90 e Completo R$ 129,90 por mês.
-- Trimestral com 10% de desconto e anual com 2 meses grátis (paga 10).
update public.planos set preco_mensal = 69.90, preco_trimestral = 188.70, preco_anual = 699.00 where nome = 'Básico';
update public.planos set preco_mensal = 129.90, preco_trimestral = 350.70, preco_anual = 1299.00 where nome = 'Completo';
