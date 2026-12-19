"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Theatre = {
  id: string;
  name: string;
  city: string;
  state: string;
  watch_status: string;
  latitude: number | null;
  longitude: number | null;
};

type WatchRequest = {
  id: string;
  theatre_id: string;
  requested_by: string;
  status: string;
  created_at: string;
};

type Attack = {
  id: string;
  theatre_id: string;
  description: string | null;
  status: "active" | "resolved";
  alarm_active: boolean;
  created_at: string;
};

type Incident = {
  id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
};

const TRAGEDY_THEATRE_D12 = [
  "Academy of Music",
  "Beacon Theatre",
  "David Geffen Hall",
  "David H. Koch Theater",
  "Kings Theatre",
  "Metropolitan Opera House",
  "New Jersey Performing Arts Center - Prudential Hall",
  "Newark Symphony Hall",
  "Radio City Music Hall",
  "The Met Philadelphia",
  "The Theater at Madison Square Garden",
  "United Palace"
];

export default function AdminPage() {
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [deaths, setDeaths] = useState("0");
  const [notice, setNotice] = useState("");

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selected, setSelected] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");

  const [theatres, setTheatres] = useState<Theatre[]>([]);
  const [requests, setRequests] = useState<WatchRequest[]>([]);
  const [attacks, setAttacks] = useState<Attack[]>([]);
  const [deletingAttack, setDeletingAttack] = useState("");

  const [newAttackTheatre, setNewAttackTheatre] = useState("");
  const [newAttackDescription, setNewAttackDescription] = useState("");

  const [d12Result, setD12Result] = useState<number | null>(null);
  const [rollingD12, setRollingD12] = useState(false);

  const loadTheatreData = useCallback(async () => {
    if (!supabase) return;

    const [theatreResult, requestResult, attackResult] =
      await Promise.all([
        supabase.from("theatres").select("*").order("name"),
        supabase
          .from("theatre_watch_requests")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("theatre_attacks")
          .select("*")
          .order("created_at", { ascending: false })
      ]);

    if (!theatreResult.error) {
      setTheatres(theatreResult.data || []);
    }

    if (!requestResult.error) {
      setRequests(requestResult.data || []);
    }

    if (!attackResult.error) {
      setAttacks(attackResult.data || []);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setNotice("Supabase ainda não configurado.");
      return;
    }

    const client = supabase;

    async function initialize() {
      const { data: userData } = await client.auth.getUser();

      if (!userData.user) {
        router.replace("/login");
        return;
      }

      const { data: profile } = await client
        .from("profiles")
        .select("role")
        .eq("id", userData.user.id)
        .single();

      if (profile?.role !== "admin") {
        router.replace("/mapa");
        return;
      }

      setReady(true);

      const { data: operation } = await client
        .from("operation_state")
        .select("current_deaths")
        .eq("id", 1)
        .single();

      if (operation) {
        setDeaths(String(operation.current_deaths));
      }

      const { data: rows } = await client
        .from("incidents")
        .select("id,code,name,latitude,longitude")
        .order("code");

      setIncidents(rows || []);

      await loadTheatreData();
    }

    initialize();

    const channel = client
      .channel("admin-theatre-management")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatres" },
        () => loadTheatreData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatre_watch_requests" },
        () => loadTheatreData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatre_attacks" },
        () => loadTheatreData()
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [router, loadTheatreData]);

  function theatreName(theatreId: string) {
    return theatres.find((theatre) => theatre.id === theatreId)?.name
      || "Estabelecimento não identificado";
  }

  async function saveDeaths() {
    if (!supabase) return;

    const number = Number(deaths);

    if (!Number.isInteger(number) || number < 0 || number > 100) {
      setNotice("Informe um número inteiro entre 0 e 100.");
      return;
    }

    const { data: userData } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("operation_state")
      .update({
        current_deaths: number,
        updated_at: new Date().toISOString(),
        updated_by: userData.user?.id
      })
      .eq("id", 1);

    setNotice(
      error
        ? "Falha ao salvar: " + error.message
        : "Contador atualizado para todos os operadores."
    );

    if (!error) {
      await supabase.from("admin_audit_log").insert({
        actor_id: userData.user?.id,
        action: "UPDATE_DEATH_COUNTER",
        entity_type: "operation_state",
        entity_id: "1",
        after_data: { current_deaths: number }
      });
    }
  }

  async function savePosition() {
    if (!supabase || !selected) return;

    const latitude = Number(lat);
    const longitude = Number(lon);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < 24 ||
      latitude > 50 ||
      longitude < -125 ||
      longitude > -66
    ) {
      setNotice("Coordenadas fora da área continental dos EUA.");
      return;
    }

    const row = incidents.find((incident) => incident.id === selected);

    const { data: userData } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("incidents")
      .update({
        latitude,
        longitude,
        updated_at: new Date().toISOString()
      })
      .eq("id", selected);

    if (!error) {
      await supabase.from("incident_movements").insert({
        incident_id: selected,
        latitude,
        longitude,
        recorded_by: userData.user?.id,
        note: "Movimentação administrativa"
      });

      await supabase.from("admin_audit_log").insert({
        actor_id: userData.user?.id,
        action: "MOVE_INCIDENT",
        entity_type: "incident",
        entity_id: selected,
        before_data: {
          latitude: row?.latitude,
          longitude: row?.longitude
        },
        after_data: { latitude, longitude }
      });

      setIncidents((old) =>
        old.map((incident) =>
          incident.id === selected
            ? { ...incident, latitude, longitude }
            : incident
        )
      );

      setNotice("Posição salva e histórico registrado.");
    } else {
      setNotice("Falha ao salvar: " + error.message);
    }
  }

  async function reviewRequest(
    request: WatchRequest,
    approved: boolean
  ) {
    if (!supabase) return;

    const { data: userData } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("theatre_watch_requests")
      .update({
        status: approved ? "approved" : "rejected",
        reviewed_by: userData.user?.id,
        reviewed_at: new Date().toISOString()
      })
      .eq("id", request.id)
      .eq("status", "pending");

    if (error) {
      setNotice("Não foi possível analisar a solicitação: " + error.message);
      return;
    }

    if (approved) {
      const { error: theatreError } = await supabase
        .from("theatres")
        .update({
          watch_status: "installed",
          updated_at: new Date().toISOString()
        })
        .eq("id", request.theatre_id);

      if (theatreError) {
        setNotice(
          "Solicitação aprovada, mas houve falha ao atualizar o teatro: " +
          theatreError.message
        );
        await loadTheatreData();
        return;
      }
    }

    setNotice(
      approved
        ? "Solicitação aprovada. Vigia marcado como instalado."
        : "Solicitação rejeitada."
    );

    await loadTheatreData();
  }

  async function registerAttackForTheatre(
    theatreId: string,
    description: string | null,
    source: "manual" | "d12"
  ) {
    if (!supabase) return false;

    const { data: theatre, error: theatreError } = await supabase
      .from("theatres")
      .select("id,name,latitude,longitude")
      .eq("id", theatreId)
      .single();

    if (theatreError || !theatre) {
      setNotice("Não foi possível localizar o teatro selecionado.");
      return false;
    }

    if (
      theatre.latitude === null ||
      theatre.longitude === null
    ) {
      setNotice(
        `O teatro ${theatre.name} ainda não possui coordenadas cadastradas. O ataque não foi registrado.`
      );
      return false;
    }

    const { data: incident333, error: incidentLookupError } =
      await supabase
        .from("incidents")
        .select("id,latitude,longitude")
        .eq("code", "INC-333")
        .maybeSingle();

    if (incidentLookupError || !incident333) {
      setNotice(
        "Não foi possível localizar a ficha da INC-333. " +
        (incidentLookupError?.message || "")
      );
      return false;
    }

    const { data: userData } = await supabase.auth.getUser();

    const { error: attackError } = await supabase
      .from("theatre_attacks")
      .insert({
        theatre_id: theatreId,
        registered_by: userData.user?.id,
        description,
        status: "active",
        alarm_active: false
      });

    if (attackError) {
      setNotice("Falha ao registrar ataque: " + attackError.message);
      return false;
    }

    const { error: revealError } = await supabase
      .from("incidents")
      .update({
        on_us_map: true,
        latitude: theatre.latitude,
        longitude: theatre.longitude,
        updated_at: new Date().toISOString()
      })
      .eq("id", incident333.id);

    if (revealError) {
      setNotice(
        "A invasão foi registrada, mas houve falha ao posicionar a INC-333: " +
        revealError.message
      );
      await loadTheatreData();
      return false;
    }

    setIncidents((old) =>
      old.map((incident) =>
        incident.id === incident333.id
          ? {
              ...incident,
              latitude: theatre.latitude,
              longitude: theatre.longitude
            }
          : incident
      )
    );

    if (source === "manual") {
      setNewAttackTheatre("");
      setNewAttackDescription("");
    }

    setNotice(
      `Invasão registrada em ${theatre.name}. INC-333 posicionada no teatro para todos os operadores. O alarme ainda não foi acionado.`
    );

    await loadTheatreData();
    return true;
  }

  async function registerAttack() {
    if (!newAttackTheatre) {
      setNotice("Selecione o teatro da ocorrência.");
      return;
    }

    await registerAttackForTheatre(
      newAttackTheatre,
      newAttackDescription.trim() || null,
      "manual"
    );
  }

  async function rollTragedyD12() {
    if (!supabase || rollingD12) return;

    setRollingD12(true);
    setD12Result(null);
    setNotice("");

    const result = Math.floor(Math.random() * 12) + 1;
    setD12Result(result);

    const mappedTheatreName = TRAGEDY_THEATRE_D12[result - 1];

    const theatre = theatres.find(
      (item) => item.name.trim() === mappedTheatreName
    );

    if (!theatre) {
      setNotice(
        `O d12 resultou em ${result}: ${mappedTheatreName}. Porém, esse teatro não foi encontrado no cadastro do Supabase. Nenhum ataque foi registrado. Confira se o nome está exatamente igual ao cadastrado.`
      );
      setRollingD12(false);
      return;
    }

    await registerAttackForTheatre(
      theatre.id,
      `Ataque de Tragédia — sorteio automático 1d12: resultado ${result}.`,
      "d12"
    );

    setRollingD12(false);
  }

  async function activateAlarm(attack: Attack) {
    if (!supabase || attack.status !== "active") return;

    const { error } = await supabase
      .from("theatre_attacks")
      .update({
        alarm_active: true,
        alarm_started_at: new Date().toISOString(),
        alarm_silenced_at: null
      })
      .eq("id", attack.id);

    if (error) {
      setNotice("Falha ao acionar alarme: " + error.message);
      return;
    }

    setNotice(
      "ALARME ACIONADO. O alerta foi publicado para os operadores conectados."
    );

    await loadTheatreData();
  }

  async function silenceAlarm(attack: Attack) {
    if (!supabase) return;

    const { error } = await supabase
      .from("theatre_attacks")
      .update({
        alarm_active: false,
        alarm_silenced_at: new Date().toISOString()
      })
      .eq("id", attack.id);

    if (error) {
      setNotice("Falha ao silenciar alarme: " + error.message);
      return;
    }

    setNotice("Alarme silenciado.");
    await loadTheatreData();
  }

  async function resolveAttack(attack: Attack) {
    if (!supabase) return;

    const { error } = await supabase
      .from("theatre_attacks")
      .update({
        status: "resolved",
        alarm_active: false,
        alarm_silenced_at: new Date().toISOString(),
        resolved_at: new Date().toISOString()
      })
      .eq("id", attack.id);

    if (error) {
      setNotice("Falha ao resolver ocorrência: " + error.message);
      return;
    }

    setNotice("Ocorrência marcada como resolvida e alarme desativado.");
    await loadTheatreData();
  }

  // EXCLUIR REGISTRO DE ATAQUE
  async function deleteAttack(attack: Attack) {
    if (!supabase || deletingAttack) return;

    const confirmed = window.confirm(
      `Tem certeza de que deseja EXCLUIR PERMANENTEMENTE o registro de ataque em ${theatreName(attack.theatre_id)}?\n\nEsta ação não poderá ser desfeita.`
    );

    if (!confirmed) return;

    setDeletingAttack(attack.id);
    setNotice("");

    const { error } = await supabase
      .from("theatre_attacks")
      .delete()
      .eq("id", attack.id);

    setDeletingAttack("");

    if (error) {
      setNotice("Falha ao excluir registro: " + error.message);
      return;
    }

    setAttacks((old) =>
      old.filter((item) => item.id !== attack.id)
    );

    setNotice(
      "Registro de ataque excluído permanentemente. O dossiê e a posição da INC-333 foram preservados."
    );

    await loadTheatreData();
  }

  if (!ready) {
    return (
      <section className="content-page">
        <div className="eyebrow">ADMINISTRATIVE CONSOLE</div>
        <h1>PAINEL ADMINISTRATIVO</h1>
        <p className="lead">
          {notice || "VERIFICANDO CREDENCIAIS..."}
        </p>
      </section>
    );
  }

  const pendingRequests = requests.filter(
    (request) => request.status === "pending"
  );

  const activeAttacks = attacks.filter(
    (attack) => attack.status === "active"
  );

  return (
    <section className="content-page">
      <div className="eyebrow">COMMAND & CONTROL / ADMIN ONLY</div>

      <h1>PAINEL ADMINISTRATIVO</h1>

      <p className="lead">
        ALTERAÇÕES REGISTRADAS · PERMISSÃO DE MESTRE
      </p>

      {notice && (
        <div className="admin-notice" role="status">
          {notice}
        </div>
      )}

      {/* CONTADOR DE MORTES */}
      <div className="admin-grid">
        <article className="admin-card">
          <h2>CONTADOR GLOBAL DE MORTES</h2>
          <p>Valor compartilhado entre todos os operadores. Limite: 100.</p>

          <input
            type="number"
            min="0"
            max="100"
            value={deaths}
            onChange={(event) => setDeaths(event.target.value)}
          />

          <button className="primary-action" onClick={saveDeaths}>
            SALVAR CONTADOR
          </button>
        </article>

        {/* MOVIMENTAÇÃO DE INCIDENTES */}
        <article className="admin-card">
          <h2>MOVIMENTAÇÃO DE INCIDENTES</h2>

          <p>
            Atualize a posição por coordenadas geográficas.
            A movimentação será sincronizada e registrada.
          </p>

          <select
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);

              const incident = incidents.find(
                (item) => item.id === event.target.value
              );

              if (incident) {
                setLat(
                  incident.latitude === null
                    ? ""
                    : String(incident.latitude)
                );

                setLon(
                  incident.longitude === null
                    ? ""
                    : String(incident.longitude)
                );
              }
            }}
          >
            <option value="">Selecione um incidente</option>

            {incidents.map((incident) => (
              <option key={incident.id} value={incident.id}>
                {incident.code} — {incident.name}
              </option>
            ))}
          </select>

          <div className="coordinate-row">
            <label>
              LATITUDE
              <input
                value={lat}
                onChange={(event) => setLat(event.target.value)}
                placeholder="39.5"
              />
            </label>

            <label>
              LONGITUDE
              <input
                value={lon}
                onChange={(event) => setLon(event.target.value)}
                placeholder="-98.35"
              />
            </label>
          </div>

          <button
            className="primary-action"
            onClick={savePosition}
            disabled={!selected}
          >
            SALVAR POSIÇÃO
          </button>
        </article>
      </div>

      {/* ADMINISTRAÇÃO DOS TEATROS */}
      <div style={{ marginTop: 40 }}>
        <div className="eyebrow">FIELD SURVEILLANCE MANAGEMENT</div>
        <h2>ADMINISTRAÇÃO DE TEATROS</h2>

        <p className="lead">
          CONTROLE DE VIGIAS, SOLICITAÇÕES E OCORRÊNCIAS.
        </p>

        <div className="admin-grid">
          <article className="admin-card">
            <h2>ESTABELECIMENTOS CADASTRADOS</h2>
            <strong>{theatres.length}</strong>
            <p>TEATROS NA REDE</p>
          </article>

          <article className="admin-card">
            <h2>SOLICITAÇÕES PENDENTES</h2>
            <strong>{pendingRequests.length}</strong>
            <p>AGUARDANDO ANÁLISE ADMINISTRATIVA</p>
          </article>

          <article className="admin-card">
            <h2>OCORRÊNCIAS ATIVAS</h2>
            <strong>{activeAttacks.length}</strong>
            <p>ATAQUES REGISTRADOS E NÃO RESOLVIDOS</p>
          </article>
        </div>
      </div>

      {/* SOLICITAÇÕES */}
      <div style={{ marginTop: 30 }}>
        <h2>SOLICITAÇÕES DE INSTALAÇÃO DE VIGIAS</h2>

        {pendingRequests.length === 0 ? (
          <div className="empty-state">
            <p>NENHUMA SOLICITAÇÃO PENDENTE.</p>
          </div>
        ) : (
          <div className="admin-grid">
            {pendingRequests.map((request) => (
              <article className="admin-card" key={request.id}>
                <h2>{theatreName(request.theatre_id)}</h2>

                <p>
                  RECEBIDA EM:{" "}
                  {new Date(request.created_at).toLocaleString("pt-BR")}
                </p>

                <p>STATUS: AGUARDANDO ANÁLISE</p>

                <button
                  className="primary-action"
                  onClick={() => reviewRequest(request, true)}
                >
                  APROVAR E INSTALAR VIGIA
                </button>

                <button
                  className="primary-action"
                  style={{ marginTop: 8 }}
                  onClick={() => reviewRequest(request, false)}
                >
                  REJEITAR SOLICITAÇÃO
                </button>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* REGISTRO DE ATAQUES */}
      <div style={{ marginTop: 35 }}>
        <div className="eyebrow">INCIDENT RESPONSE</div>
        <h2>REGISTRAR ATAQUE A ESTABELECIMENTO</h2>

        <article className="admin-card">
          <p>
            O registro de uma invasão posiciona automaticamente a INC-333
            no teatro selecionado. O alarme continua sendo acionado
            manualmente pela administração.
          </p>

          <div style={{ marginBottom: 24, paddingBottom: 20, borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
            <h3>ATAQUE DE TRAGÉDIA — SORTEIO 1d12</h3>
            <p>
              Role 1d12 para determinar automaticamente qual estabelecimento
              será atacado. O sistema registra a ocorrência e posiciona a
              INC-333 no local sorteado. O alarme não será acionado
              automaticamente.
            </p>

            <button
              className="primary-action"
              onClick={rollTragedyD12}
              disabled={rollingD12}
            >
              {rollingD12 ? "SORTEANDO..." : "ROLAR 1d12"}
            </button>

            {d12Result !== null && (
              <div style={{ marginTop: 16 }}>
                <p>
                  RESULTADO DO D12: <strong>{d12Result}</strong>
                </p>
                <p>
                  ESTABELECIMENTO SORTEADO:{" "}
                  <strong>{TRAGEDY_THEATRE_D12[d12Result - 1]}</strong>
                </p>
              </div>
            )}
          </div>

          <h3>REGISTRO MANUAL / ALTERNATIVO</h3>
          <p>
            Utilize esta opção caso precise registrar uma ocorrência em um
            estabelecimento específico, sem realizar o sorteio.
          </p>

          <label>
            ESTABELECIMENTO
            <select
              value={newAttackTheatre}
              onChange={(event) =>
                setNewAttackTheatre(event.target.value)
              }
            >
              <option value="">Selecione o teatro</option>

              {theatres.map((theatre) => (
                <option key={theatre.id} value={theatre.id}>
                  {theatre.name} — {theatre.city}, {theatre.state}
                </option>
              ))}
            </select>
          </label>

          <label>
            DESCRIÇÃO DA OCORRÊNCIA
            <textarea
              value={newAttackDescription}
              onChange={(event) =>
                setNewAttackDescription(event.target.value)
              }
              placeholder="Descrição do ataque, informações recebidas e observações..."
              rows={4}
            />
          </label>

          <button
            className="primary-action"
            onClick={registerAttack}
            disabled={!newAttackTheatre}
          >
            REGISTRAR ATAQUE
          </button>
        </article>
      </div>

      {/* CONTROLE DE ALARMES */}
      <div style={{ marginTop: 35 }}>
        <div className="eyebrow">EMERGENCY ALERT CONTROL</div>
        <h2>CONTROLE DE ALARMES E OCORRÊNCIAS</h2>

        {attacks.length === 0 ? (
          <div className="empty-state">
            <p>NENHUMA OCORRÊNCIA REGISTRADA.</p>
          </div>
        ) : (
          <div className="admin-grid">
            {attacks.map((attack) => (
              <article
                className="admin-card"
                key={attack.id}
                style={{
                  border: attack.alarm_active
                    ? "1px solid #b83232"
                    : undefined
                }}
              >
                <div className="eyebrow">
                  {attack.status === "active"
                    ? "OCORRÊNCIA ATIVA"
                    : "OCORRÊNCIA RESOLVIDA"}
                </div>

                <h2>{theatreName(attack.theatre_id)}</h2>

                <p>
                  {attack.description || "SEM DESCRIÇÃO REGISTRADA."}
                </p>

                <p>
                  REGISTRADO EM:{" "}
                  {new Date(attack.created_at).toLocaleString("pt-BR")}
                </p>

                <p>
                  ALARME:{" "}
                  <strong>
                    {attack.alarm_active ? "ATIVO" : "SILENCIADO / INATIVO"}
                  </strong>
                </p>

                {attack.status === "active" && (
                  <>
                    {!attack.alarm_active ? (
                      <button
                        className="primary-action"
                        onClick={() => activateAlarm(attack)}
                      >
                        ACIONAR ALARME
                      </button>
                    ) : (
                      <button
                        className="primary-action"
                        onClick={() => silenceAlarm(attack)}
                      >
                        SILENCIAR ALARME
                      </button>
                    )}

                    <button
                      className="primary-action"
                      style={{ marginTop: 8 }}
                      onClick={() => resolveAttack(attack)}
                    >
                      MARCAR OCORRÊNCIA COMO RESOLVIDA
                    </button>
                  </>
                )}

                <button
                  className="primary-action"
                  style={{
                    marginTop: 8,
                    background: "#8b2525",
                    borderColor: "#b83232"
                  }}
                  onClick={() => deleteAttack(attack)}
                  disabled={deletingAttack === attack.id || deletingAttack !== ""}
                >
                  {deletingAttack === attack.id
                    ? "EXCLUINDO..."
                    : "EXCLUIR REGISTRO"}
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
