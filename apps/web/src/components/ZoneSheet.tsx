import { formatDistance } from "../geo";
import type { Zone } from "../types";

export function ZoneSheet({
  zone,
  onClose,
  onDirections,
  onReport,
}: {
  zone: Zone;
  onClose: () => void;
  onDirections: () => void;
  onReport: () => void;
}) {
  const old = zone.status === "stale";
  return (
    <>
      <button className="sheet-backdrop" type="button" aria-label="Cerrar ficha de zona" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-labelledby="zone-sheet-title">
        <div className="sheet-handle" />
        <div className="sheet-body">
          <h2 id="zone-sheet-title">{zone.name}</h2>
          <p className="muted">Zona amplia aportada por la comunidad. La app no indica plazas libres.</p>
          {zone.photoUrl ? (
            <img src={zone.photoUrl} alt={`Foto de ${zone.name}`} style={{ marginTop: 10, borderRadius: 14, width: "100%", maxHeight: 160, objectFit: "cover" }} />
          ) : null}
          <div className="meta-row" style={{ marginTop: 10 }}>
            <span className="tag tag-info">
              {formatDistance(zone.walkMeters)} · {zone.walkMinutes ?? "—"} min a pie
            </span>
            {zone.status === "review" ? (
              <span className="tag tag-bad">✕ En revisión</span>
            ) : (
              <span className={`tag ${old ? "tag-warn" : "tag-ok"}`}>
                {old ? "⚠ Dato antiguo" : "✓ Zona confirmada"}
              </span>
            )}
          </div>
          {old ? (
            <div className="alert alert-warn">
              <span aria-hidden="true">⚠</span>
              <div>
                <strong>Dato antiguo.</strong> Esta zona se confirmó hace {zone.confirmedDaysAgo} días. Tómalo como pista, no como garantía.
              </div>
            </div>
          ) : null}
          {zone.zbeAffected ? (
            <div className="alert alert-warn">
              <span aria-hidden="true">⚠</span>
              <div>
                <strong>Aviso de ZBE.</strong> {zone.zbeNote || "Puede haber ZBE. Contrasta la información local."}
              </div>
            </div>
          ) : null}
          {zone.compatibility === "incompatible" ? (
            <div className="alert alert-bad">
              <span aria-hidden="true">✕</span>
              <div>
                <strong>No compatible con tu etiqueta.</strong> Con tu vehículo, este aviso de ZBE indica que no deberías circular por aquí. Elige otra zona o revisa las normas vigentes.
              </div>
            </div>
          ) : null}
          {zone.compatibility === "compatible" ? (
            <div className="alert alert-ok">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>Compatible con tu etiqueta.</strong> Según el dato disponible, tu distintivo encaja. Revisa siempre las normas vigentes.
              </div>
            </div>
          ) : null}
          {zone.compatibility === "caution" || zone.compatibility === "unknown" ? (
            <div className="alert alert-warn">
              <span aria-hidden="true">⚠</span>
              <div>
                <strong>Contrasta la ZBE.</strong> No hay un dato oficial fiable de etiquetas. Revisa la información local antes de ir.
              </div>
            </div>
          ) : null}
          {zone.status === "review" ? (
            <div className="alert alert-bad">
              <span aria-hidden="true">✕</span>
              <div>
                <strong>Zona marcada para revisar.</strong> Alguien no pudo aparcar o reportó un error. Úsala con cautela.
              </div>
            </div>
          ) : null}
          <div className="info-block">
            <strong>Días y horarios gratuitos</strong>
            {zone.freeDays}. {zone.freeHours}.
          </div>
          <div className="info-block">
            <strong>Restricciones</strong>
            {zone.restrictions.length ? zone.restrictions.join(" · ") : "Sin restricciones extra indicadas."}
          </div>
          <div className="info-block">
            <strong>Última confirmación</strong>
            {zone.confirmationText} · {zone.confirmationCount} confirmaciones. La app no promete plaza libre.
          </div>
          <div className="info-block">
            <strong>Comentarios de vecinos</strong>
            {zone.comments.length ? (
              zone.comments.map((comment) => (
                <div className="comment" key={comment.id}>
                  {comment.text}
                  <cite>{comment.author}</cite>
                </div>
              ))
            ) : (
              <p className="muted">Todavía no hay comentarios.</p>
            )}
          </div>
        </div>
        <div className="sheet-footer">
          <button className="btn btn-primary" type="button" onClick={onDirections} data-testid="btn-directions">
            Cómo llegar
          </button>
          <button className="btn btn-ghost" type="button" onClick={onReport} data-testid="btn-report">
            Reportar error
          </button>
        </div>
      </aside>
    </>
  );
}
