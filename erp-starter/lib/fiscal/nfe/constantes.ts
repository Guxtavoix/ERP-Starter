// Tabelas da NF-e usadas tanto nas telas quanto no servidor.

// Meio de pagamento (tPag)
export const FORMAS_PAGAMENTO: Record<string, string> = {
  "01": "Dinheiro",
  "03": "Cartão de crédito",
  "04": "Cartão de débito",
  "15": "Boleto",
  "17": "PIX",
  "99": "Outros",
};

// CSOSN suportados (Simples Nacional, grupo ICMSSN102)
export const CSOSN_SUPORTADOS: Record<string, string> = {
  "102": "102 - Tributada sem permissão de crédito",
  "103": "103 - Isenção do ICMS para faixa de receita",
  "300": "300 - Imune",
  "400": "400 - Não tributada",
};

// Origem da mercadoria (orig)
export const ORIGENS: Record<string, string> = {
  "0": "0 - Nacional",
  "1": "1 - Estrangeira (importação direta)",
  "2": "2 - Estrangeira (mercado interno)",
  "3": "3 - Nacional, importado 40% a 70%",
  "4": "4 - Nacional, processos básicos",
  "5": "5 - Nacional, importado até 40%",
  "6": "6 - Estrangeira sem similar (direta)",
  "7": "7 - Estrangeira sem similar (interno)",
  "8": "8 - Nacional, importado acima de 70%",
};
