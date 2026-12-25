
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Recebe a senha informada pelo agente
    const body = await request.json();
    const password = body?.password;

    // 2. Obtém as variáveis de ambiente do servidor
    const hash = process.env.OPERATOR_SHARED_PASSWORD_HASH;
    const email = process.env.OPERATOR_AUTH_EMAIL;
    const operatorPassword = process.env.OPERATOR_AUTH_PASSWORD;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    // 3. Verifica quais variáveis estão ausentes
    const missing: string[] = [];

    if (!hash?.trim()) {
      missing.push("OPERATOR_SHARED_PASSWORD_HASH");
    }

    if (!email?.trim()) {
      missing.push("OPERATOR_AUTH_EMAIL");
    }

    if (!operatorPassword?.trim()) {
      missing.push("OPERATOR_AUTH_PASSWORD");
    }

    if (!url?.trim()) {
      missing.push("NEXT_PUBLIC_SUPABASE_URL");
    }

    if (!anon?.trim()) {
      missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    }

    // Retorna o diagnóstico sem revelar nenhum valor secreto
    if (missing.length > 0) {
      console.error(
        "[OPERATOR LOGIN] Variáveis ausentes:",
        missing.join(", ")
      );

      return NextResponse.json(
        {
          error: "Variáveis ausentes: " + missing.join(", "),
        },
        { status: 503 }
      );
    }

    // 4. Valida a senha informada
    if (
      typeof password !== "string" ||
      password.length < 1 ||
      password.length > 256
    ) {
      return NextResponse.json(
        { error: "Senha inválida." },
        { status: 400 }
      );
    }

    // 5. Confere a senha compartilhada usando bcrypt
    const valid = await bcrypt.compare(password, hash!);

    if (!valid) {
      return NextResponse.json(
        { error: "Credencial não reconhecida." },
        { status: 401 }
      );
    }

    // 6. Conecta ao Supabase
    const client = createClient(url!, anon!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // 7. Autentica a conta técnica dos operadores
    const { data, error } = await client.auth.signInWithPassword({
      email: email!,
      password: operatorPassword!,
    });

    if (error || !data.session) {
      console.error(
        "[OPERATOR LOGIN] Falha na autenticação da conta técnica:",
        error?.message
      );

      return NextResponse.json(
        { error: "Conta técnica de operadores indisponível." },
        { status: 503 }
      );
    }

    // 8. Confere se a conta possui a função operator
    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profileError || profile?.role !== "operator") {
      await client.auth.signOut();

      console.error(
        "[OPERATOR LOGIN] Perfil inválido:",
        profileError?.message
      );

      return NextResponse.json(
        {
          error: "A conta compartilhada não possui perfil de operador.",
        },
        { status: 403 }
      );
    }

    // 9. Retorna a sessão autenticada
    return NextResponse.json({
      session: data.session,
    });

  } catch (error) {
    console.error("[OPERATOR LOGIN] Erro inesperado:", error);

    return NextResponse.json(
      { error: "Não foi possível autenticar." },
      { status: 400 }
    );
  }
}
