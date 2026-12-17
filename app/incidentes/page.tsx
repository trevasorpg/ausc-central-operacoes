
"use client";

import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "@/lib/supabase";

type Incident = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  abilities: string | null;
  handling: string | null;
  photo_url: string | null;
  latitude: number | null;
  longitude: number | null;
  on_us_map: boolean;
  status: string;
  victims_if_uncaptured: string | null;
  sheet_url: string | null;
  notion_url: string | null;
  captured: boolean;
  captured_at: string | null;
  updated_at: string;
};

type Note = {
  id: string;
  incident_id: string;
  content: string;
  created_at: string;
};

type IncidentForm = {
  code: string;
  name: string;
  description: string;
  abilities: string;
  handling: string;
  photo_url: string;
  victims_if_uncaptured: string;
  sheet_url: string;
  notion_url: string;
  status: string;
  captured: boolean;
};

const emptyForm: IncidentForm = {
  code: "",
  name: "",
  description: "",
  abilities: "",
  handling: "",
  photo_url: "",
  victims_if_uncaptured: "",
  sheet_url: "",
  notion_url: "",
  status: "RASTREAMENTO",
  captured: false
};

const inputStyle: CSSProperties = {
  width: "100%",
  padding: "12px",
  background: "#17191a",
  border: "1px solid #514a3c",
  color: "#eee5d1",
  borderRadius: 4,
  fontSize: 14,
  boxSizing: "border-box"
};

const labelStyle: CSSProperties = {
  display: "block",
  color: "#b8a77e",
  fontSize: 11,
  letterSpacing: 1,
  marginBottom: 7,
  marginTop: 14
};

const buttonStyle: CSSProperties = {
  padding: "11px 15px",
  border: "1px solid #665b45",
  background: "#28251f",
  color: "#e9d9b2",
  cursor: "pointer",
  fontSize: 11,
  letterSpacing: 1,
  borderRadius: 3
};

function describeError(error: {
  message: string;
  code?: string;
  details?: string;
}) {
  return [
    error.message,
    error.code ? `Código: ${error.code}` : "",
    error.details || ""
  ].filter(Boolean).join(" | ");
}

