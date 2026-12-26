
"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Upgrade = {
  code: string;
  name: string;
  cost_scrap: number;
  description: string;
  mechanical_effect: string;
  requirements: string;
  max_acquisitions: number;
  counts_toward_limit: boolean;
  is_preinstalled: boolean;
  category: string;
};

type Props = {
  records: Record<string, unknown>[];
  loading: boolean;
  error?: string;
  onRefresh: () => Promise<void>;
};

type FormState = {
  code: string;
  name: string;
  cost_scrap: string;
  description: string;
  mechanical_effect: string;
  requirements: string;
  max_acquisitions: string;
  counts_toward_limit: boolean;
  is_preinstalled: boolean;
  category: string;
};

const EMPTY_FORM: FormState = {
  code: "",
  name: "",
  cost_scrap: "0",
  description: "",
  mechanical_effect: "",
  requirements: "",
  max_acquisitions: "1",
  counts_toward_limit: true,
  is_preinstalled: false,
  category: "geral"
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 13px",
  color: "#eee9df",
  background: "#17191a",
  border: "1px solid rgba(229,199,123,0.25)",
  borderRadius: 4,
  outline: "none",
  fontSize: 14
};

const labelStyle: React.CSSProperties = {
  display: "block",
  marginBottom: 7,
  color: "#b8a77e",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 1
};

