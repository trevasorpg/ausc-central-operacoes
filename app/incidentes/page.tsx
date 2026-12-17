
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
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
  victims_count: number;
  sheet_url: string | null;
  notion_url: string | null;
  captured: boolean;
  captured_at: string | null;
  updated_at: string;
};

type Note = {
  id: string;
  incident_id: string;
  user_id: string;
  content: string;
  created_at: string;
};

type IncidentPhoto = {
  id: string;
  incident_id: string;
  storage_path: string;
  created_by: string | null;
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

const BUCKET = "incident-photos";
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
];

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

function rollVictimExpression(expression: string): number | null {
  const normalized = expression.trim().toLowerCase();
  const match = normalized.match(/^(\d+)(?:d(\d+))?$/);

  if (!match) return null;

  const amount = Number(match[1]);

  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    return null;
  }

  if (!match[2]) return amount;

  const sides = Number(match[2]);

  if (!Number.isInteger(sides) || sides < 2 || sides > 1000) {
    return null;
  }

  let total = 0;

  for (let i = 0; i < amount; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }

  return total;
}

function getFileExtension(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension && /^[a-z0-9]+$/.test(extension)) {
    return extension;
  }

  if (file.type === "image/jpeg") return "jpg";
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  if (file.type === "image/gif") return "gif";

  return "jpg";
}

function validateImage(file: File) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return "Formato não permitido. Utilize JPG, PNG, WEBP ou GIF.";
  }

  if (file.size > MAX_IMAGE_SIZE) {
    return "A imagem ultrapassa o limite de 10 MB.";
  }

  return null;
}

/* COMPONENTE VISUAL DAS INFORMAÇÕES DO DOSSIÊ */

function DossierInfo({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div style={{ margin: "22px 0" }}>
      <h3
        style={{
          color: "#c9a86a",
          fontSize: 13,
          fontWeight: 800,
          letterSpacing: 1.8,
          margin: "0 0 10px",
          textTransform: "uppercase",
          borderLeft: "3px solid #a88b55",
          paddingLeft: 11
        }}
      >
        {title}
      </h3>

      <div
        style={{
          background: "#17191a",
          border: "1px solid #514a3c",
          borderRadius: 5,
          padding: "15px 17px",
          color: "#e0d9c9",
          fontSize: 14,
          lineHeight: 1.8,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          minHeight: 45,
          boxShadow: "inset 0 1px 4px rgba(0,0,0,.25)"
        }}
      >
        {children}
      </div>
    </div>
  );
}

const capturedPhotoStyle: CSSProperties = {
  filter: "grayscale(100%)",
  transition: "filter .35s ease"
};

const capturedMarkStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "#e00000",
  fontSize: "clamp(90px, 18vw, 170px)",
  fontWeight: 900,
  lineHeight: 1,
  textShadow: "0 2px 5px #000, 0 0 12px rgba(0,0,0,.9)",
  pointerEvents: "none",
  userSelect: "none"
};

function IncidentPhotoDisplay({
  src,
  alt,
  captured,
  imageStyle,
  onClick
}: {
  src: string;
  alt: string;
  captured: boolean;
  imageStyle: CSSProperties;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        cursor: onClick ? "pointer" : "default"
      }}
    >
      <img
        src={src}
        alt={alt}
        style={{
          ...imageStyle,
          ...(captured ? capturedPhotoStyle : {})
        }}
      />

      {captured && (
        <div style={capturedMarkStyle}>✕</div>
      )}
    </div>
  );
}

