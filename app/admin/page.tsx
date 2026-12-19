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