export default function IncidentesPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<Incident | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<IncidentForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<Incident | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);

  const loadIncidents = useCallback(async () => {
    if (!supabase) {
      setMessage("Supabase não está configurado.");
      setLoading(false);
      return;
    }

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) {
      setMessage(
        "Erro ao verificar a sessão: " + sessionError.message
      );
      setLoading(false);
      return;
    }

    if (!sessionData.session) {
      setIncidents([]);
      setMessage(
        "Nenhuma sessão autenticada foi encontrada. Entre na sua conta para visualizar os incidentes."
      );
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("incidents")
      .select("*")
      .order("updated_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar incidentes:", error);
      setIncidents([]);
      setMessage(
        "Não foi possível carregar os incidentes. " +
        describeError(error)
      );
      setLoading(false);
      return;
    }

    setIncidents((data ?? []) as Incident[]);
    setMessage("");
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setMessage("Supabase não está configurado.");
      return;
    }

    let active = true;
    const client = supabase;
    let channel: ReturnType<typeof client.channel> | null = null;

    async function initialize() {
      const { data: sessionData, error: sessionError } =
        await client.auth.getSession();

      if (!active) return;

      if (sessionError) {
        setMessage(
          "Erro ao verificar a sessão: " + sessionError.message
        );
        setLoading(false);
        return;
      }

      if (!sessionData.session) {
        setMessage(
          "Nenhuma sessão autenticada foi encontrada. Entre na sua conta para visualizar os incidentes."
        );
        setLoading(false);
        return;
      }

      const { data: role, error: roleError } =
        await client.rpc("current_user_role");

      if (!active) return;

      if (roleError) {
        console.error("Erro ao verificar o perfil:", roleError);
        setIsAdmin(false);
      } else {
        setIsAdmin(role === "admin");
      }

      const { data, error } = await client
        .from("incidents")
        .select("*")
        .order("updated_at", { ascending: false });

      if (!active) return;

      if (error) {
        console.error("Erro ao carregar incidentes:", error);
        setIncidents([]);
        setMessage(
          "Erro ao carregar os arquivos de incidentes. " +
          describeError(error)
        );
      } else {
        setIncidents((data ?? []) as Incident[]);
        setMessage("");
      }

      setLoading(false);

      channel = client
        .channel("incident-files-page")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "incidents"
          },
          () => {
            if (active) void loadIncidents();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "incident_notes"
          },
          () => {
            if (active && selected) {
              void loadNotes(selected.id);
            }
          }
        )
        .subscribe();
    }

    void initialize();

    return () => {
      active = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [loadIncidents]);

  const loadNotes = async (incidentId: string) => {
    if (!supabase) return;

    setNotesLoading(true);

    const { data, error } = await supabase
      .from("incident_notes")
      .select("*")
      .eq("incident_id", incidentId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Erro ao carregar anotações:", error);
      setMessage(
        "Erro ao carregar anotações: " + describeError(error)
      );
    } else {
      setNotes((data ?? []) as Note[]);
    }

    setNotesLoading(false);
  };

  const openDossier = (incident: Incident) => {
    setSelected(incident);
    setNewNote("");
    setNotes([]);
    void loadNotes(incident.id);
  };

  const openNewForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
    setMessage("");
  };

  const openEditForm = (incident: Incident) => {
    setEditing(incident);

    setForm({
      code: incident.code ?? "",
      name: incident.name ?? "",
      description: incident.description ?? "",
      abilities: incident.abilities ?? "",
      handling: incident.handling ?? "",
      photo_url: incident.photo_url ?? "",
      victims_if_uncaptured: incident.victims_if_uncaptured ?? "",
      sheet_url: incident.sheet_url ?? "",
      notion_url: incident.notion_url ?? "",
      status: incident.status ?? "RASTREAMENTO",
      captured: incident.captured ?? false
    });

    setSelected(null);
    setShowForm(true);
    setMessage("");
  };

  const updateForm = (
    field: keyof IncidentForm,
    value: string | boolean
  ) => {
    setForm(current => ({
      ...current,
      [field]: value
    }));
  };

  const saveIncident = async () => {
    if (!supabase || !isAdmin) return;

    if (!form.code.trim() || !form.name.trim()) {
      setMessage("Preencha o código e o nome do incidente.");
      return;
    }

    setSaving(true);
    setMessage("");

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description,
      abilities: form.abilities,
      handling: form.handling,
      photo_url: form.photo_url.trim() || null,
      victims_if_uncaptured:
        form.victims_if_uncaptured.trim() || null,
      sheet_url: form.sheet_url.trim() || null,
      notion_url: form.notion_url.trim() || null,
      status: form.status,
      captured: form.captured,
      captured_at: form.captured
        ? editing?.captured_at ?? new Date().toISOString()
        : null,
      updated_at: new Date().toISOString()
    };

    let error;

    if (editing) {
      const result = await supabase
        .from("incidents")
        .update(payload)
        .eq("id", editing.id);

      error = result.error;
    } else {
      const result = await supabase
        .from("incidents")
        .insert({
          ...payload,
          latitude: null,
          longitude: null,
          on_us_map: false
        });

      error = result.error;
    }

    setSaving(false);

    if (error) {
      console.error(error);
      setMessage(
        "Erro ao salvar: " + describeError(error)
      );
      return;
    }

    setShowForm(false);
    setEditing(null);
    setForm(emptyForm);
    setMessage("Dossiê salvo com sucesso!");
    await loadIncidents();
  };

  const toggleVisibility = async (incident: Incident) => {
    if (!supabase || !isAdmin) return;

    const { error } = await supabase
      .from("incidents")
      .update({
        on_us_map: !incident.on_us_map,
        updated_at: new Date().toISOString()
      })
      .eq("id", incident.id);

    if (error) {
      console.error(error);
      setMessage("Não foi possível alterar a visibilidade: " + describeError(error));
      return;
    }

    await loadIncidents();
  };

  const toggleCaptured = async (incident: Incident) => {
    if (!supabase || !isAdmin) return;

    const captured = !incident.captured;

    const { error } = await supabase
      .from("incidents")
      .update({
        captured,
        captured_at: captured ? new Date().toISOString() : null,
        status: captured ? "CAPTURADO" : "RASTREAMENTO",
        updated_at: new Date().toISOString()
      })
      .eq("id", incident.id);

    if (error) {
      console.error(error);
      setMessage("Não foi possível atualizar a captura: " + describeError(error));
      return;
    }

    await loadIncidents();
  };

  const addNote = async () => {
    if (!supabase || !selected || !newNote.trim()) return;

    const { error } = await supabase
      .from("incident_notes")
      .insert({
        incident_id: selected.id,
        content: newNote.trim()
      });

    if (error) {
      console.error(error);
      setMessage("Não foi possível adicionar a anotação: " + describeError(error));
      return;
    }

    setNewNote("");
    await loadNotes(selected.id);
  };

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    multiline = false
  ) => (
    <div>
      <label style={labelStyle}>{label}</label>
      {multiline ? (
        <textarea
          style={{ ...inputStyle, minHeight: 110, resize: "vertical" }}
          value={value}
          onChange={event => onChange(event.target.value)}
        />
      ) : (
        <input
          style={inputStyle}
          value={value}
          onChange={event => onChange(event.target.value)}
        />
      )}
    </div>
  );

  return (
    <section className="content-page">
      <div className="eyebrow">
        INTELLIGENCE DATABASE / CLASSIFIED
      </div>

      <h1>ARQUIVOS DE INCIDENTES</h1>

      <p className="lead">
        REGISTROS RESTRITOS — DOCUMENTAÇÃO DE AMEAÇAS E OCORRÊNCIAS
        SOB JURISDIÇÃO DA AUSC.
      </p>

      {message && (
        <div style={{
          padding: 12,
          margin: "15px 0",
          background: "#29251e",
          border: "1px solid #756343",
          color: "#e8d6aa",
          overflowWrap: "anywhere"
        }}>
          {message}
        </div>
      )}

      {isAdmin && (
        <div style={{ margin: "20px 0" }}>
          <button style={buttonStyle} onClick={openNewForm}>
            + NOVO INCIDENTE
          </button>
        </div>
      )}

      {loading ? (
        <p>CARREGANDO ARQUIVOS...</p>
      ) : incidents.length === 0 ? (
        <div className="empty-state">
          NENHUM INCIDENTE CADASTRADO.
        </div>
      ) : (
        <div className="dossier-grid">
          {incidents.map(incident => (
            <article className="dossier" key={incident.id}>
              <div className="dossier-top">
                <span>CASE FILE / {incident.code}</span>
                <span>TOP SECRET</span>
              </div>

              {incident.photo_url ? (
                <img
                  src={incident.photo_url}
                  alt={incident.name}
                  style={{
                    width: "100%",
                    height: 190,
                    objectFit: "cover",
                    margin: "12px 0"
                  }}
                />
              ) : (
                <div className="dossier-photo">
                  FOTOGRAFIA
                  <br />
                  NÃO FORNECIDA
                </div>
              )}

              <h2>{incident.name}</h2>

              <p>
                {incident.description
                  ? incident.description.slice(0, 180) +
                    (incident.description.length > 180 ? "..." : "")
                  : "DESCRIÇÃO NÃO DISPONÍVEL."}
              </p>

              <div className="dossier-bottom">
                STATUS: {incident.status}
              </div>

              {incident.captured && (
                <p style={{ color: "#8cb78b", fontSize: 11 }}>
                  AMEAÇA CAPTURADA
                </p>
              )}

              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 7,
                marginTop: 12
              }}>
                <button
                  style={buttonStyle}
                  onClick={() => openDossier(incident)}
                >
                  ABRIR DOSSIÊ
                </button>

                {isAdmin && (
                  <>
                    <button
                      style={buttonStyle}
                      onClick={() => openEditForm(incident)}
                    >
                      EDITAR
                    </button>

                    <button
                      style={buttonStyle}
                      onClick={() => void toggleVisibility(incident)}
                    >
                      {incident.on_us_map
                        ? "OCULTAR NO MAPA"
                        : "EXIBIR NO MAPA"}
                    </button>

                    <button
                      style={buttonStyle}
                      onClick={() => void toggleCaptured(incident)}
                    >
                      {incident.captured
                        ? "REABRIR CASO"
                        : "MARCAR CAPTURA"}
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {showForm && isAdmin && (
        <div style={{
          position: "fixed",
          inset: 0,
          zIndex: 1000,
          background: "rgba(0,0,0,.88)",
          overflowY: "auto",
          padding: 15
        }}>
          <div style={{
            maxWidth: 750,
            margin: "30px auto",
            padding: 22,
            background: "#202122",
            border: "1px solid #62563e",
            color: "#eee5d1"
          }}>
            <h2>
              {editing ? "EDITAR DOSSIÊ" : "NOVO INCIDENTE"}
            </h2>

            {field("CÓDIGO DO INCIDENTE", form.code,
              value => updateForm("code", value))}

            {field("NOME", form.name,
              value => updateForm("name", value))}

            {field("DESCRIÇÃO", form.description,
              value => updateForm("description", value), true)}

            {field("HABILIDADES E CAPACIDADES", form.abilities,
              value => updateForm("abilities", value), true)}

            {field("PROCEDIMENTOS DE CONTENÇÃO",
              form.handling,
              value => updateForm("handling", value), true)}

            {field("URL DA FOTOGRAFIA", form.photo_url,
              value => updateForm("photo_url", value))}

            {field("VÍTIMAS CASO NÃO SEJA CAPTURADO",
              form.victims_if_uncaptured,
              value => updateForm("victims_if_uncaptured", value))}

            {field("LINK DA FICHA",
              form.sheet_url,
              value => updateForm("sheet_url", value))}

            {field("LINK DO NOTION",
              form.notion_url,
              value => updateForm("notion_url", value))}

            <label style={labelStyle}>STATUS</label>
            <select
              style={inputStyle}
              value={form.status}
              onChange={event =>
                updateForm("status", event.target.value)
              }
            >
              <option value="RASTREAMENTO">RASTREAMENTO</option>
              <option value="CONTIDO">CONTIDO</option>
              <option value="CAPTURADO">CAPTURADO</option>
              <option value="DESCONHECIDO">DESCONHECIDO</option>
              <option value="ELIMINADO">ELIMINADO</option>
            </select>

            <label style={{
              ...labelStyle,
              display: "flex",
              alignItems: "center",
              gap: 9,
              cursor: "pointer"
            }}>
              <input
                type="checkbox"
                checked={form.captured}
                onChange={event =>
                  updateForm("captured", event.target.checked)
                }
              />
              INCIDENTE CAPTURADO
            </label>

            <div style={{
              display: "flex",
              gap: 10,
              marginTop: 25,
              flexWrap: "wrap"
            }}>
              <button
                style={buttonStyle}
                disabled={saving}
                onClick={() => void saveIncident()}
              >
                {saving ? "SALVANDO..." : "SALVAR DOSSIÊ"}
              </button>

              <button
                style={buttonStyle}
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                CANCELAR
              </button>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div style={{
          position: "fixed",
          inset: 0,
          zIndex: 1000,
          background: "rgba(0,0,0,.9)",
          overflowY: "auto",
          padding: 15
        }}>
          <div style={{
            maxWidth: 850,
            margin: "30px auto",
            padding: 22,
            background: "#202122",
            border: "1px solid #62563e",
            color: "#eee5d1"
          }}>
            <div className="eyebrow">
              CLASSIFIED CASE FILE / {selected.code}
            </div>

            <h1>{selected.name}</h1>

            {selected.photo_url && (
              <img
                src={selected.photo_url}
                alt={selected.name}
                style={{
                  width: "100%",
                  maxHeight: 350,
                  objectFit: "contain",
                  margin: "15px 0"
                }}
              />
            )}

            <h3>DESCRIÇÃO</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {selected.description || "NÃO DISPONÍVEL."}
            </p>

            <h3>HABILIDADES E CAPACIDADES</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {selected.abilities || "NÃO DISPONÍVEL."}
            </p>

            <h3>PROCEDIMENTOS DE CONTENÇÃO</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {selected.handling || "NÃO DISPONÍVEL."}
            </p>

            <h3>VÍTIMAS CASO NÃO SEJA CAPTURADO</h3>
            <p>{selected.victims_if_uncaptured || "NÃO INFORMADO."}</p>

            <h3>STATUS</h3>
            <p>{selected.status}</p>

            <div style={{
              display: "flex",
              gap: 15,
              flexWrap: "wrap",
              margin: "15px 0"
            }}>
              {selected.sheet_url && (
                <a
                  href={selected.sheet_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#d4bd85" }}
                >
                  ABRIR FICHA
                </a>
              )}

              {selected.notion_url && (
                <a
                  href={selected.notion_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#d4bd85" }}
                >
                  ABRIR NOTION
                </a>
              )}
            </div>

            <hr style={{ borderColor: "#514a3c", margin: "25px 0" }} />

            <h2>ANOTAÇÕES COLABORATIVAS</h2>

            <p style={{ color: "#aaa", fontSize: 12 }}>
              REGISTROS COMPARTILHADOS ENTRE OS AGENTES.
            </p>

            {notesLoading ? (
              <p>CARREGANDO ANOTAÇÕES...</p>
            ) : notes.length === 0 ? (
              <p>NENHUMA ANOTAÇÃO REGISTRADA.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {notes.map(note => (
                  <div
                    key={note.id}
                    style={{
                      padding: 12,
                      background: "#17191a",
                      border: "1px solid #403b32"
                    }}
                  >
                    <p style={{ whiteSpace: "pre-wrap" }}>
                      {note.content}
                    </p>
                    <small style={{ color: "#999" }}>
                      {new Date(note.created_at).toLocaleString("pt-BR")}
                    </small>
                  </div>
                ))}
              </div>
            )}

            <label style={labelStyle}>NOVA ANOTAÇÃO</label>

            <textarea
              style={{
                ...inputStyle,
                minHeight: 90,
                resize: "vertical"
              }}
              value={newNote}
              onChange={event => setNewNote(event.target.value)}
              placeholder="REGISTRE UMA OBSERVAÇÃO..."
            />

            <div style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 12
            }}>
              <button
                style={buttonStyle}
                onClick={() => void addNote()}
                disabled={!newNote.trim()}
              >
                ADICIONAR ANOTAÇÃO
              </button>

              {isAdmin && (
                <button
                  style={buttonStyle}
                  onClick={() => openEditForm(selected)}
                >
                  EDITAR DOSSIÊ
                </button>
              )}

              <button
                style={buttonStyle}
                onClick={() => setSelected(null)}
              >
                FECHAR DOSSIÊ
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
