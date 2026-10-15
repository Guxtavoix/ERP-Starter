// Cadeia de permissões do sistema (coluna usuarios.role).
export type Papel = "admin_erp" | "admin_empresa" | "usuario_comum";

export const PAPEIS: Record<Papel, string> = {
  admin_erp: "Admin master",
  admin_empresa: "Admin da empresa",
  usuario_comum: "Usuário",
};

export const podeGerenciarUsuarios = (papel: Papel) => papel === "admin_erp" || papel === "admin_empresa";
export const podeGerenciarEmpresas = (papel: Papel) => papel === "admin_erp";
