import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { MapCanvas } from "./components/MapCanvas";
import { ZoneSheet } from "./components/ZoneSheet";
import { dataUrlToFile, formatDistance, rectanglePolygon, walkingDirectionsUrl } from "./geo";
import { emptyDraft, storage } from "./storage";
import {
  CARTAGENA,
  DAYS,
  LABELS,
  QUICK_RESTRICTIONS,
  type Badge,
  type ContributeDraft,
  type DataMode,
  type Destination,
  type LabelId,
  type Role,
  type Screen,
  type UserProfile,
  type Zone,
} from "./types";

type Modal = "arrive" | "reasons" | "zbe" | "report" | "help" | "report-done" | null;

function zoneTone(zone: Zone) {
  if (zone.status === "review") return { className: "tag-bad", text: "✕ En revisión" };
  if (zone.status === "stale") return { className: "tag-warn", text: "⚠ Dato antiguo" };
  return { className: "tag-ok", text: "✓ Confirmada" };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(storage.getOnboardingDone() ? "map" : "welcome");
  const [returnTo, setReturnTo] = useState<Screen | null>(null);
  const [role, setRole] = useState<Role | null>(storage.getRole());
  const [label, setLabel] = useState<LabelId | null>(storage.getLabel());
  const [locationAllowed, setLocationAllowed] = useState<boolean | null>(storage.getLocationAllowed());
  const [mode, setMode] = useState<DataMode>(storage.getMode());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [myZones, setMyZones] = useState<Zone[]>([]);
  const [zones, setZones] = useState<Zone[]>(storage.getCachedZones());
  const [selected, setSelected] = useState<Zone | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [radius, setRadius] = useState(2000);
  const [noTimeLimit, setNoTimeLimit] = useState(false);
  const [compatibleOnly, setCompatibleOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Destination[]>([]);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [reportText, setReportText] = useState("");
  const [draft, setDraft] = useState<ContributeDraft>(storage.getDraft());
  const [contributeStep, setContributeStep] = useState(1);
  const [publishError, setPublishError] = useState("");
  const [photoWarning, setPhotoWarning] = useState("");
  const [pendingZoneId, setPendingZoneId] = useState<string | null>(storage.getPendingZone());
  const [bootError, setBootError] = useState("");

  const origin = useMemo(() => {
    if (destination) return { lat: destination.lat, lng: destination.lng };
    if (userPos) return userPos;
    return CARTAGENA;
  }, [destination, userPos]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2800);
  }, []);

  const persistDraft = useCallback((next: ContributeDraft) => {
    setDraft(next);
    storage.setDraft(next);
  }, []);

  const refreshProfile = useCallback(async () => {
    const data = await api.me();
    setUser(data.user);
    setMyZones(data.zones);
    setBadges(data.badges);
    if (data.user.role) setRole(data.user.role);
    if (data.user.label) setLabel(data.user.label);
  }, []);

  const loadZones = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.zones({
        lat: origin.lat,
        lng: origin.lng,
        radius,
        noTimeLimit,
        label,
        compatibleOnly,
        mode,
      });
      setZones(data.zones);
      storage.setCachedZones(data.zones);
      setOffline(false);
    } catch {
      const cached = storage.getCachedZones();
      setZones(cached);
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, [compatibleOnly, label, mode, noTimeLimit, origin.lat, origin.lng, radius]);

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    api
      .session()
      .then(async () => {
        if (role || label) {
          await api.updateMe({ role: role ?? undefined, label });
        }
        await refreshProfile();
      })
      .catch(() => setBootError("No se ha podido conectar con el servidor. Puedes consultar lo ya cargado."));
  }, [label, refreshProfile, role]);

  useEffect(() => {
    if (screen === "map" || screen === "contribute") void loadZones();
  }, [loadZones, screen]);

  useEffect(() => {
    if (!pendingZoneId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") setModal("arrive");
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pendingZoneId]);

  async function saveProfile(nextRole: Role | null, nextLabel: LabelId | null) {
    setRole(nextRole);
    setLabel(nextLabel);
    storage.setRole(nextRole);
    storage.setLabel(nextLabel);
    try {
      await api.updateMe({ role: nextRole ?? undefined, label: nextLabel });
      await refreshProfile();
      if (screen === "map") await loadZones();
    } catch {
      showToast("Se ha guardado en este dispositivo. Se sincronizará cuando vuelva la conexión.");
    }
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      setLocationAllowed(false);
      storage.setLocationAllowed(false);
      finishOnboarding(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setUserPos(point);
        setLocationAllowed(true);
        storage.setLocationAllowed(true);
        finishOnboarding(false);
      },
      () => {
        setLocationAllowed(false);
        storage.setLocationAllowed(false);
        finishOnboarding(true);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function finishOnboarding(openSearch: boolean) {
    storage.setOnboardingDone(true);
    setScreen("map");
    if (openSearch) setSearchOpen(true);
  }

  async function runSearch(value: string) {
    setQuery(value);
    try {
      const data = await api.search(value, mode);
      setResults(data.results);
      setSearchEmpty(value.trim().length > 0 && data.results.length === 0);
    } catch {
      setResults([]);
      setSearchEmpty(true);
    }
  }

  async function openZone(id: string) {
    const local = zones.find((zone) => zone.id === id) ?? myZones.find((zone) => zone.id === id);
    if (local) setSelected(local);
    try {
      const data = await api.zone(id, origin.lat, origin.lng, label);
      setSelected(data.zone);
    } catch {
      if (!local) showToast("No se ha podido abrir la ficha. Revisa la conexión.");
    }
  }

  function startDirections() {
    if (!selected) return;
    if (selected.compatibility === "incompatible") {
      setModal("zbe");
      return;
    }
    const url = walkingDirectionsUrl(selected.centroid.lat, selected.centroid.lng);
    window.open(url, "_blank", "noopener,noreferrer");
    setPendingZoneId(selected.id);
    storage.setPendingZone(selected.id);
    setSelected(null);
    showToast("Cuando aparques, confirma si pudiste hacerlo.");
    window.setTimeout(() => setModal("arrive"), 900);
  }

  async function confirmYes() {
    const id = pendingZoneId ?? selected?.id;
    if (!id) return;
    try {
      const data = await api.confirm(id, "yes");
      showToast(data.message);
      await loadZones();
      await refreshProfile();
    } catch {
      showToast("No se ha podido enviar la confirmación. Inténtalo de nuevo.");
    }
    setModal(null);
    setPendingZoneId(null);
    storage.setPendingZone(null);
  }

  async function confirmNo(reason: string) {
    const id = pendingZoneId ?? selected?.id;
    if (!id) return;
    try {
      const data = await api.confirm(id, "no", reason);
      showToast(data.message);
      await loadZones();
      await openZone(id);
    } catch {
      showToast("No se ha podido enviar el aviso. Inténtalo de nuevo.");
    }
    setModal(null);
    setPendingZoneId(null);
    storage.setPendingZone(null);
  }

  async function sendReport() {
    if (!selected) return;
    try {
      await api.report(selected.id, reportText);
      setReportText("");
      setModal("report-done");
      await loadZones();
      await openZone(selected.id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "No se ha podido enviar el aviso.");
    }
  }

  async function publishZone() {
    setPublishError("");
    setPhotoWarning("");
    if (!draft.lat || !draft.lng) {
      setPublishError("Marca primero una zona amplia en el mapa.");
      return;
    }
    if (draft.name.trim().length < 3) {
      setPublishError("Pon un nombre de zona, por ejemplo: Calles junto al parque.");
      return;
    }
    const payload = {
      city: "cartagena",
      name: draft.name.trim(),
      geometry: rectanglePolygon(draft.lat, draft.lng, draft.sizeMeters),
      freeDays: draft.days.join(", "),
      freeHours: draft.allDay ? "Todo el día" : `De ${draft.from} a ${draft.to}`,
      hasTimeLimit: !draft.allDay,
      restrictions: draft.restrictions,
      comment: draft.comment.trim() || undefined,
      mode,
      zbeAffected: draft.zbeAffected,
    };
    const form = new FormData();
    form.set("payload", JSON.stringify(payload));
    const file = dataUrlToFile(draft.photoDataUrl, draft.photoName);
    if (file) {
      form.set("photo", file);
      form.set("hadPhoto", "1");
    }
    try {
      const data = await api.publish(form);
      if (data.photoFailed) {
        setPhotoWarning("La zona se ha publicado, pero la foto no se ha podido subir.");
      }
      storage.clearDraft();
      setDraft(emptyDraft());
      setContributeStep(4);
      await loadZones();
      await refreshProfile();
      setSelected(data.zone);
    } catch (error) {
      setPublishError(
        error instanceof Error
          ? `${error.message} Lo que has escrito sigue aquí.`
          : "No se ha podido publicar. Lo que has escrito sigue aquí.",
      );
    }
  }

  const inApp = screen === "map" || screen === "contribute" || screen === "profile";

  return (
    <div className="app-shell">
      {screen === "welcome" ? (
        <section className="screen" aria-labelledby="welcome-title">
          <div className="screen-scroll">
            {mode === "demo" ? <div className="demo-banner">⚠ Datos de demostración</div> : null}
            <div className="brand-mark" aria-hidden="true">P</div>
            <p className="small muted" style={{ marginTop: 14, fontWeight: 800 }}>Encuentra Parking</p>
            <h1 id="welcome-title" style={{ marginTop: 6 }}>Aparca como si vivieras allí</h1>
            <p className="lead">Los vecinos marcan zonas amplias donde se puede aparcar gratis. Si visitas una ciudad, consultas ese conocimiento local antes de dar vueltas.</p>
            <div className="welcome-hero" aria-hidden="true">
              <svg viewBox="0 0 350 132">
                <rect width="350" height="132" fill="#c5dced" />
                <path d="M0 88c40-10 70-8 110 2 46 12 80 8 120-6 40-14 80-10 120 4v44H0V88Z" fill="#9ec4de" />
                <rect x="48" y="36" width="92" height="44" rx="10" fill="#157a3a" opacity=".35" stroke="#157a3a" strokeWidth="2" />
                <rect x="188" y="52" width="110" height="40" rx="10" fill="#157a3a" opacity=".35" stroke="#157a3a" strokeWidth="2" />
              </svg>
            </div>
            <div className="pillars">
              <div className="pillar"><div className="pillar-icon" style={{ background: "var(--blue-soft)", color: "var(--blue)" }}>⌖</div><div><strong>El problema</strong><span>En una ciudad nueva no sabes qué zonas suelen ser gratuitas.</span></div></div>
              <div className="pillar"><div className="pillar-icon" style={{ background: "var(--green-soft)", color: "var(--green)" }}>✓</div><div><strong>La solución</strong><span>Ves zonas confirmadas por vecinos, con horario, distancia y avisos.</span></div></div>
              <div className="pillar"><div className="pillar-icon" style={{ background: "var(--amber-soft)", color: "var(--amber)" }}>☺</div><div><strong>La comunidad</strong><span>Sin aportaciones vecinales, el mapa se queda vacío.</span></div></div>
            </div>
            <button className="btn btn-primary" type="button" data-testid="btn-start" onClick={() => setScreen("role")}>Empezar</button>
          </div>
        </section>
      ) : null}

      {screen === "role" ? (
        <section className="screen" aria-labelledby="role-title">
          <div className="screen-scroll">
            <div className="topbar">
              <button className="icon-btn" type="button" aria-label="Volver" onClick={() => setScreen(returnTo ?? "welcome")}>←</button>
            </div>
            <h1 id="role-title">¿Cómo vas a usar la app?</h1>
            <p className="lead">Puedes cambiarlo más adelante en Perfil.</p>
            <div style={{ marginTop: 20 }}>
              <button className="choice" type="button" data-testid="role-visitor" onClick={() => { void saveProfile("visitor", label); setScreen(returnTo ?? "vehicle"); setReturnTo(null); }}>
                <div className="choice-icon">✈</div>
                <div><strong>Estoy de visita</strong><span>Busco dónde aparcar gratis en una ciudad que no conozco.</span></div>
              </button>
              <button className="choice" type="button" data-testid="role-neighbor" onClick={() => { void saveProfile("neighbor", label); setScreen(returnTo ?? "vehicle"); setReturnTo(null); }}>
                <div className="choice-icon">⌂</div>
                <div><strong>Vivo aquí</strong><span>Comparto zonas amplias para visitantes, lejos de mi portal.</span></div>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {screen === "vehicle" ? (
        <section className="screen" aria-labelledby="vehicle-title">
          <div className="screen-scroll">
            <div className="topbar">
              <button className="icon-btn" type="button" aria-label="Volver" onClick={() => setScreen(returnTo ?? "role")}>←</button>
            </div>
            <h1 id="vehicle-title">¿Qué etiqueta tiene tu coche?</h1>
            <p className="lead">Así te avisamos si una zona puede estar afectada por una ZBE. Puedes saltar este paso.</p>
            <div className="labels">
              {LABELS.map((item) => (
                <button key={item.id} className={`label-card ${label === item.id ? "is-selected" : ""}`} type="button" data-testid={`label-${item.id}`} onClick={() => setLabel(item.id)}>
                  <span className={`label-badge ${item.cls}`}>{item.name}</span>
                  <strong style={{ display: "block", fontSize: 13 }}>{item.hint}</strong>
                </button>
              ))}
            </div>
            <div className="stack-actions">
              <button className="btn btn-primary" type="button" data-testid="btn-vehicle-continue" disabled={!label} onClick={() => { void saveProfile(role, label); setScreen(returnTo ?? "location"); setReturnTo(null); }}>Continuar</button>
              <button className="btn btn-ghost" type="button" onClick={() => { void saveProfile(role, "unknown"); setScreen(returnTo ?? "location"); setReturnTo(null); }}>Saltar</button>
            </div>
          </div>
        </section>
      ) : null}

      {screen === "location" ? (
        <section className="screen" aria-labelledby="location-title">
          <div className="screen-scroll">
            <div className="topbar">
              <button className="icon-btn" type="button" aria-label="Volver" onClick={() => setScreen("vehicle")}>←</button>
            </div>
            <div className="brand-mark" style={{ margin: "12px 0 16px" }} aria-hidden="true">⌖</div>
            <h1 id="location-title">Usamos tu ubicación para mostrarte zonas cercanas</h1>
            <p className="lead">Solo mientras usas la app. Sirve para calcular la distancia a pie. No publicamos tu calle ni tu portal.</p>
            <div className="alert alert-info"><span aria-hidden="true">i</span><div>Si prefieres no compartirla, puedes buscar un destino a mano.</div></div>
            {locationAllowed === false ? (
              <div className="alert alert-warn"><span aria-hidden="true">⚠</span><div><strong>Ubicación denegada.</strong> Busca un destino a mano para ver zonas cercanas.</div></div>
            ) : null}
            <div className="stack-actions">
              <button className="btn btn-primary" type="button" data-testid="btn-allow-location" onClick={requestLocation}>Permitir ubicación</button>
              <button className="btn btn-secondary" type="button" data-testid="btn-manual-search" onClick={() => { setLocationAllowed(false); storage.setLocationAllowed(false); finishOnboarding(true); }}>Buscar a mano</button>
            </div>
          </div>
        </section>
      ) : null}

      {screen === "map" ? (
        <section className="screen map-screen" aria-labelledby="map-title">
          <h2 id="map-title" className="sr-only">Mapa de zonas</h2>
          <div className="map-canvas">
            <MapCanvas
              center={origin}
              zones={zones}
              selectedId={selected?.id}
              user={userPos}
              destination={destination}
              onSelect={(id) => void openZone(id)}
            />
          </div>
          <div className="map-chrome">
            {mode === "demo" ? <div className="demo-banner">⚠ Datos de demostración · Cartagena</div> : null}
            {offline ? <div className="offline-banner">⚠ Sin conexión. Consultas las zonas guardadas.</div> : null}
            {bootError ? <div className="offline-banner">{bootError}</div> : null}
            {pendingZoneId ? (
              <button className="pending-banner" type="button" onClick={() => setModal("arrive")}>
                ¿Pudiste aparcar? Confírmalo cuando estés parado.
              </button>
            ) : null}
            {searchOpen ? (
              <label className="search-input">
                <span aria-hidden="true">⌕</span>
                <input
                  data-testid="search-input"
                  value={query}
                  placeholder="¿A dónde vas?"
                  aria-label="¿A dónde vas?"
                  autoFocus
                  onChange={(event) => void runSearch(event.target.value)}
                />
              </label>
            ) : (
              <button className="search-bar" type="button" data-testid="btn-open-search" onClick={() => { setSearchOpen(true); void runSearch(""); }}>
                <span aria-hidden="true">⌕</span>
                <span>{destination ? destination.name : "¿A dónde vas?"}</span>
              </button>
            )}
            {searchOpen ? (
              <div className="suggest">
                {results.map((item) => (
                  <button key={item.id} type="button" data-testid={`dest-${item.id}`} onClick={() => { setDestination(item); setSearchOpen(false); setQuery(""); }}>
                    <strong>{item.name}</strong>
                    <small>{item.hint}</small>
                  </button>
                ))}
                {searchEmpty ? <p className="small muted" style={{ padding: 12 }}>No hay resultados para esa búsqueda. Prueba con otro destino.</p> : null}
              </div>
            ) : null}
            <div className="toolbar">
              <button className={`chip ${radius !== 2000 ? "is-on" : ""}`} type="button" onClick={() => setRadius(radius === 2000 ? 1000 : radius === 1000 ? 500 : radius === 500 ? 4000 : radius === 4000 ? 8000 : 2000)}>
                Distancia · {radius / 1000} km
              </button>
              <button className={`chip ${noTimeLimit ? "is-on" : ""}`} type="button" onClick={() => setNoTimeLimit((value) => !value)}>Sin límite horario</button>
              <button className={`chip ${compatibleOnly ? "is-on" : ""}`} type="button" onClick={() => setCompatibleOnly((value) => !value)}>Compatible con mi etiqueta</button>
            </div>
            <div className="view-switch" role="tablist" aria-label="Vista de zonas">
              <button type="button" className={view === "map" ? "is-on" : ""} onClick={() => setView("map")}>Mapa</button>
              <button type="button" className={view === "list" ? "is-on" : ""} onClick={() => setView("list")}>Lista</button>
            </div>
          </div>
          {loading ? (
            <div className="state-card">
              <strong>Buscando zonas cerca de ti</strong>
              <p className="small muted" style={{ marginTop: 6 }}>Cargamos las aportaciones de vecinos. Esto puede tardar unos segundos.</p>
              <div className="skeleton" style={{ width: "80%" }} />
              <div className="skeleton" style={{ width: "62%" }} />
            </div>
          ) : null}
          {!loading && zones.length === 0 ? (
            <div className="state-card">
              <strong>No hay zonas cerca</strong>
              <p className="small muted" style={{ margin: "8px 0 14px" }}>Prueba a ampliar el radio o pide ayuda a los vecinos de Cartagena.</p>
              <div className="stack-actions" style={{ paddingTop: 0, marginTop: 0 }}>
                <button className="btn btn-primary" type="button" onClick={() => { setRadius(8000); setNoTimeLimit(false); setCompatibleOnly(false); }}>Ampliar el radio</button>
                <button className="btn btn-secondary" type="button" onClick={() => setModal("help")}>Pedir ayuda a los vecinos</button>
              </div>
            </div>
          ) : null}
          {view === "list" && !loading ? (
            <div className="list-panel">
              {zones.map((zone) => {
                const tone = zoneTone(zone);
                return (
                  <button className="zone-card" type="button" key={zone.id} data-testid={`zone-${zone.id}`} onClick={() => void openZone(zone.id)}>
                    <div className="zone-card-top">
                      <div>
                        <strong>{zone.name}</strong>
                        <div className="small muted">{formatDistance(zone.walkMeters)} · {zone.walkMinutes ?? "—"} min a pie</div>
                      </div>
                    </div>
                    <div className="meta-row">
                      <span className={`tag ${tone.className}`}>{tone.text}</span>
                      {zone.zbeAffected ? <span className="tag tag-warn">⚠ ZBE · aviso</span> : null}
                      <span className={`tag ${zone.hasTimeLimit ? "tag-neutral" : "tag-info"}`}>{zone.hasTimeLimit ? "Horario limitado" : "Sin límite horario"}</span>
                    </div>
                    <div className="small muted">{zone.confirmationText} · {zone.confirmationCount} confirmaciones</div>
                  </button>
                );
              })}
            </div>
          ) : null}
          <button
            className="locate-btn"
            type="button"
            aria-label="Centrar en mi ubicación"
            onClick={() => {
              if (userPos) setDestination(null);
              else showToast(locationAllowed ? "Activa la ubicación del navegador para centrar el mapa." : "Busca un destino para orientarte.");
            }}
          >
            ⌖
          </button>
        </section>
      ) : null}

      {screen === "contribute" ? (
        <section className="screen" aria-labelledby="contribute-title">
          <div className="screen-scroll has-tabs">
            {mode === "demo" ? <div className="demo-banner">⚠ Datos de demostración</div> : null}
            {contributeStep < 4 ? (
              <div className="progress" aria-hidden="true">
                <span className={contributeStep >= 1 ? "is-on" : ""} />
                <span className={contributeStep >= 2 ? "is-on" : ""} />
                <span className={contributeStep >= 3 ? "is-on" : ""} />
              </div>
            ) : null}
            {contributeStep === 1 ? (
              <>
                <h1 id="contribute-title">Marca la zona en el mapa</h1>
                <p className="lead">Toca el mapa para situar una zona amplia. Así se hace en menos de un minuto.</p>
                <div className="alert alert-info"><span aria-hidden="true">i</span><div><strong>Comparte zonas para visitantes, no tu portal.</strong> Elige calles amplias, no la puerta de tu casa.</div></div>
                <div className="contribute-map" data-testid="contribute-map">
                  <MapCanvas
                    center={draft.lat && draft.lng ? { lat: draft.lat, lng: draft.lng } : origin}
                    zones={zones}
                    draft={draft.lat && draft.lng ? { lat: draft.lat, lng: draft.lng, sizeMeters: draft.sizeMeters } : null}
                    onPick={(lat, lng) => persistDraft({ ...draft, lat, lng })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="zone-size">Tamaño de la zona · {draft.sizeMeters} m</label>
                  <input id="zone-size" type="range" min={180} max={420} value={draft.sizeMeters} onChange={(event) => persistDraft({ ...draft, sizeMeters: Number(event.target.value) })} />
                </div>
                <button className="btn btn-primary" type="button" data-testid="btn-contribute-next" disabled={!draft.lat} onClick={() => setContributeStep(2)}>Continuar</button>
              </>
            ) : null}
            {contributeStep === 2 ? (
              <>
                <div className="topbar">
                  <button className="icon-btn" type="button" aria-label="Volver a marcar la zona" onClick={() => setContributeStep(1)}>←</button>
                  <h1 id="contribute-title" style={{ fontSize: 24 }}>Detalles de la zona</h1>
                </div>
                <div className="field">
                  <label htmlFor="zone-name">Nombre de la zona</label>
                  <input id="zone-name" data-testid="zone-name" maxLength={60} placeholder="Ej. Calles junto al parque" value={draft.name} onChange={(event) => persistDraft({ ...draft, name: event.target.value })} />
                </div>
                <div className="field">
                  <span className="small" style={{ fontWeight: 800 }}>Días gratuitos</span>
                  <div className="day-row">
                    {DAYS.map((day) => (
                      <button key={day.id} className={`day ${draft.days.includes(day.id) ? "is-on" : ""}`} type="button" onClick={() => persistDraft({ ...draft, days: draft.days.includes(day.id) ? draft.days.filter((item) => item !== day.id) : [...draft.days, day.id] })}>
                        {day.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span className="small" style={{ fontWeight: 800 }}>Horario</span>
                  <div className="quick-grid">
                    <button className={`chip ${draft.allDay ? "is-on" : ""}`} type="button" onClick={() => persistDraft({ ...draft, allDay: true })}>Todo el día</button>
                    <button className={`chip ${!draft.allDay ? "is-on" : ""}`} type="button" onClick={() => persistDraft({ ...draft, allDay: false })}>Solo en una franja</button>
                  </div>
                </div>
                {!draft.allDay ? (
                  <div className="btn-row">
                    <div className="field"><label htmlFor="hour-from">Desde</label><input id="hour-from" type="time" value={draft.from} onChange={(event) => persistDraft({ ...draft, from: event.target.value })} /></div>
                    <div className="field"><label htmlFor="hour-to">Hasta</label><input id="hour-to" type="time" value={draft.to} onChange={(event) => persistDraft({ ...draft, to: event.target.value })} /></div>
                  </div>
                ) : null}
                <div className="field">
                  <span className="small" style={{ fontWeight: 800 }}>Restricciones rápidas</span>
                  <div className="quick-grid">
                    {QUICK_RESTRICTIONS.map((item) => (
                      <button key={item} className={`chip ${draft.restrictions.includes(item) ? "is-on" : ""}`} type="button" onClick={() => persistDraft({ ...draft, restrictions: draft.restrictions.includes(item) ? draft.restrictions.filter((value) => value !== item) : [...draft.restrictions, item] })}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="choice" style={{ marginTop: 14 }}>
                  <input type="checkbox" checked={draft.zbeAffected} onChange={(event) => persistDraft({ ...draft, zbeAffected: event.target.checked })} />
                  <div><strong>Puede haber ZBE</strong><span>Márcalo solo si lo sabes. Si no hay dato fiable, pediremos contrastar la información local.</span></div>
                </label>
                <div className="field">
                  <label htmlFor="zone-comment">Comentario para visitantes</label>
                  <textarea id="zone-comment" placeholder="Qué conviene saber al llegar" value={draft.comment} onChange={(event) => persistDraft({ ...draft, comment: event.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="zone-photo">Foto opcional</label>
                  <label className="photo-box" htmlFor="zone-photo">
                    {draft.photoDataUrl ? <img src={draft.photoDataUrl} alt="Foto de la zona" /> : "Añadir foto de la zona"}
                  </label>
                  <input
                    id="zone-photo"
                    className="hidden"
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => persistDraft({ ...draft, photoDataUrl: String(reader.result), photoName: file.name });
                      reader.readAsDataURL(file);
                    }}
                  />
                </div>
                <button className="btn btn-primary" type="button" style={{ marginTop: 16 }} onClick={() => setContributeStep(3)}>Revisar y publicar</button>
              </>
            ) : null}
            {contributeStep === 3 ? (
              <>
                <div className="topbar">
                  <button className="icon-btn" type="button" aria-label="Volver a los detalles" onClick={() => setContributeStep(2)}>←</button>
                  <h1 id="contribute-title" style={{ fontSize: 24 }}>Revisa y publica</h1>
                </div>
                <div className="info-block"><strong>Zona</strong>{draft.name || "Sin nombre"}</div>
                <div className="summary-row"><span>Horario</span><strong>{draft.allDay ? `${draft.days.join(", ")} · todo el día` : `${draft.days.join(", ")} · ${draft.from} a ${draft.to}`}</strong></div>
                <div className="summary-row"><span>Restricciones</span><strong>{draft.restrictions.join(", ") || "Ninguna marcada"}</strong></div>
                <div className="summary-row"><span>Comentario</span><strong>{draft.comment || "Sin comentario"}</strong></div>
                <div className="summary-row"><span>Foto</span><strong>{draft.photoDataUrl ? "Añadida" : "Sin foto"}</strong></div>
                <div className="alert alert-info"><span aria-hidden="true">i</span><div>Publicas una zona amplia para visitantes. La app no promete que haya plaza libre.</div></div>
                {publishError ? <div className="alert alert-bad"><span aria-hidden="true">✕</span><div><strong>No se ha podido publicar.</strong> {publishError}</div></div> : null}
                <button className="btn btn-primary" type="button" data-testid="btn-publish" style={{ marginTop: 16 }} onClick={() => void publishZone()}>
                  {publishError ? "Reintentar publicación" : "Publicar zona"}
                </button>
              </>
            ) : null}
            {contributeStep === 4 ? (
              <>
                <div className="brand-mark" style={{ margin: "24px 0 16px" }} aria-hidden="true">✓</div>
                <h1 id="contribute-title">Gracias por aportar</h1>
                <p className="lead">Vas a ayudar a quien visite tu ciudad. Tu zona ya aparece en el mapa para que otros aparquen como si vivieran allí.</p>
                {photoWarning ? <div className="alert alert-warn"><span aria-hidden="true">⚠</span><div>{photoWarning}</div></div> : null}
                <div className="stats">
                  <div className="stat"><strong>{user?.peopleHelped ?? 0}</strong><span>Personas ayudadas</span></div>
                  <div className="stat"><strong>{myZones.length}</strong><span>Zonas publicadas</span></div>
                </div>
                <button className="btn btn-primary" type="button" data-testid="btn-see-on-map" onClick={() => { setContributeStep(1); setScreen("map"); setView("map"); if (selected) void openZone(selected.id); }}>
                  Verla en el mapa
                </button>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      {screen === "profile" ? (
        <section className="screen" aria-labelledby="profile-title">
          <div className="screen-scroll has-tabs">
            {mode === "demo" ? <div className="demo-banner">⚠ Datos de demostración</div> : null}
            <h1 id="profile-title">Perfil</h1>
            <div className="profile-hero" style={{ marginTop: 14 }}>
              <div className="avatar">{role === "neighbor" ? "VE" : "VI"}</div>
              <div>
                <strong>{role === "neighbor" ? "Vives aquí" : "Estás de visita"}</strong>
                <div className="small muted">Cartagena · {mode === "demo" ? "modo demostración" : "modo real"}</div>
              </div>
            </div>
            <div className="stats">
              <div className="stat"><strong>{user?.peopleHelped ?? 0}</strong><span>Personas ayudadas</span></div>
              <div className="stat"><strong>{myZones.length}</strong><span>Mis zonas</span></div>
            </div>
            <button className="list-link" type="button" onClick={() => { setReturnTo("profile"); setScreen("vehicle"); }}>
              <div><strong>Mi vehículo</strong><div className="small muted">{LABELS.find((item) => item.id === label)?.name ?? "Sin indicar"}</div></div>
              <span>›</span>
            </button>
            <button className="list-link" type="button" data-testid="btn-change-role" onClick={() => { setReturnTo("profile"); setScreen("role"); }}>
              <div><strong>Cambiar rol</strong><div className="small muted">{role === "neighbor" ? "Vives aquí" : "Estás de visita"}</div></div>
              <span>›</span>
            </button>
            <h3 style={{ margin: "18px 0 8px" }}>Mis zonas</h3>
            {myZones.length ? myZones.map((zone) => (
              <button className="list-link" type="button" key={zone.id} onClick={() => { setScreen("map"); void openZone(zone.id); }}>
                <div><strong>{zone.name}</strong><div className="small muted">{zone.confirmationText}</div></div>
                <span>›</span>
              </button>
            )) : <p className="muted">Aún no has publicado ninguna zona.</p>}
            <h3 style={{ margin: "18px 0 8px" }}>Insignias</h3>
            <div className="badge-grid">
              {badges.map((badge) => (
                <div className={`badge-card ${badge.earned ? "" : "is-locked"}`} key={badge.id}>
                  <span className={`tag ${badge.earned ? "tag-ok" : "tag-neutral"}`}>{badge.earned ? "✓ Conseguida" : "Pendiente"}</span>
                  <strong>{badge.name}</strong>
                  <span>{badge.description}</span>
                </div>
              ))}
            </div>
            <h3 style={{ margin: "18px 0 8px" }}>Ajustes</h3>
            <button className="list-link" type="button" onClick={() => { const next = mode === "demo" ? "real" : "demo"; setMode(next); storage.setMode(next); }}>
              <div><strong>Modo de datos</strong><div className="small muted">{mode === "demo" ? "Datos de demostración" : "Modo real, listo para más ciudades"}</div></div>
              <span>{mode === "demo" ? "Demo" : "Real"}</span>
            </button>
            <button className="list-link" type="button" onClick={() => setScreen("location")}>
              <div><strong>Ubicación</strong><div className="small muted">{locationAllowed ? "Permitida" : "Búsqueda manual"}</div></div>
              <span>›</span>
            </button>
          </div>
        </section>
      ) : null}

      {inApp && !(selected && screen === "map") ? (
        <nav className="tabbar" aria-label="Secciones principales">
          <button className={`tab ${screen === "map" ? "is-active" : ""}`} type="button" data-testid="tab-map" onClick={() => { setSelected(null); setScreen("map"); }}>
            <span aria-hidden="true">▣</span>
            Mapa
          </button>
          <button className={`tab ${screen === "contribute" ? "is-active" : ""}`} type="button" data-testid="tab-contribute" onClick={() => { setSelected(null); if (contributeStep === 4) setContributeStep(1); setScreen("contribute"); }}>
            <span aria-hidden="true">＋</span>
            Aportar
          </button>
          <button className={`tab ${screen === "profile" ? "is-active" : ""}`} type="button" data-testid="tab-profile" onClick={() => { setSelected(null); setScreen("profile"); }}>
            <span aria-hidden="true">☺</span>
            Perfil
          </button>
        </nav>
      ) : null}

      {selected && screen === "map" ? (
        <ZoneSheet
          zone={selected}
          onClose={() => setSelected(null)}
          onDirections={startDirections}
          onReport={() => setModal("report")}
        />
      ) : null}

      {modal === "arrive" ? (
        <div className="modal" role="dialog" aria-labelledby="arrive-title">
          <div className="modal-card">
            <h2 id="arrive-title">¿Pudiste aparcar?</h2>
            <p className="lead">Tu respuesta ayuda a quien venga después. La app no promete plaza libre.</p>
            <div className="stack-actions">
              <button className="btn btn-success" type="button" data-testid="btn-parked-yes" onClick={() => void confirmYes()}>Sí, pude aparcar</button>
              <button className="btn btn-secondary" type="button" data-testid="btn-parked-no" onClick={() => setModal("reasons")}>No pude aparcar</button>
            </div>
          </div>
        </div>
      ) : null}

      {modal === "reasons" ? (
        <div className="modal" role="dialog" aria-labelledby="reasons-title">
          <div className="modal-card">
            <h2 id="reasons-title">¿Qué ocurrió?</h2>
            <p className="lead">Marcaremos la zona para revisarla.</p>
            <div className="stack-actions">
              <button className="btn btn-secondary" type="button" data-testid="reason-lleno" onClick={() => void confirmNo("lleno")}>Estaba lleno</button>
              <button className="btn btn-secondary" type="button" onClick={() => void confirmNo("pago")}>Era de pago</button>
              <button className="btn btn-secondary" type="button" onClick={() => void confirmNo("prohibido")}>Estaba prohibido</button>
              <button className="btn btn-secondary" type="button" onClick={() => void confirmNo("otro")}>Otro motivo</button>
            </div>
          </div>
        </div>
      ) : null}

      {modal === "zbe" ? (
        <div className="modal" role="dialog" aria-labelledby="zbe-title">
          <div className="modal-card">
            <div className="alert alert-bad" style={{ marginTop: 0 }}>
              <span aria-hidden="true">✕</span>
              <div>
                <strong id="zbe-title">Tu vehículo no es compatible con esta ZBE</strong>
                <p style={{ marginTop: 4 }}>Elige otra zona o revisa las normas vigentes de la ciudad antes de ir.</p>
              </div>
            </div>
            <div className="stack-actions">
              <button className="btn btn-primary" type="button" onClick={() => { setModal(null); setSelected(null); }}>Ver otra zona</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModal(null)}>Volver a la ficha</button>
            </div>
          </div>
        </div>
      ) : null}

      {modal === "report" ? (
        <div className="modal" role="dialog" aria-labelledby="report-title">
          <div className="modal-card">
            <h2 id="report-title">Reportar error</h2>
            <p className="lead">Cuéntanos qué no cuadra. La zona quedará marcada para revisarla.</p>
            <div className="field">
              <label htmlFor="report-text">Qué has visto</label>
              <textarea id="report-text" data-testid="report-text" value={reportText} onChange={(event) => setReportText(event.target.value)} placeholder="Por ejemplo: ahora es zona azul de pago" />
            </div>
            <div className="stack-actions">
              <button className="btn btn-primary" type="button" data-testid="btn-send-report" onClick={() => void sendReport()}>Enviar aviso</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModal(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      ) : null}

      {modal === "report-done" ? (
        <div className="modal" role="dialog" aria-labelledby="report-done-title">
          <div className="modal-card">
            <h2 id="report-done-title">Aviso enviado</h2>
            <p className="lead">Hemos marcado la zona para revisarla. Gracias por cuidar el mapa.</p>
            <button className="btn btn-primary" type="button" onClick={() => setModal(null)}>Entendido</button>
          </div>
        </div>
      ) : null}

      {modal === "help" ? (
        <div className="modal" role="dialog" aria-labelledby="help-title">
          <div className="modal-card">
            <h2 id="help-title">Pedir ayuda a los vecinos</h2>
            <p className="lead">Cuando alguien aporte una zona amplia cerca de tu destino, la verás en el mapa. Mientras tanto, puedes ampliar el radio.</p>
            <div className="stack-actions">
              <button className="btn btn-primary" type="button" onClick={() => { void api.help(origin.lat, origin.lng).then((data) => showToast(data.message)).catch(() => showToast("No se ha podido enviar la petición.")); setModal(null); }}>Enviar petición</button>
              <button className="btn btn-ghost" type="button" onClick={() => setModal(null)}>Ahora no</button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
  );
}
