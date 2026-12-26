/* SUBSTITUA A FUNÇÃO UpgradeCatalog ATUAL POR ESTE BLOCO.
   Os tipos Upgrade, InstalledUpgrade e UpgradeRequest já existem no arquivo.
*/
function UpgradeCatalog({
  catalog,
  installed,
  requests,
  role,
  onNotice,
  onSubmitted
}: {
  catalog: VanRow[];
  installed: VanRow[];
  requests: VanRow[];
  role: string | null;
  onNotice: (message: string) => void;
  onSubmitted: (code: string) => void;
}) {
  const [requestNote, setRequestNote] = useState("");
  const [submitting, setSubmitting] = useState<string | null>(null);

  const admin = role === "admin";
  const operator = role === "operator";
  const catalogItems = catalog as Upgrade[];
  const installedItems = installed as InstalledUpgrade[];
  const requestItems = requests as UpgradeRequest[];

  const weaponCodes = [
    "weapon_metralhadora", "weapon_m134", "weapon_missile_launcher",
    "weapon_spiked_armor", "weapon_flamethrower", "weapon_snowplow"
  ];
  const mainWeaponCodes = [
    "weapon_metralhadora", "weapon_m134", "weapon_missile_launcher",
    "weapon_flamethrower", "weapon_snowplow"
  ];

  const installedQuantity = (code: string) => installedItems
    .filter((item) => item.upgrade_code === code)
    .reduce((total, item) => total + numberValue(item.quantity, 1), 0);

  const acquiredCount = catalogItems.reduce((total, item) => {
    if (!item.counts_toward_limit || item.is_preinstalled) return total;
    return total + installedQuantity(String(item.code ?? ""));
  }, 0);

  const hasArmed = installedQuantity("armed") > 0;
  const installedMainWeapon = mainWeaponCodes.find((code) => installedQuantity(code) > 0);
  const pendingFor = (code: string) => requestItems.some(
    (request) => request.upgrade_code === code && request.status === "pending"
  );
  const pendingMainWeapon = requestItems.some(
    (request) => mainWeaponCodes.includes(String(request.upgrade_code)) && request.status === "pending"
  );

  async function requestUpgrade(upgrade: Upgrade) {
    const code = String(upgrade.code ?? "");
    if (!code || !supabase) {
      onNotice("NÃO FOI POSSÍVEL ENVIAR A SOLICITAÇÃO.");
      return;
    }
    if (!operator) {
      onNotice("APENAS JOGADORES PODEM ENVIAR SOLICITAÇÕES.");
      return;
    }
    if (upgrade.is_preinstalled) {
      onNotice("ESTA MELHORIA JÁ FAZ PARTE DA VAN.");
      return;
    }
    if (pendingFor(code)) {
      onNotice("JÁ EXISTE UMA SOLICITAÇÃO PENDENTE PARA ESTA MELHORIA.");
      return;
    }

    const isWeapon = weaponCodes.includes(code);
    const isMainWeapon = mainWeaponCodes.includes(code);
    if (isWeapon && !hasArmed) {
      onNotice("É NECESSÁRIO INSTALAR ARMADO ANTES DE SOLICITAR UM ARMAMENTO.");
      return;
    }
    if (isMainWeapon && pendingMainWeapon) {
      onNotice("JÁ EXISTE UMA SOLICITAÇÃO DE ARMA PRINCIPAL PENDENTE.");
      return;
    }

    const acquired = installedQuantity(code);
    const maximum = numberValue(upgrade.max_acquisitions, 1);
    if (acquired >= maximum) {
      onNotice("LIMITE DE AQUISIÇÕES DESTA MELHORIA ATINGIDO.");
      return;
    }
    if (upgrade.counts_toward_limit && !upgrade.is_preinstalled && acquiredCount >= 5) {
      onNotice("A VAN JÁ POSSUI CINCO MELHORIAS ADICIONAIS.");
      return;
    }

    setSubmitting(code);
    onNotice("");
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("SUA SESSÃO NÃO FOI CONFIRMADA.");

      const note = [
        requestNote.trim(),
        isMainWeapon && installedMainWeapon
          ? `SOLICITAÇÃO DE TROCA: remover ${installedMainWeapon} antes de instalar ${code}.`
          : ""
      ].filter(Boolean).join(" | ");

      const { error } = await supabase.from("van_upgrade_requests").insert({
        upgrade_code: code,
        requested_by: user.id,
        status: "pending",
        request_note: note
      });
      if (error) throw error;

      onSubmitted(code);
      setRequestNote("");
      onNotice(
        isMainWeapon && installedMainWeapon
          ? `SOLICITAÇÃO DE TROCA PARA "${upgrade.name}" ENVIADA. O ADMINISTRADOR PRECISARÁ REMOVER A ARMA ATUAL ANTES DE APROVAR.`
          : `SOLICITAÇÃO DE "${upgrade.name}" ENVIADA COM SUCESSO.`
      );
    } catch (error: unknown) {
      console.error("[AUSC] Erro ao solicitar melhoria:", error);
      onNotice(error instanceof Error
        ? `NÃO FOI POSSÍVEL ENVIAR A SOLICITAÇÃO: ${error.message}`
        : "OCORREU UM ERRO AO ENVIAR A SOLICITAÇÃO.");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className={styles.panelContent}>
      <div className={styles.upgradeCapacity}>
        <div className={styles.upgradeCapacityHeader}>
          <div>
            <span className={styles.cardEyebrow}>CAPACIDADE DE MELHORIAS</span>
            <strong>{acquiredCount} <small>/ 5</small></strong>
          </div>
          <span className={styles.capacityCaption}>MELHORIAS ADICIONAIS INSTALADAS</span>
        </div>
        <div className={styles.capacityTrack}>
          <i style={{ width: `${Math.min(100, (acquiredCount / 5) * 100)}%` }} />
        </div>
        <p>Computador, Frigobar, Bancos Reclináveis e armamentos não ocupam espaços do limite. Armado ocupa 1 espaço.</p>
      </div>

      {!admin && (
        <div className={styles.requestNoteField}>
          <label htmlFor="upgrade-request-note">OBSERVAÇÃO DA SOLICITAÇÃO · OPCIONAL</label>
          <textarea
            id="upgrade-request-note"
            value={requestNote}
            onChange={(event) => setRequestNote(event.target.value)}
            maxLength={500}
            placeholder="Explique por que esta melhoria é necessária..."
            rows={3}
          />
        </div>
      )}

      {catalogItems.length === 0 ? (
        <EmptyState>Nenhuma melhoria disponível no catálogo.</EmptyState>
      ) : (
        <CardGrid>
          {catalogItems.map((upgrade) => {
            const code = String(upgrade.code ?? "");
            const quantity = installedQuantity(code);
            const maximum = numberValue(upgrade.max_acquisitions, 1);
            const preinstalled = Boolean(upgrade.is_preinstalled);
            const pending = pendingFor(code);
            const isWeapon = weaponCodes.includes(code);
            const isMainWeapon = mainWeaponCodes.includes(code);
            const reachedMaximum = quantity >= maximum;
            const reachedGlobalLimit = Boolean(upgrade.counts_toward_limit) && !preinstalled && acquiredCount >= 5;
            const blockedWithoutArmed = isWeapon && !hasArmed;
            const blockedByPendingMain = isMainWeapon && pendingMainWeapon && !pending;
            const unavailable = preinstalled || reachedMaximum || reachedGlobalLimit || pending || blockedWithoutArmed || blockedByPendingMain;
            const isInstalled = quantity > 0;
            const categoryIcon = isWeapon ? Shield : Wrench;

            return (
              <InfoCard
                key={code}
                eyebrow={humanize(upgrade.category, "Melhoria")}
                title={textValue(upgrade.name, "Melhoria sem nome")}
                description={textValue(upgrade.description, "Nenhuma descrição disponível.")}
                icon={categoryIcon}
                className={preinstalled ? styles.cardPreinstalled : isInstalled ? styles.cardInstalled : ""}
                status={preinstalled ? (
                  <span className={styles.statusNeutral}><Lock size={11} /> DE FÁBRICA</span>
                ) : isInstalled ? (
                  <span className={styles.statusSuccess}><CheckCircle2 size={12} /> INSTALADA</span>
                ) : null}
              >
                {upgrade.mechanical_effect && (
                  <div className={styles.effectBox}>
                    <span>{isWeapon ? "DADOS DE COMBATE / EFEITO" : "EFEITO"}</span>
                    <p>{upgrade.mechanical_effect}</p>
                  </div>
                )}
                {upgrade.requirements && (
                  <p className={styles.requirementText}>REQUISITOS: {upgrade.requirements}</p>
                )}
                {isWeapon && (
                  <div className={styles.cardStats}>
                    <CardStat label="CUSTO" value="0 sucata" />
                    <CardStat label="LIMITE" value="1 instalação" />
                  </div>
                )}
                {!isWeapon && (
                  <div className={styles.cardStats}>
                    <CardStat label="CUSTO" value={`${numberValue(upgrade.cost_scrap)} sucata`} />
                    <CardStat label="INSTALADAS" value={`${quantity} / ${maximum}`} />
                  </div>
                )}
                {preinstalled && <span className={styles.preinstalledNote}><Lock size={11} /> PRÉ-INSTALADA DE FÁBRICA</span>}
                {!admin && (
                  <button
                    type="button"
                    className={styles.cardAction}
                    disabled={unavailable || submitting === code}
                    onClick={() => requestUpgrade(upgrade)}
                  >
                    {submitting === code ? "ENVIANDO..."
                      : preinstalled ? "PRÉ-INSTALADA"
                      : pending ? "SOLICITAÇÃO PENDENTE"
                      : blockedWithoutArmed ? "REQUER ARMADO"
                      : blockedByPendingMain ? "TROCA JÁ SOLICITADA"
                      : reachedMaximum ? "LIMITE ATINGIDO"
                      : reachedGlobalLimit ? "LIMITE DA VAN ATINGIDO"
                      : isMainWeapon && installedMainWeapon ? <><Send size={13} /> SOLICITAR TROCA</>
                      : <><Send size={13} /> SOLICITAR {isWeapon ? "INSTALAÇÃO" : "MELHORIA"}</>}
                  </button>
                )}
                {admin && <span className={styles.adminManagementNote}>GERENCIAMENTO PELO PAINEL ADMINISTRATIVO</span>}
              </InfoCard>
            );
          })}
        </CardGrid>
      )}

      {requestItems.length > 0 && (
        <div className={styles.recentRequests}>
          <h3>SOLICITAÇÕES RECENTES</h3>
          <CardGrid>
            {requestItems.map((request, index) => {
              const upgrade = catalogItems.find((item) => item.code === request.upgrade_code);
              return (
                <InfoCard
                  key={String(request.id ?? index)}
                  title={textValue(upgrade?.name, "Melhoria solicitada")}
                  description={textValue(request.request_note, "Nenhuma observação registrada.")}
                  icon={Clock3}
                  status={<span className={statusClass(request.status)}>{statusLabel(request.status)}</span>}
                />
              );
            })}
          </CardGrid>
        </div>
      )}
    </div>
  );
}
