import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { password } = await request.json();
    const hash = process.env.OPERATOR_SHARED_PASSWORD_HASH;
    const email = process.env.OPERATOR_AUTH_EMAIL;
    const operatorPassword = process.env.OPERATOR_AUTH_PASSWORD;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!hash || !email || !operatorPassword || !url || !anon) {
      return NextResponse.json({ error: "Autenticação de operadores ainda não configurada." }, { status: 503 });
    }
    if (typeof password !== "string" || password.length < 1 || password.length > 256) {
      return NextResponse.json({ error: "Senha inválida." }, { status: 400 });
    }
    const valid = await bcrypt.compare(password, hash);
    if (!valid) return NextResponse.json({ error: "Credencial não reconhecida." }, { status: 401 });

    // A conta técnica tem role=operator no banco. A senha compartilhada nunca sai do servidor.
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password: operatorPassword });
    if (error || !data.session) {
      return NextResponse.json({ error: "Conta técnica de operadores indisponível." }, { status: 503 });
    }
    const { data: profile } = await client.from("profiles").select("role").eq("id", data.user.id).single();
    if (profile?.role !== "operator") {
      await client.auth.signOut();
      return NextResponse.json({ error: "A conta compartilhada não possui perfil de operador." }, { status: 403 });
    }
    return NextResponse.json({ session: data.session });
  } catch {
    return NextResponse.json({ error: "Não foi possível autenticar." }, { status: 400 });
  }
}
