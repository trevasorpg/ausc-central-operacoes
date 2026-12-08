# AUSC — Central de Operações (fundação técnica)

Este repositório é o início executável da aplicação Next.js. Ele **não é ainda a entrega final de produção**: autenticação, movimentos interpolados, trilhas históricas, alertas sonoros, CRUD administrativo e seed dos 50 pontos estaduais ainda precisam ser concluídos e testados antes de uma sessão real.

## Requisitos
- Node.js 20+
- Conta Supabase
- Conta Vercel (para publicação)

## Rodar localmente
1. Instale Node.js 20 ou superior.
2. Extraia o ZIP e abra a pasta no terminal.
3. Execute `npm install`.
4. Copie `.env.example` para `.env.local` e preencha as chaves públicas do Supabase.
5. No Supabase, abra SQL Editor e execute `supabase/schema.sql`.
6. Execute `npm run dev` e abra `http://localhost:3000`.

Sem Supabase configurado, as páginas institucionais abrem, mas dados persistentes e sincronização não funcionarão.

## Segurança — configuração obrigatória antes de publicar
- Crie usuários no Supabase Auth.
- Crie `profiles` para cada usuário.
- Defina `role='admin'` somente para a conta do mestre; jogadores recebem `operator`.
- Nunca coloque a service-role key, senha compartilhada ou credenciais privilegiadas em variáveis `NEXT_PUBLIC_*`.
- A senha compartilhada dos operadores deve ser validada em uma rota server-side com hash bcrypt/argon2; após validação, o servidor autentica a conta técnica de operador no Supabase. A conta de operador não pode receber permissões administrativas.
- O acesso administrativo deve usar conta Supabase Auth própria e role definida no servidor.
- Revise as políticas RLS com contas reais de administrador e operador antes de disponibilizar o endereço.

## Observações importantes
- O mapa usa o arquivo vetorial TopoJSON público `us-atlas` para desenhar fronteiras estaduais. A referência enviada foi tratada como direção artística, não como fonte de coordenadas.
- O posicionamento inicial dos três incidentes no mapa é provisório e deve ser substituído pelo mestre. O quarto incidente deve ficar com `on_us_map=false`.
- Os quatro dossiês estão vazios por intenção: nenhuma informação de lore foi inventada.
- Os pontos turísticos/estratégicos dos 50 estados ainda precisam ser cadastrados e validados. Não foram fabricados locais fictícios.
- O logo fornecido foi copiado sem redesenho para `public/ausc-logo.png`.

## Conta técnica de operadores

A conta técnica já criada no Supabase para operadores é `rpgtrevas900@gmail.com`. Configure `OPERATOR_AUTH_EMAIL` com esse mesmo endereço no ambiente de hospedagem. Não crie outra conta e não execute novamente o SQL inicial apenas por causa desta atualização.

## Autenticação implementada parcialmente
- Tela de login distingue operador e administrador.
- Endpoint server-side valida a senha compartilhada com bcrypt e autentica uma conta técnica Supabase de role `operator`.
- Administrador entra com conta individual Supabase Auth e precisa ter `profiles.role='admin'`.
- Painel inicial permite atualizar contador de mortes e posição de incidente com registro de movimento e auditoria.
- Antes de produção, adicionar rate limiting persistente ao endpoint de operador, logs completos e fluxo de recuperação/expiração de sessão.

Para gerar um hash bcrypt da senha compartilhada, em um ambiente local com Node.js e bcryptjs instalado:
`node -e "const b=require('bcryptjs'); console.log(b.hashSync('SENHA_DA_CAMPANHA',12))"`
Não use a senha real no chat nem em commits. Guarde o hash apenas como variável de ambiente server-side.

## Próximas entregas
1. Implementar login compartilhado dos operadores e login administrativo server-side.
2. Completar painel mestre (mortes, CRUD, rotas, histórico/auditoria).
3. Completar arrastar/soltar, destino automático e trilhas de incidentes.
4. Cadastrar e revisar um ponto de interesse real por estado, além de Hotel Roodriver, Jersey City e base de Nova York.
5. Implementar mapa de teatros, pedidos de vigia e alertas manuais com áudio.
6. Testar RLS, concorrência, atualização em tempo real, acessibilidade e publicação.
