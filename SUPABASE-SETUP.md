# Configuração inicial do Supabase — AUSC

## 1. Credenciais públicas
O `.env.example` já contém o Project URL e a Publishable Key fornecidos pelo administrador.
Copie `.env.example` para `.env.local` na raiz do projeto. Não envie `.env.local` ao GitHub.

## 2. Criar as tabelas
No Supabase Dashboard, abra **SQL Editor → New query**.
Abra `supabase/schema.sql`, copie todo o conteúdo e execute em **Run**.
Isso cria as tabelas, políticas RLS, perfil padrão para novos usuários e habilitação do Realtime.

## 3. Criar contas
Em **Authentication → Users → Add user**:
- Crie a conta individual do mestre usando o e-mail e uma senha forte.
- Crie uma conta técnica de operador com e-mail `rpgtrevas900@gmail.com` e uma senha longa aleatória.
- Não distribua a senha da conta técnica aos jogadores.

O trigger cria cada perfil como `operator` inicialmente. Para promover a conta do mestre, copie o UUID do usuário na tela Authentication → Users e execute:
```sql
update public.profiles
set role = 'admin', display_name = 'Administrador AUSC'
where id = 'COLE-AQUI-O-UUID-DO-MESTRE';
```
A conta `rpgtrevas900@gmail.com` deve permanecer com `role = 'operator'`.

## 4. Variáveis secretas do endpoint de operador
Além das duas variáveis públicas já preenchidas, configure no ambiente server-side:
- `OPERATOR_AUTH_EMAIL=rpgtrevas900@gmail.com`
- `OPERATOR_AUTH_PASSWORD` = senha da conta técnica criada no passo 3.
- `OPERATOR_SHARED_PASSWORD_HASH` = hash bcrypt da senha compartilhada que os jogadores descobrirão.
- `SUPABASE_SERVICE_ROLE_KEY` deve ser mantida em segredo; não é necessária no cliente.

Para gerar o hash bcrypt localmente, após `npm install`:
```bash
node -e "const b=require('bcryptjs'); console.log(b.hashSync('SENHA_DA_CAMPANHA',12))"
```
Não coloque a senha real no chat, no repositório ou em arquivos públicos. Não envie a chave `service_role` para ninguém.

## 5. Observações de segurança
O endpoint de senha compartilhada ainda precisa de rate limiting persistente antes da publicação para uso real. Faça testes de login, RLS e permissões com uma conta admin e uma conta operador antes da campanha.