export default function IncidentesPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const [editing, setEditing] = useState<Incident | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<IncidentForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [primaryImageFile, setPrimaryImageFile] = useState<File | null>(null);

  const [selected, setSelected] = useState<Incident | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);
  const [deletingNote, setDeletingNote] = useState("");

  const [gallery, setGallery] = useState<IncidentPhoto[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState("");

  const [manualVictims, setManualVictims] = useState("");
  const [victimsToRemove, setVictimsToRemove] = useState("");
  const [savingVictims, setSavingVictims] = useState(false);

  const openedQueryCode = useRef<string | null>(null);
  const primaryInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const loadIncidents = useCallback(async () => {
    if (!supabase) {
      setMessage("Supabase não está configurado.");
      setLoading(false);
      return;
    }

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) {
      setMessage("Erro ao verificar a sessão: " + sessionError.message);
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
        "Não foi possível carregar os incidentes. " + describeError(error)
      );
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as Incident[];

    setIncidents(rows);

    setSelected(current => {
      if (!current) return null;
      return rows.find(item => item.id === current.id) ?? current;
    });

    setMessage("");
    setLoading(false);
  }, []);

  const loadNotes = useCallback(async (incidentId: string) => {
    if (!supabase) return;

    setNotesLoading(true);

    const { data, error } = await supabase
      .from("incident_notes")
      .select("*")
      .eq("incident_id", incidentId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Erro ao carregar anotações:", error);
      setMessage("Erro ao carregar anotações: " + describeError(error));
    } else {
      setNotes((data ?? []) as Note[]);
    }

    setNotesLoading(false);
  }, []);

  const loadGallery = useCallback(async (incidentId: string) => {
    if (!supabase) return;

    setGalleryLoading(true);

    const { data, error } = await supabase
      .from("incident_photos")
      .select("*")
      .eq("incident_id", incidentId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao carregar galeria:", error);
      setMessage("Erro ao carregar galeria: " + describeError(error));
    } else {
      setGallery((data ?? []) as IncidentPhoto[]);
    }

    setGalleryLoading(false);
  }, []);

  function getPhotoUrl(path: string) {
    if (!supabase) return "";

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(path);

    return data.publicUrl;
  }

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
        setMessage("Erro ao verificar a sessão: " + sessionError.message);
        setLoading(false);
        return;
      }

      if (!sessionData.session) {
        setCurrentUserId("");
        setIncidents([]);
        setMessage(
          "Nenhuma sessão autenticada foi encontrada. Entre na sua conta para visualizar os incidentes."
        );
        setLoading(false);
        return;
      }

      setCurrentUserId(sessionData.session.user.id);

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
          "Erro ao carregar os arquivos de incidentes. " + describeError(error)
        );
      } else {
        const rows = (data ?? []) as Incident[];
        setIncidents(rows);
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
        .subscribe();
    }

    void initialize();

    return () => {
      active = false;
      if (channel) void client.removeChannel(channel);
    };
  }, [loadIncidents]);

  useEffect(() => {
    if (!supabase || !selected?.id) return;

    const client = supabase;
    const incidentId = selected.id;

    void loadGallery(incidentId);
    void loadNotes(incidentId);

    const galleryChannel = client
      .channel(`incident-gallery-${incidentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "incident_photos",
          filter: `incident_id=eq.${incidentId}`
        },
        () => {
          void loadGallery(incidentId);
        }
      )
      .subscribe();

    const notesChannel = client
      .channel(`incident-notes-${incidentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "incident_notes",
          filter: `incident_id=eq.${incidentId}`
        },
        () => {
          void loadNotes(incidentId);
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(galleryChannel);
      void client.removeChannel(notesChannel);
    };
  }, [selected?.id, loadGallery, loadNotes]);

  const openDossier = useCallback((incident: Incident) => {
    setSelected(incident);
    setNewNote("");
    setNotes([]);
    setGallery([]);
    setManualVictims("");
    setVictimsToRemove("");
    void loadNotes(incident.id);
    void loadGallery(incident.id);
  }, [loadNotes, loadGallery]);

  useEffect(() => {
    if (!incidents.length || typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const requestedCode = params.get("incidente")?.trim().toUpperCase();

    if (!requestedCode || openedQueryCode.current === requestedCode) {
      return;
    }

    const incident = incidents.find(
      item => item.code.toUpperCase() === requestedCode
    );

    if (!incident) return;

    openedQueryCode.current = requestedCode;
    openDossier(incident);
  }, [incidents, openDossier]);

  const openNewForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setPrimaryImageFile(null);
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

    setPrimaryImageFile(null);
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

  async function uploadPrimaryImage(incidentId: string, file: File) {
    if (!supabase) throw new Error("Supabase não configurado.");

    const validationError = validateImage(file);
    if (validationError) throw new Error(validationError);

    const extension = getFileExtension(file);
    const path = `${incidentId}/principal-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(path);

    const { error: updateError } = await supabase
      .from("incidents")
      .update({
        photo_url: data.publicUrl,
        updated_at: new Date().toISOString()
      })
      .eq("id", incidentId);

    if (updateError) throw updateError;

    return data.publicUrl;
  }

  const saveIncident = async () => {
    if (!supabase || !isAdmin) return;

    if (!form.code.trim() || !form.name.trim()) {
      setMessage("Preencha o código e o nome do incidente.");
      return;
    }

    if (primaryImageFile) {
      const validationError = validateImage(primaryImageFile);

      if (validationError) {
        setMessage(validationError);
        return;
      }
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
      victims_if_uncaptured: form.victims_if_uncaptured.trim() || null,
      sheet_url: form.sheet_url.trim() || null,
      notion_url: form.notion_url.trim() || null,
      status: form.status,
      captured: form.captured,
      captured_at: form.captured
        ? editing?.captured_at ?? new Date().toISOString()
        : null,
      updated_at: new Date().toISOString()
    };

    let savedIncident: Incident | null = null;
    let saveError: {
      message: string;
      code?: string;
      details?: string;
    } | null = null;

    if (editing) {
      const result = await supabase
        .from("incidents")
        .update(payload)
        .eq("id", editing.id)
        .select("*")
        .single();

      savedIncident = result.data as Incident | null;
      saveError = result.error;
    } else {
      const result = await supabase
        .from("incidents")
        .insert({
          ...payload,
          latitude: null,
          longitude: null,
          on_us_map: false
        })
        .select("*")
        .single();

      savedIncident = result.data as Incident | null;
      saveError = result.error;
    }

    if (saveError || !savedIncident) {
      setSaving(false);
      setMessage(
        "Erro ao salvar: " +
        (saveError
          ? describeError(saveError)
          : "Registro não retornado.")
      );
      return;
    }

    if (primaryImageFile) {
      try {
        await uploadPrimaryImage(savedIncident.id, primaryImageFile);
      } catch (error) {
        const detail = error instanceof Error
          ? error.message
          : "Erro desconhecido.";

        setSaving(false);
        setMessage(
          "O dossiê foi salvo, mas houve falha no upload da fotografia: " + detail
        );
        await loadIncidents();
        return;
      }
    }

    setSaving(false);
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm);
    setPrimaryImageFile(null);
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
      setMessage(
        "Não foi possível alterar a visibilidade: " + describeError(error)
      );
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
      setMessage(
        "Não foi possível atualizar a captura: " + describeError(error)
      );
      return;
    }

    await loadIncidents();
  };

  // Registra vítimas no Incidente sem teto individual.
  // O total global é calculado no mapa somando todos os Incidentes.
  const addVictims = async (amount: number, source: string) => {
    if (!supabase || !isAdmin || !selected || savingVictims) return;

    if (!Number.isInteger(amount) || amount < 1) {
      setMessage("Informe uma quantidade válida de vítimas.");
      return;
    }

    const currentCount = Math.max(
      0,
      Number(selected.victims_count) || 0
    );

    const newCount = currentCount + amount;

    setSavingVictims(true);
    setMessage("");

    const { data, error } = await supabase
      .from("incidents")
      .update({
        victims_count: newCount,
        updated_at: new Date().toISOString()
      })
      .eq("id", selected.id)
      .select("*")
      .single();

    setSavingVictims(false);

    if (error) {
      console.error("Erro ao registrar vítimas:", error);
      setMessage(
        "Não foi possível registrar as vítimas: " + describeError(error)
      );
      return;
    }

    const updatedIncident = {
      ...selected,
      ...(data as Incident),
      victims_count: newCount
    };

    setIncidents(current => current.map(item =>
      item.id === selected.id ? updatedIncident : item
    ));

    setSelected(updatedIncident);

    setMessage(
      `${amount} vítima(s) registrada(s) ${source}. Total deste Incidente: ${newCount}.`
    );
  };

  const rollAndRegisterVictims = async () => {
    if (!selected || !isAdmin) return;

    const expression = selected.victims_if_uncaptured;

    if (!expression?.trim()) {
      setMessage("Este Incidente não possui uma regra de vítimas cadastrada.");
      return;
    }

    const result = rollVictimExpression(expression);

    if (result === null) {
      setMessage(
        "Expressão inválida. Use um número fixo, como 1, ou uma expressão de dados, como 1d20 ou 2d6."
      );
      return;
    }

    await addVictims(
      result,
      `pela rolagem de ${expression.toUpperCase()} (resultado: ${result})`
    );
  };

  const addManualVictims = async () => {
    const amount = Number(manualVictims);

    if (!manualVictims.trim() || !Number.isInteger(amount) || amount < 1) {
      setMessage("Digite uma quantidade inteira maior que zero.");
      return;
    }

    await addVictims(amount, "por registro manual");
    setManualVictims("");
  };

  // Retira uma quantidade informada pelo administrador.
  // O contador nunca poderá ficar abaixo de zero.
  const removeVictims = async () => {
    if (!supabase || !isAdmin || !selected || savingVictims) return;

    const amount = Number(victimsToRemove);

    if (
      !victimsToRemove.trim() ||
      !Number.isInteger(amount) ||
      amount < 1
    ) {
      setMessage("Digite uma quantidade inteira maior que zero.");
      return;
    }

    const currentCount = Math.max(
      0,
      Number(selected.victims_count) || 0
    );

    if (currentCount === 0) {
      setMessage(
        "Este Incidente não possui mortes registradas para retirar."
      );
      return;
    }

    const actualRemoved = Math.min(amount, currentCount);
    const newCount = currentCount - actualRemoved;

    setSavingVictims(true);
    setMessage("");

    const { data, error } = await supabase
      .from("incidents")
      .update({
        victims_count: newCount,
        updated_at: new Date().toISOString()
      })
      .eq("id", selected.id)
      .select("*")
      .single();

    setSavingVictims(false);

    if (error) {
      console.error("Erro ao retirar mortes:", error);
      setMessage(
        "Não foi possível retirar as mortes: " + describeError(error)
      );
      return;
    }

    const updatedIncident = {
      ...selected,
      ...(data as Incident),
      victims_count: newCount
    };

    setIncidents(current => current.map(item =>
      item.id === selected.id ? updatedIncident : item
    ));

    setSelected(updatedIncident);
    setVictimsToRemove("");

    setMessage(
      `${actualRemoved} morte(s) retirada(s). Total atual deste Incidente: ${newCount}.`
    );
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
      setMessage(
        "Não foi possível adicionar a anotação: " + describeError(error)
      );
      return;
    }

    setNewNote("");
    await loadNotes(selected.id);
  };

  // Jogadores podem excluir somente as próprias anotações.
  // Administradores podem excluir qualquer anotação.
  const deleteNote = async (note: Note) => {
    if (!supabase || deletingNote) return;

    const canDelete =
      isAdmin || note.user_id === currentUserId;

    if (!canDelete) {
      setMessage("Você não tem permissão para excluir esta anotação.");
      return;
    }

    const confirmed = window.confirm(
      "Deseja realmente excluir esta anotação? Esta ação não poderá ser desfeita."
    );

    if (!confirmed) return;

    setDeletingNote(note.id);
    setMessage("");

    const { error } = await supabase
      .from("incident_notes")
      .delete()
      .eq("id", note.id);

    setDeletingNote("");

    if (error) {
      console.error("Erro ao excluir anotação:", error);
      setMessage(
        "Não foi possível excluir a anotação: " + describeError(error)
      );
      return;
    }

    setNotes(current =>
      current.filter(item => item.id !== note.id)
    );

    setMessage("Anotação excluída com sucesso.");
  };

  const uploadGalleryImages = async (files: FileList | null) => {
    if (!supabase || !isAdmin || !selected || !files?.length) return;

    const selectedFiles = Array.from(files);

    for (const file of selectedFiles) {
      const validationError = validateImage(file);

      if (validationError) {
        setMessage(`${file.name}: ${validationError}`);
        return;
      }
    }

    setGalleryUploading(true);
    setMessage("");

    const { data: userData } = await supabase.auth.getUser();

    let uploadedCount = 0;
    let failedCount = 0;
    let lastError = "";

    for (const file of selectedFiles) {
      const extension = getFileExtension(file);
      const path = `${selected.id}/galeria-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          contentType: file.type,
          upsert: false
        });

      if (uploadError) {
        failedCount++;
        lastError = uploadError.message;
        continue;
      }

      const { error: insertError } = await supabase
        .from("incident_photos")
        .insert({
          incident_id: selected.id,
          storage_path: path,
          created_by: userData.user?.id
        });

      if (insertError) {
        failedCount++;
        lastError = insertError.message;

        await supabase.storage.from(BUCKET).remove([path]);
        continue;
      }

      uploadedCount++;
    }

    setGalleryUploading(false);

    if (galleryInputRef.current) {
      galleryInputRef.current.value = "";
    }

    await loadGallery(selected.id);

    if (failedCount > 0) {
      setMessage(
        `${uploadedCount} imagem(ns) enviada(s). ${failedCount} falharam. ${lastError}`
      );
    } else {
      setMessage(
        `${uploadedCount} imagem(ns) adicionada(s) à galeria de ${selected.code}.`
      );
    }
  };

  const deleteGalleryPhoto = async (photo: IncidentPhoto) => {
    if (!supabase || !isAdmin || deletingPhoto) return;

    const confirmed = window.confirm(
      "Deseja excluir permanentemente esta fotografia da galeria?"
    );

    if (!confirmed) return;

    setDeletingPhoto(photo.id);
    setMessage("");

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([photo.storage_path]);

    if (storageError) {
      setDeletingPhoto("");
      setMessage(
        "Não foi possível excluir o arquivo: " + storageError.message
      );
      return;
    }

    const { error: rowError } = await supabase
      .from("incident_photos")
      .delete()
      .eq("id", photo.id);

    setDeletingPhoto("");

    if (rowError) {
      setMessage(
        "O arquivo foi removido, mas houve falha ao remover o registro: " +
        rowError.message
      );
      await loadGallery(photo.incident_id);
      return;
    }

    setGallery(old => old.filter(item => item.id !== photo.id));
    setMessage("Fotografia removida da galeria.");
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

  const lightboxIncident = incidents.find(
    incident => incident.photo_url === lightboxUrl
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
                <IncidentPhotoDisplay
                  src={incident.photo_url}
                  alt={incident.name}
                  captured={incident.captured}
                  imageStyle={{
                    width: "100%",
                    height: 190,
                    objectFit: "cover",
                    margin: "12px 0",
                    display: "block"
                  }}
                  onClick={() => setLightboxUrl(incident.photo_url!)}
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
                      {incident.on_us_map ? "OCULTAR NO MAPA" : "EXIBIR NO MAPA"}
                    </button>

                    <button
                      style={buttonStyle}
                      onClick={() => void toggleCaptured(incident)}
                    >
                      {incident.captured ? "REABRIR CASO" : "MARCAR CAPTURA"}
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
            <h2>{editing ? "EDITAR DOSSIÊ" : "NOVO INCIDENTE"}</h2>

            {field("CÓDIGO DO INCIDENTE", form.code,
              value => updateForm("code", value))}

            {field("NOME", form.name,
              value => updateForm("name", value))}

            {field("DESCRIÇÃO", form.description,
              value => updateForm("description", value), true)}

            {field("HABILIDADES E CAPACIDADES", form.abilities,
              value => updateForm("abilities", value), true)}

            {field("PROCEDIMENTOS DE CONTENÇÃO", form.handling,
              value => updateForm("handling", value), true)}

            <label style={labelStyle}>FOTOGRAFIA PRINCIPAL — URL EXTERNA</label>
            <input
              style={inputStyle}
              value={form.photo_url}
              onChange={event => updateForm("photo_url", event.target.value)}
              placeholder="https://..."
            />

            <label style={labelStyle}>OU ENVIAR FOTOGRAFIA DO DISPOSITIVO</label>
            <input
              ref={primaryInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              style={inputStyle}
              onChange={event => {
                const file = event.target.files?.[0] ?? null;

                if (file) {
                  const validationError = validateImage(file);

                  if (validationError) {
                    setMessage(validationError);
                    event.target.value = "";
                    setPrimaryImageFile(null);
                    return;
                  }
                }

                setPrimaryImageFile(file);
              }}
            />

            <p style={{ color: "#aaa", fontSize: 11 }}>
              JPG, PNG, WEBP ou GIF. Máximo de 10 MB.
              {primaryImageFile
                ? ` Arquivo selecionado: ${primaryImageFile.name}`
                : " Se selecionar um arquivo, ele substituirá a fotografia principal ao salvar."}
            </p>

            {primaryImageFile && (
              <button
                type="button"
                style={buttonStyle}
                onClick={() => {
                  setPrimaryImageFile(null);
                  if (primaryInputRef.current) {
                    primaryInputRef.current.value = "";
                  }
                }}
              >
                REMOVER ARQUIVO SELECIONADO
              </button>
            )}

            {field("VÍTIMAS CASO NÃO SEJA CAPTURADO",
              form.victims_if_uncaptured,
              value => updateForm("victims_if_uncaptured", value))}

            {field("LINK DA FICHA", form.sheet_url,
              value => updateForm("sheet_url", value))}

            {field("LINK DO NOTION", form.notion_url,
              value => updateForm("notion_url", value))}

            <label style={labelStyle}>STATUS</label>
            <select
              style={inputStyle}
              value={form.status}
              onChange={event => updateForm("status", event.target.value)}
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
                onChange={event => updateForm("captured", event.target.checked)}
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
                  setPrimaryImageFile(null);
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
              <IncidentPhotoDisplay
                src={selected.photo_url}
                alt={selected.name}
                captured={selected.captured}
                imageStyle={{
                  width: "100%",
                  maxHeight: 350,
                  objectFit: "contain",
                  margin: "15px 0",
                  display: "block"
                }}
                onClick={() => setLightboxUrl(selected.photo_url!)}
              />
            )}

            {/* INFORMAÇÕES DO DOSSIÊ COM NOVO VISUAL */}

            <DossierInfo title="DESCRIÇÃO">
              {selected.description || "NÃO DISPONÍVEL."}
            </DossierInfo>

            <DossierInfo title="HABILIDADES E CAPACIDADES">
              {selected.abilities || "NÃO DISPONÍVEL."}
            </DossierInfo>

            <DossierInfo title="PROCEDIMENTOS DE CONTENÇÃO">
              {selected.handling || "NÃO DISPONÍVEL."}
            </DossierInfo>

            <DossierInfo title="VÍTIMAS CASO NÃO SEJA CAPTURADO">
              {selected.victims_if_uncaptured || "NÃO INFORMADO."}
            </DossierInfo>

            <hr style={{ borderColor: "#514a3c", margin: "25px 0" }} />

            <div className="eyebrow">VISUAL EVIDENCE ARCHIVE</div>
            <h2>GALERIA DE EVIDÊNCIAS</h2>

            <p style={{ color: "#aaa", fontSize: 12 }}>
              REGISTROS FOTOGRÁFICOS ASSOCIADOS A ESTE INCIDENTE.
            </p>

            {isAdmin && (
              <div style={{
                padding: 15,
                margin: "15px 0",
                background: "#17191a",
                border: "1px solid #514a3c"
              }}>
                <label style={labelStyle}>
                  ADICIONAR FOTOGRAFIAS À GALERIA
                </label>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  style={inputStyle}
                  disabled={galleryUploading}
                  onChange={event => {
                    void uploadGalleryImages(event.target.files);
                  }}
                />

                <p style={{ color: "#999", fontSize: 11 }}>
                  Você pode selecionar várias imagens de uma vez.
                  Formatos aceitos: JPG, PNG, WEBP e GIF. Máximo de 10 MB por imagem.
                </p>

                {galleryUploading && (
                  <p style={{ color: "#d4bd85", fontSize: 12 }}>
                    ENVIANDO FOTOGRAFIAS... AGUARDE.
                  </p>
                )}
              </div>
            )}

            {galleryLoading ? (
              <p>CARREGANDO GALERIA...</p>
            ) : gallery.length === 0 ? (
              <div style={{
                padding: 25,
                textAlign: "center",
                background: "#17191a",
                border: "1px dashed #514a3c",
                color: "#999"
              }}>
                NENHUMA FOTOGRAFIA REGISTRADA.
              </div>
            ) : (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(145px, 1fr))",
                gap: 12,
                margin: "18px 0"
              }}>
                {gallery.map(photo => {
                  const url = getPhotoUrl(photo.storage_path);

                  return (
                    <div
                      key={photo.id}
                      style={{
                        background: "#17191a",
                        border: "1px solid #514a3c",
                        padding: 7,
                        minWidth: 0
                      }}
                    >
                      <img
                        src={url}
                        alt={`Evidência de ${selected.name}`}
                        onClick={() => setLightboxUrl(url)}
                        style={{
                          width: "100%",
                          height: 145,
                          objectFit: "cover",
                          cursor: "pointer",
                          display: "block"
                        }}
                      />

                      <p style={{
                        color: "#999",
                        fontSize: 10,
                        margin: "8px 0",
                        overflowWrap: "anywhere"
                      }}>
                        {new Date(photo.created_at).toLocaleString("pt-BR")}
                      </p>

                      {isAdmin && (
                        <button
                          style={{
                            ...buttonStyle,
                            width: "100%",
                            padding: 8,
                            color: "#e5a09a",
                            borderColor: "#8b3838"
                          }}
                          disabled={deletingPhoto === photo.id}
                          onClick={() => void deleteGalleryPhoto(photo)}
                        >
                          {deletingPhoto === photo.id
                            ? "EXCLUINDO..."
                            : "EXCLUIR FOTO"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <hr style={{ borderColor: "#514a3c", margin: "25px 0" }} />

            <h3>VÍTIMAS REGISTRADAS NESTE INCIDENTE</h3>

            <div style={{
              margin: "12px 0",
              padding: 16,
              background: "#17191a",
              border: "1px solid #514a3c"
            }}>
              <div style={{
                fontSize: 12,
                color: "#b8a77e",
                letterSpacing: 1
              }}>
                TOTAL DESTE INCIDENTE
              </div>

              <div style={{
                fontSize: 32,
                fontWeight: "bold",
                color: "#e8d6aa",
                margin: "5px 0"
              }}>
                {Math.max(0, Number(selected.victims_count) || 0)}
              </div>

              {isAdmin && (
                <div style={{ marginTop: 18 }}>
                  <label style={labelStyle}>
                    REGISTRAR PELA REGRA DE VÍTIMAS
                  </label>

                  <p style={{
                    color: "#aaa",
                    fontSize: 12,
                    margin: "5px 0 12px"
                  }}>
                    Regra cadastrada:{" "}
                    <strong style={{ color: "#e8d6aa" }}>
                      {selected.victims_if_uncaptured || "NÃO INFORMADA"}
                    </strong>
                  </p>

                  <button
                    style={{
                      ...buttonStyle,
                      width: "100%",
                      opacity: savingVictims || !selected.victims_if_uncaptured ? 0.5 : 1
                    }}
                    disabled={
                      savingVictims ||
                      !selected.victims_if_uncaptured
                    }
                    onClick={() => void rollAndRegisterVictims()}
                  >
                    {savingVictims ? "REGISTRANDO..." : "ROLAR E REGISTRAR VÍTIMAS"}
                  </button>

                  <label style={labelStyle}>REGISTRO MANUAL</label>

                  <div style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap"
                  }}>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={manualVictims}
                      onChange={event => setManualVictims(event.target.value)}
                      placeholder="Quantidade de vítimas"
                      style={{
                        ...inputStyle,
                        flex: "1 1 150px",
                        minWidth: 0
                      }}
                    />

                    <button
                      style={{
                        ...buttonStyle,
                        opacity: savingVictims ? 0.5 : 1
                      }}
                      disabled={savingVictims}
                      onClick={() => void addManualVictims()}
                    >
                      ADICIONAR
                    </button>
                  </div>

                  <label style={labelStyle}>
                    RETIRAR MORTES REGISTRADAS
                  </label>

                  <div style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap"
                  }}>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={victimsToRemove}
                      onChange={event => setVictimsToRemove(event.target.value)}
                      placeholder="Quantidade de mortes a retirar"
                      style={{
                        ...inputStyle,
                        flex: "1 1 150px",
                        minWidth: 0
                      }}
                    />

                    <button
                      style={{
                        ...buttonStyle,
                        color: "#e5a09a",
                        borderColor: "#8b3838",
                        opacity: savingVictims ? 0.5 : 1
                      }}
                      disabled={savingVictims}
                      onClick={() => void removeVictims()}
                    >
                      {savingVictims ? "ATUALIZANDO..." : "RETIRAR MORTES"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <DossierInfo title="STATUS">
              {selected.status}
            </DossierInfo>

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
                {notes.map(note => {
                  const canDeleteNote =
                    isAdmin || note.user_id === currentUserId;

                  return (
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

                      {canDeleteNote && (
                        <div style={{ marginTop: 10 }}>
                          <button
                            style={{
                              ...buttonStyle,
                              color: "#e5a09a",
                              borderColor: "#8b3838",
                              padding: "8px 11px",
                              opacity: deletingNote === note.id ? 0.5 : 1
                            }}
                            disabled={deletingNote !== "" || deletingNote === note.id}
                            onClick={() => void deleteNote(note)}
                          >
                            {deletingNote === note.id
                              ? "EXCLUINDO..."
                              : "EXCLUIR ANOTAÇÃO"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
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

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl("")}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 2000,
            background: "rgba(0,0,0,.95)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            cursor: "zoom-out"
          }}
        >
          <button
            style={{
              ...buttonStyle,
              position: "absolute",
              top: 20,
              right: 20,
              zIndex: 2
            }}
            onClick={() => setLightboxUrl("")}
          >
            FECHAR ✕
          </button>

          <div
            onClick={event => event.stopPropagation()}
            style={{
              position: "relative",
              maxWidth: "100%",
              maxHeight: "90vh"
            }}
          >
            <img
              src={lightboxUrl}
              alt="Fotografia ampliada"
              style={{
                maxWidth: "100%",
                maxHeight: "90vh",
                objectFit: "contain",
                cursor: "default",
                ...(lightboxIncident?.captured ? capturedPhotoStyle : {})
              }}
            />

            {lightboxIncident?.captured && (
              <div style={capturedMarkStyle}>✕</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