export default function UpgradeCatalogAdmin({
  records,
  loading,
  error,
  onRefresh
}: Props) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("todas");
  const [notice, setNotice] = useState("");

  const upgrades = useMemo(() => {
    return records
      .map((record) => record as unknown as Upgrade)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [records]);

  const categories = useMemo(() => {
    return [
      ...new Set(
        upgrades.map((item) => item.category || "geral")
      )
    ].sort();
  }, [upgrades]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return upgrades.filter((item) => {
      const matchesSearch =
        !term ||
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term) ||
        (item.description || "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "todas" ||
        (item.category || "geral") === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [upgrades, search, categoryFilter]);

  function updateField<K extends keyof FormState>(
    field: K,
    value: FormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingCode(null);
  }

  function startEditing(item: Upgrade) {
    setEditingCode(item.code);

    setForm({
      code: item.code,
      name: item.name ?? "",
      cost_scrap: String(item.cost_scrap ?? 0),
      description: item.description ?? "",
      mechanical_effect: item.mechanical_effect ?? "",
      requirements: item.requirements ?? "",
      max_acquisitions: String(item.max_acquisitions ?? 1),
      counts_toward_limit: item.counts_toward_limit ?? true,
      is_preinstalled: item.is_preinstalled ?? false,
      category: item.category ?? "geral"
    });

    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveUpgrade(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase || saving) return;

    const code = form.code.trim().toLowerCase();
    const name = form.name.trim();
    const cost = Number(form.cost_scrap);
    const maximum = Number(form.max_acquisitions);

    if (!editingCode && !/^[a-z0-9_]+$/.test(code)) {
      setNotice(
        "CÓDIGO INVÁLIDO. UTILIZE APENAS LETRAS MINÚSCULAS, NÚMEROS E UNDERLINE."
      );
      return;
    }

    if (!name) {
      setNotice("INFORME O NOME DA MELHORIA.");
      return;
    }

    if (!Number.isInteger(cost) || cost < 0) {
      setNotice("O CUSTO DEVE SER UM NÚMERO INTEIRO NÃO NEGATIVO.");
      return;
    }

    if (!Number.isInteger(maximum) || maximum < 1) {
      setNotice("A QUANTIDADE MÁXIMA DEVE SER PELO MENOS 1.");
      return;
    }

    const payload = {
      name,
      cost_scrap: cost,
      description: form.description.trim(),
      mechanical_effect: form.mechanical_effect.trim(),
      requirements: form.requirements.trim(),
      max_acquisitions: maximum,
      counts_toward_limit: form.counts_toward_limit,
      is_preinstalled: form.is_preinstalled,
      category: form.category.trim() || "geral"
    };

    setSaving(true);
    setNotice("");

    try {
      if (editingCode) {
        const { error } = await supabase
          .from("van_upgrade_catalog")
          .update(payload)
          .eq("code", editingCode);

        if (error) throw error;

        setNotice("MELHORIA ATUALIZADA COM SUCESSO.");
      } else {
        const { error } = await supabase
          .from("van_upgrade_catalog")
          .insert({
            code,
            ...payload
          });

        if (error) throw error;

        setNotice("NOVA MELHORIA CADASTRADA COM SUCESSO.");
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      console.error("Erro ao salvar melhoria:", err);

      setNotice(
        err instanceof Error
          ? `FALHA AO SALVAR: ${err.message}`
          : "NÃO FOI POSSÍVEL SALVAR A MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteUpgrade(item: Upgrade) {
    if (!supabase || saving) return;

    const confirmed = window.confirm(
      `DESEJA EXCLUIR "${item.name.toUpperCase()}" DO CATÁLOGO?\n\n` +
      "Essa operação não poderá ser desfeita."
    );

    if (!confirmed) return;

    setSaving(true);
    setNotice("");

    try {
      const [installed, requested] = await Promise.all([
        supabase
          .from("van_upgrades")
          .select("id", { count: "exact", head: true })
          .eq("upgrade_code", item.code),

        supabase
          .from("van_upgrade_requests")
          .select("id", { count: "exact", head: true })
          .eq("upgrade_code", item.code)
      ]);

      if (installed.error) throw installed.error;
      if (requested.error) throw requested.error;

      if ((installed.count ?? 0) > 0 || (requested.count ?? 0) > 0) {
        setNotice(
          "EXCLUSÃO BLOQUEADA: ESTA MELHORIA POSSUI INSTALAÇÕES OU SOLICITAÇÕES VINCULADAS."
        );
        return;
      }

      const { error } = await supabase
        .from("van_upgrade_catalog")
        .delete()
        .eq("code", item.code);

      if (error) throw error;

      if (editingCode === item.code) resetForm();

      setNotice("MELHORIA EXCLUÍDA DO CATÁLOGO.");
      await onRefresh();
    } catch (err) {
      console.error("Erro ao excluir melhoria:", err);

      setNotice(
        err instanceof Error
          ? `FALHA AO EXCLUIR: ${err.message}`
          : "NÃO FOI POSSÍVEL EXCLUIR A MELHORIA."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ marginTop: 35 }}>
      <div className="eyebrow">
        AUSC DATABASE // UPGRADE CATALOG
      </div>

      <h2>CATÁLOGO DE MELHORIAS</h2>

      <p className="lead">
        GERENCIE AS MELHORIAS DISPONÍVEIS PARA A UNIDADE.
        CADASTRE NOVOS RECURSOS, EDITE EFEITOS E CONTROLE
        OS LIMITES DE AQUISIÇÃO.
      </p>

      <div
        className="admin-grid"
        style={{ marginBottom: 25 }}
      >
        <article className="admin-card">
          <div className="eyebrow">MELHORIAS CADASTRADAS</div>
          <strong>{upgrades.length}</strong>
          <p>REGISTROS NO CATÁLOGO</p>
        </article>

        <article className="admin-card">
          <div className="eyebrow">PRÉ-INSTALADAS</div>
          <strong>
            {upgrades.filter((item) => item.is_preinstalled).length}
          </strong>
          <p>RECURSOS DE FÁBRICA</p>
        </article>

        <article className="admin-card">
          <div className="eyebrow">CONTAM NO LIMITE</div>
          <strong>
            {upgrades.filter((item) => item.counts_toward_limit).length}
          </strong>
          <p>MELHORIAS QUE OCUPAM VAGAS</p>
        </article>
      </div>

      <section
        className="admin-card"
        style={{
          padding: 22,
          marginBottom: 28,
          border: editingCode
            ? "1px solid #e5c77b"
            : "1px solid rgba(255,255,255,0.12)"
        }}
      >
        <div className="eyebrow">
          {editingCode ? "EDITING MODE" : "NEW CATALOG ENTRY"}
        </div>

        <h2 style={{ fontSize: 21, marginTop: 10 }}>
          {editingCode ? "EDITAR MELHORIA" : "CADASTRAR MELHORIA"}
        </h2>

        <form onSubmit={saveUpgrade}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 15,
              marginTop: 22
            }}
          >
            <label>
              <span style={labelStyle}>CÓDIGO IDENTIFICADOR</span>
              <input
                style={inputStyle}
                value={form.code}
                disabled={!!editingCode || saving}
                onChange={(event) =>
                  updateField("code", event.target.value)
                }
                placeholder="ex: blindagem"
                required
              />
              <small style={{ color: "#888", display: "block", marginTop: 5 }}>
                Identificador único. Não pode ser alterado depois.
              </small>
            </label>

            <label>
              <span style={labelStyle}>NOME DA MELHORIA</span>
              <input
                style={inputStyle}
                value={form.name}
                onChange={(event) =>
                  updateField("name", event.target.value)
                }
                placeholder="Nome da melhoria"
                required
              />
            </label>

            <label>
              <span style={labelStyle}>CUSTO EM SUCATAS</span>
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="1"
                value={form.cost_scrap}
                onChange={(event) =>
                  updateField("cost_scrap", event.target.value)
                }
                required
              />
            </label>

            <label>
              <span style={labelStyle}>QUANTIDADE MÁXIMA</span>
              <input
                style={inputStyle}
                type="number"
                min="1"
                step="1"
                value={form.max_acquisitions}
                onChange={(event) =>
                  updateField("max_acquisitions", event.target.value)
                }
                required
              />
            </label>

            <label>
              <span style={labelStyle}>CATEGORIA</span>
              <input
                style={inputStyle}
                value={form.category}
                onChange={(event) =>
                  updateField("category", event.target.value)
                }
                placeholder="geral"
              />
            </label>
          </div>

          <div style={{ marginTop: 17 }}>
            <label>
              <span style={labelStyle}>DESCRIÇÃO</span>
              <textarea
                style={{ ...inputStyle, minHeight: 85, resize: "vertical" }}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                placeholder="Descrição apresentada aos operadores..."
              />
            </label>
          </div>

          <div style={{ marginTop: 17 }}>
            <label>
              <span style={labelStyle}>EFEITO MECÂNICO</span>
              <textarea
                style={{ ...inputStyle, minHeight: 85, resize: "vertical" }}
                value={form.mechanical_effect}
                onChange={(event) =>
                  updateField("mechanical_effect", event.target.value)
                }
                placeholder="Explique o efeito mecânico da melhoria..."
              />
            </label>
          </div>

          <div style={{ marginTop: 17 }}>
            <label>
              <span style={labelStyle}>REQUISITOS</span>
              <textarea
                style={{ ...inputStyle, minHeight: 65, resize: "vertical" }}
                value={form.requirements}
                onChange={(event) =>
                  updateField("requirements", event.target.value)
                }
                placeholder="Requisitos para adquirir ou instalar..."
              />
            </label>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 12,
              marginTop: 20
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: 13,
                background: "rgba(255,255,255,0.035)",
                border: "1px solid rgba(255,255,255,0.08)"
              }}
            >
              <input
                type="checkbox"
                checked={form.counts_toward_limit}
                onChange={(event) =>
                  updateField("counts_toward_limit", event.target.checked)
                }
              />
              <span>
                <strong style={{ display: "block", fontSize: 12 }}>
                  CONTA NO LIMITE
                </strong>
                <small style={{ color: "#999" }}>
                  Ocupa uma das vagas de melhoria.
                </small>
              </span>
            </label>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: 13,
                background: "rgba(255,255,255,0.035)",
                border: "1px solid rgba(255,255,255,0.08)"
              }}
            >
              <input
                type="checkbox"
                checked={form.is_preinstalled}
                onChange={(event) =>
                  updateField("is_preinstalled", event.target.checked)
                }
              />
              <span>
                <strong style={{ display: "block", fontSize: 12 }}>
                  PRÉ-INSTALADA
                </strong>
                <small style={{ color: "#999" }}>
                  Melhoria já presente na Van.
                </small>
              </span>
            </label>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              marginTop: 22
            }}
          >
            <button
              className="primary-action"
              type="submit"
              disabled={saving}
              style={{ flex: "1 1 180px" }}
            >
              {saving
                ? "PROCESSANDO..."
                : editingCode
                  ? "SALVAR ALTERAÇÕES"
                  : "CADASTRAR MELHORIA"}
            </button>

            {editingCode && (
              <button
                className="primary-action"
                type="button"
                disabled={saving}
                onClick={resetForm}
                style={{
                  flex: "1 1 120px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.2)"
                }}
              >
                CANCELAR EDIÇÃO
              </button>
            )}
          </div>
        </form>
      </section>

      {notice && (
        <div
          className="admin-notice"
          style={{ marginBottom: 20, overflowWrap: "anywhere" }}
        >
          {notice}
        </div>
      )}

      {error && (
        <div className="admin-notice" style={{ marginBottom: 20 }}>
          FALHA NA LEITURA DO CATÁLOGO: {error}
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18
        }}
      >
        <div>
          <div className="eyebrow">REGISTERED UPGRADES</div>
          <h2 style={{ fontSize: 21 }}>MELHORIAS DISPONÍVEIS</h2>
        </div>

        <button
          className="primary-action"
          onClick={() => void onRefresh()}
          disabled={loading || saving}
        >
          {loading ? "CONSULTANDO..." : "ATUALIZAR CATÁLOGO"}
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
          marginBottom: 20
        }}
      >
        <input
          style={inputStyle}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Pesquisar por nome, código ou descrição..."
        />

        <select
          style={inputStyle}
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
        >
          <option value="todas">TODAS AS CATEGORIAS</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="empty-state">
          <p>CONSULTANDO CATÁLOGO...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <p>NENHUMA MELHORIA ENCONTRADA.</p>
        </div>
      ) : (
        <div className="admin-grid">
          {filtered.map((item) => (
            <article
              className="admin-card"
              key={item.code}
              style={{ padding: 20 }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 10
                }}
              >
                <div className="eyebrow">
                  {item.category || "GERAL"}
                </div>

                <span
                  style={{
                    color: item.is_preinstalled ? "#70b98b" : "#c9b77f",
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.8,
                    textAlign: "right"
                  }}
                >
                  {item.is_preinstalled ? "PRÉ-INSTALADA" : "CATÁLOGO"}
                </span>
              </div>

              <h2
                style={{
                  fontSize: 22,
                  lineHeight: 1.25,
                  margin: "13px 0"
                }}
              >
                {item.name}
              </h2>

              <small style={{ color: "#888" }}>
                CÓDIGO: {item.code}
              </small>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: 10,
                  marginTop: 17,
                  padding: "14px 0",
                  borderTop: "1px solid rgba(255,255,255,0.08)",
                  borderBottom: "1px solid rgba(255,255,255,0.08)"
                }}
              >
                <div>
                  <small style={labelStyle}>CUSTO</small>
                  <strong>{item.cost_scrap} SUCATAS</strong>
                </div>

                <div>
                  <small style={labelStyle}>LIMITE</small>
                  <strong>{item.max_acquisitions}</strong>
                </div>
              </div>

              {item.description && (
                <div style={{ marginTop: 15 }}>
                  <small style={labelStyle}>DESCRIÇÃO</small>
                  <p style={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>
                    {item.description}
                  </p>
                </div>
              )}

              {item.mechanical_effect && (
                <div style={{ marginTop: 15 }}>
                  <small style={labelStyle}>EFEITO MECÂNICO</small>
                  <p style={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>
                    {item.mechanical_effect}
                  </p>
                </div>
              )}

              {item.requirements && (
                <div style={{ marginTop: 15 }}>
                  <small style={labelStyle}>REQUISITOS</small>
                  <p style={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>
                    {item.requirements}
                  </p>
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 7,
                  marginTop: 15
                }}
              >
                <span className="eyebrow">
                  {item.counts_toward_limit
                    ? "CONTA NO LIMITE"
                    : "NÃO CONTA NO LIMITE"}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 9,
                  marginTop: 20,
                  paddingTop: 15,
                  borderTop: "1px solid rgba(255,255,255,0.08)"
                }}
              >
                <button
                  className="primary-action"
                  onClick={() => startEditing(item)}
                  disabled={saving}
                  style={{ flex: "1 1 100px" }}
                >
                  EDITAR
                </button>

                <button
                  className="primary-action"
                  onClick={() => void deleteUpgrade(item)}
                  disabled={saving}
                  style={{
                    flex: "1 1 100px",
                    background: "rgba(176,44,44,0.12)",
                    border: "1px solid #b02c2c"
                  }}
                >
                  EXCLUIR
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
