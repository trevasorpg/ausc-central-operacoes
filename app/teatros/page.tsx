"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Theatre = {
  id: string;
  name: string;
  city: string;
  state: string;
  address: string | null;
  capacity: number | null;
  website: string | null;
  watch_status: "none" | "installed";
};

type WatchRequest = {
  id: string;
  theatre_id: string;
  status: "pending" | "approved" | "rejected";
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

type WatchCapacity = {
  installed_count: number;
  pending_count: number;
  slots_used: number;
  max_slots: number;
};

const DEFAULT_CAPACITY: WatchCapacity = {
  installed_count: 0,
  pending_count: 0,
  slots_used: 0,
  max_slots: 5
};

export default function TeatrosPage() {
  const [theatres, setTheatres] = useState<Theatre[]>([]);
  const [requests, setRequests] = useState<WatchRequest[]>([]);
  const [attacks, setAttacks] = useState<Attack[]>([]);
  const [capacity, setCapacity] = useState<WatchCapacity>(DEFAULT_CAPACITY);

  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [selectedState, setSelectedState] = useState("ALL");

  const loadData = useCallback(async () => {
    if (!supabase) {
      setNotice("Conexão com o banco de dados indisponível.");
      setLoading(false);
      return;
    }

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setNotice("Autenticação necessária para acessar a rede de vigilância.");
      setLoading(false);
      return;
    }

    setUserId(userData.user.id);

    const [
      theatreResult,
      requestResult,
      attackResult,
      capacityResult
    ] = await Promise.all([
      supabase
        .from("theatres")
        .select("*")
        .order("state")
        .order("city"),

      supabase
        .from("theatre_watch_requests")
        .select("*")
        .eq("requested_by", userData.user.id)
        .order("created_at", { ascending: false }),

      supabase
        .from("theatre_attacks")
        .select("*")
        .order("created_at", { ascending: false }),

      supabase.rpc("get_theatre_watch_capacity")
    ]);

    if (theatreResult.error) {
      setNotice("Falha ao carregar teatros: " + theatreResult.error.message);
    } else {
      setTheatres(theatreResult.data || []);
    }

    if (requestResult.error) {
      setNotice("Falha ao carregar solicitações: " + requestResult.error.message);
    } else {
      setRequests(requestResult.data || []);
    }

    if (attackResult.error) {
      setNotice("Falha ao carregar ocorrências: " + attackResult.error.message);
    } else {
      setAttacks(attackResult.data || []);
    }

    if (capacityResult.error) {
      setNotice(
        "Falha ao consultar vagas de vigilância: " +
        capacityResult.error.message
      );
    } else if (capacityResult.data) {
      setCapacity(capacityResult.data as WatchCapacity);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();

    if (!supabase) return;

    const client = supabase;

    const channel = client
      .channel("theatre-operator-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatres" },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatre_watch_requests" },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "theatre_attacks" },
        () => loadData()
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [loadData]);

  async function requestWatch(theatre: Theatre) {
    if (!supabase || !userId) return;

    setNotice("");

    const existing = requests.find(
      (request) =>
        request.theatre_id === theatre.id &&
        request.status === "pending"
    );

    if (existing) {
      setNotice(
        "Já existe uma solicitação pendente para este estabelecimento."
      );
      return;
    }

    if (theatre.watch_status === "installed") {
      setNotice("Este estabelecimento já possui vigia instalado.");
      return;
    }

    if (capacity.slots_used >= capacity.max_slots) {
      setNotice(
        "Limite de cinco vigias atingido. Aguarde a liberação de uma vaga."
      );
      return;
    }

    const { error } = await supabase.rpc(
      "request_theatre_watch",
      {
        p_theatre_id: theatre.id
      }
    );

    if (error) {
      setNotice("Não foi possível enviar a solicitação: " + error.message);
      await loadData();
      return;
    }

    setNotice("Solicitação enviada à administração da AUSC.");
    await loadData();
  }

  function getRequest(theatreId: string) {
    return requests.find(
      (request) =>
        request.theatre_id === theatreId &&
        request.status === "pending"
    );
  }

  function getTheatreName(theatreId: string) {
    return theatres.find((theatre) => theatre.id === theatreId)?.name
      || "Estabelecimento não identificado";
  }

  const visibleTheatres = theatres.filter(
    (theatre) =>
      selectedState === "ALL" || theatre.state === selectedState
  );

  const activeAttacks = attacks.filter(
    (attack) => attack.status === "active"
  );

  // Alertas somente para teatros com vigia instalado.
  const activeAlarms = attacks.filter((attack) => {
    const theatre = theatres.find(
      (item) => item.id === attack.theatre_id
    );

    return (
      attack.status === "active" &&
      attack.alarm_active &&
      theatre?.watch_status === "installed"
    );
  });

  const slotsAvailable = Math.max(
    0,
    capacity.max_slots - capacity.slots_used
  );

  return (
    <section className="content-page">
      <div className="eyebrow">FIELD SURVEILLANCE / CULTURAL VENUES</div>

      <h1>MONITORAMENTO DE TEATROS</h1>

      <p className="lead">
        REDE DE ESTABELECIMENTOS SOB OBSERVAÇÃO DA AMERICAN UNIT OF
        SUPERNATURAL CONTAINMENT.
      </p>

      {notice && (
        <div className="admin-notice" role="status">
          {notice}
        </div>
      )}

      {activeAlarms.length > 0 && (
        <article
          className="admin-card"
          style={{
            border: "1px solid #b83232",
            marginBottom: 20
          }}
        >
          <h2 style={{ color: "#e05252" }}>
            ⚠ ALERTA DE EMERGÊNCIA ATIVO
          </h2>

          {activeAlarms.map((attack) => (
            <p key={attack.id}>
              {getTheatreName(attack.theatre_id)} — ALARME ACIONADO
            </p>
          ))}

          <p>
            A administração foi notificada. Aguarde novas instruções.
          </p>
        </article>
      )}

      <div className="admin-grid">
        <article className="admin-card">
          <h2>REDE DE VIGILÂNCIA</h2>
          <p>Estabelecimentos cadastrados no sistema.</p>
          <strong>{theatres.length}</strong>
          <p>LOCAIS MONITORADOS NO CADASTRO</p>
        </article>

        <article className="admin-card">
          <h2>VIGIAS INSTALADOS</h2>
          <p>
            {capacity.installed_count} estabelecimento(s) possuem vigilância.
          </p>
        </article>

        <article className="admin-card">
          <h2>VAGAS DE VIGILÂNCIA</h2>
          <strong>
            {capacity.slots_used}/{capacity.max_slots}
          </strong>
          <p>
            {capacity.pending_count} solicitação(ões) pendente(s).
          </p>
          <p>
            {slotsAvailable > 0
              ? `${slotsAvailable} vaga(s) disponível(is).`
              : "LIMITE DE INSTALAÇÕES ATINGIDO."}
          </p>
        </article>

        <article className="admin-card">
          <h2>OCORRÊNCIAS ATIVAS</h2>
          <p>{activeAttacks.length} ataque(s) registrado(s) sem resolução.</p>
        </article>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          margin: "28px 0 18px"
        }}
      >
        <h2 style={{ margin: 0 }}>ESTABELECIMENTOS</h2>

        <select
          value={selectedState}
          onChange={(event) => setSelectedState(event.target.value)}
          style={{ maxWidth: 220 }}
        >
          <option value="ALL">TODOS OS ESTADOS</option>
          <option value="NY">NEW YORK</option>
          <option value="NJ">NEW JERSEY</option>
          <option value="PA">PENNSYLVANIA</option>
        </select>
      </div>

      {loading ? (
        <div className="empty-state">
          <h2>CARREGANDO REDE DE VIGILÂNCIA...</h2>
        </div>
      ) : visibleTheatres.length === 0 ? (
        <div className="empty-state">
          <h2>NENHUM ESTABELECIMENTO ENCONTRADO</h2>
        </div>
      ) : (
        <div className="admin-grid">
          {visibleTheatres.map((theatre) => {
            const pendingRequest = getRequest(theatre.id);

            const theatreAttacks = attacks.filter(
              (attack) => attack.theatre_id === theatre.id
            );

            const limitReached =
              capacity.slots_used >= capacity.max_slots;

            return (
              <article className="admin-card" key={theatre.id}>
                <div className="eyebrow">
                  {theatre.city.toUpperCase()} / {theatre.state}
                </div>

                <h2>{theatre.name}</h2>

                {theatre.address && <p>{theatre.address}</p>}

                {theatre.capacity && (
                  <p>
                    CAPACIDADE APROXIMADA:{" "}
                    {theatre.capacity.toLocaleString("en-US")} PESSOAS
                  </p>
                )}

                <p>
                  VIGILÂNCIA:{" "}
                  <strong>
                    {theatre.watch_status === "installed"
                      ? "VIGIA INSTALADO"
                      : "SEM VIGIA"}
                  </strong>
                </p>

                {pendingRequest && (
                  <p style={{ color: "#d7ad53" }}>
                    SOLICITAÇÃO DE VIGIA PENDENTE
                  </p>
                )}

                {theatreAttacks.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <strong>REGISTRO DE OCORRÊNCIAS</strong>

                    {theatreAttacks.slice(0, 3).map((attack) => (
                      <p key={attack.id}>
                        {attack.status === "active"
                          ? "OCORRÊNCIA ATIVA"
                          : "OCORRÊNCIA RESOLVIDA"}
                        {attack.alarm_active ? " · ALARME ATIVO" : ""}
                      </p>
                    ))}
                  </div>
                )}

                <button
                  className="primary-action"
                  style={{ marginTop: 12 }}
                  disabled={
                    theatre.watch_status === "installed" ||
                    !!pendingRequest ||
                    limitReached
                  }
                  onClick={() => requestWatch(theatre)}
                >
                  {theatre.watch_status === "installed"
                    ? "VIGIA JÁ INSTALADO"
                    : pendingRequest
                      ? "SOLICITAÇÃO ENVIADA"
                      : limitReached
                        ? "LIMITE DE 5 VIGIAS ATINGIDO"
                        : "SOLICITAR INSTALAÇÃO DE VIGIA"}
                </button>
              </article>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 35 }}>
        <div className="eyebrow">OPERATOR REQUESTS</div>
        <h2>MINHAS SOLICITAÇÕES</h2>

        {requests.length === 0 ? (
          <div className="empty-state">
            <p>NENHUMA SOLICITAÇÃO REGISTRADA.</p>
          </div>
        ) : (
          <div className="admin-grid">
            {requests.map((request) => (
              <article className="admin-card" key={request.id}>
                <h2>{getTheatreName(request.theatre_id)}</h2>

                <p>
                  SITUAÇÃO:{" "}
                  <strong>
                    {request.status === "pending"
                      ? "AGUARDANDO ANÁLISE"
                      : request.status === "approved"
                        ? "APROVADA"
                        : "REJEITADA"}
                  </strong>
                </p>

                <p>
                  DATA: {new Date(request.created_at).toLocaleString("pt-BR")}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
