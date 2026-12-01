// src/features/gestion/components/HistorialTrabajos.tsx
// Historial de Trabajos: filtros de búsqueda y tabla compacta. Al tocar un
// trabajo se abre completo (la tarjeta la dibuja GestionPage, con Editar y Eliminar).
import { useMemo, useState, type ReactNode } from "react";
import type { TrabajoGestion } from "../services/gestionService";
import { enlaceGoogleMaps, puntoDesdeTexto } from "../utils/ubicacion";
import {
  FILTROS_VACIOS,
  RADIOS,
  filtrarTrabajos,
  hayFiltros,
  rangoEsteAnio,
  rangoEsteMes,
  rangoMesPasado,
  type FiltrosHistorial,
} from "../utils/filtros";

interface Props {
  trabajos: TrabajoGestion[];
  filtros: FiltrosHistorial;
  setFiltros: (f: FiltrosHistorial) => void;
  renderTrabajo: (t: TrabajoGestion) => ReactNode;
}

function fechaAR(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function archivosTexto(t: TrabajoGestion): string {
  const n = (tipo: string) => t.archivos.filter((a) => a.tipo === tipo).length;
  const f = n("foto");
  const v = n("video");
  const p = n("pdf");
  return [
    `${f} ${f === 1 ? "foto" : "fotos"}`,
    v ? `${v} ${v === 1 ? "video" : "videos"}` : "",
    p ? `${p} PDF` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function textoRadio(m: number): string {
  return m >= 1000 ? `${m / 1000} km` : `${m} m`;
}

export default function HistorialTrabajos({ trabajos, filtros, setFiltros, renderTrabajo }: Props) {
  const [abiertoId, setAbiertoId] = useState<number | null>(null);
  const cambiar = (parcial: Partial<FiltrosHistorial>) => setFiltros({ ...filtros, ...parcial });

  // Punto del filtro "cerca de" (o el motivo por el que no se pudo leer)
  const lugar = useMemo(() => {
    if (!filtros.enlace.trim()) return { centro: null, aviso: null };
    const r = puntoDesdeTexto(filtros.enlace);
    if (r === "corto") {
      return {
        centro: null,
        aviso: "Ese enlace corto no trae las coordenadas. Abrilo, esperá a que cargue el mapa y copiá el enlace largo.",
      };
    }
    if (!r) return { centro: null, aviso: "No encontré coordenadas en ese texto. Pegá el enlace de Google Maps del lugar." };
    return { centro: r, aviso: null };
  }, [filtros.enlace]);

  const personas = useMemo(
    () => [...new Set(trabajos.map((t) => t.creadoPorNombre))].sort((a, b) => a.localeCompare(b, "es")),
    [trabajos],
  );

  const resultado = useMemo(
    () => filtrarTrabajos(trabajos, filtros, lugar.centro),
    [trabajos, filtros, lugar.centro],
  );

  const filtrando = hayFiltros(filtros);
  const etiqueta = "block text-sm font-bold text-gray-800 mb-1";
  const campo =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-[15px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0062e3]";
  const atajo = "text-sm text-[#0062e3] font-bold underline";

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow border border-gray-200 p-5 sm:p-6">
        <label className={etiqueta} htmlFor="h-texto">Buscar</label>
        <input
          id="h-texto"
          className={campo}
          value={filtros.texto}
          onChange={(e) => cambiar({ texto: e.target.value })}
          placeholder="Bacheo, cuneta, San Martín… (busca en el trabajo y la descripción)"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto_minmax(0,1.3fr)] gap-4 mt-4">
          <div>
            <span className={etiqueta}>Fecha del trabajo</span>
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Desde"
                title="Desde"
                className={`${campo} min-w-0 flex-1 px-2`}
                value={filtros.desde}
                onChange={(e) => cambiar({ desde: e.target.value })}
              />
              <input
                type="date"
                aria-label="Hasta"
                title="Hasta"
                className={`${campo} min-w-0 flex-1 px-2`}
                value={filtros.hasta}
                onChange={(e) => cambiar({ hasta: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-x-3 mt-1">
              <button type="button" className={atajo} onClick={() => { const [d, h] = rangoEsteMes(); cambiar({ desde: d, hasta: h }); }}>
                Este mes
              </button>
              <button type="button" className={atajo} onClick={() => { const [d, h] = rangoMesPasado(); cambiar({ desde: d, hasta: h }); }}>
                Mes pasado
              </button>
              <button type="button" className={atajo} onClick={() => { const [d, h] = rangoEsteAnio(); cambiar({ desde: d, hasta: h }); }}>
                Este año
              </button>
            </div>
          </div>

          <div>
            <label className={etiqueta} htmlFor="h-cargado">Cargado por</label>
            <select
              id="h-cargado"
              className={campo}
              value={filtros.cargadoPor}
              onChange={(e) => cambiar({ cargadoPor: e.target.value })}
            >
              <option value="">Todos</option>
              {personas.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <span className={etiqueta}>Que tenga</span>
            <div className="flex gap-5 mt-2 text-[15px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={filtros.conVideo} onChange={(e) => cambiar({ conVideo: e.target.checked })} />
                Video
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={filtros.conPdf} onChange={(e) => cambiar({ conPdf: e.target.checked })} />
                PDF
              </label>
            </div>
          </div>

          <div>
            <label className={etiqueta} htmlFor="h-lugar">Cerca de un lugar</label>
            <input
              id="h-lugar"
              className={campo}
              value={filtros.enlace}
              onChange={(e) => cambiar({ enlace: e.target.value })}
              placeholder="Enlace de Google Maps"
            />
            <div className="flex items-center gap-2 mt-1 text-sm text-gray-600">
              a menos de
              <select
                aria-label="Distancia"
                className="border border-gray-300 rounded px-1 py-0.5 bg-white"
                value={filtros.radio}
                onChange={(e) => cambiar({ radio: Number(e.target.value) })}
              >
                {RADIOS.map((r) => (
                  <option key={r} value={r}>{textoRadio(r)}</option>
                ))}
              </select>
            </div>
            {lugar.aviso && <p className="mt-1 text-sm text-amber-700">{lugar.aviso}</p>}
          </div>
        </div>

        {filtrando && (
          <button
            type="button"
            className="mt-4 text-sm text-[#0062e3] font-bold underline"
            onClick={() => setFiltros(FILTROS_VACIOS)}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <p className="text-sm text-gray-600">
        {filtrando
          ? `${resultado.length} ${resultado.length === 1 ? "trabajo encontrado" : "trabajos encontrados"} de ${trabajos.length}`
          : `${trabajos.length} ${trabajos.length === 1 ? "trabajo" : "trabajos"} en total`}
      </p>

      {/* La tabla se ve siempre, aunque todavía no haya trabajos */}
      <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
        <div className="hidden sm:grid grid-cols-[110px_minmax(0,1fr)_180px_160px_70px] gap-3 px-4 py-2 text-sm font-bold text-gray-600 border-b border-gray-200 bg-gray-50">
          <span>Fecha</span>
          <span>Trabajo realizado</span>
          <span>Cargado por</span>
          <span>Archivos</span>
          <span>Mapa</span>
        </div>
        {resultado.length === 0 && (
          <p className="px-4 py-6 text-sm text-gray-500">
            {trabajos.length === 0
              ? "Todavía no hay trabajos cargados. Cuando se cargue el primero, va a aparecer acá."
              : "No hay trabajos con esos filtros."}
          </p>
        )}
        {resultado.map((t) => {
          const abierto = abiertoId === t.id;
          return (
            <div key={t.id} className="border-b border-gray-200 last:border-b-0">
              <div
                role="button"
                tabIndex={0}
                aria-expanded={abierto}
                onClick={() => setAbiertoId(abierto ? null : t.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setAbiertoId(abierto ? null : t.id);
                  }
                }}
                className={`grid grid-cols-1 sm:grid-cols-[110px_minmax(0,1fr)_180px_160px_70px] gap-x-3 gap-y-0.5 px-4 py-3 text-[15px] cursor-pointer hover:bg-blue-50 ${abierto ? "bg-blue-50" : ""}`}
              >
                <span className="text-gray-700">{fechaAR(t.fechaTrabajo)}</span>
                <span className="text-[#0062e3] font-bold break-words min-w-0">
                  {abierto ? "▾ " : "▸ "}
                  {t.titulo}
                </span>
                <span className="text-gray-700 text-sm sm:text-[15px]">{t.creadoPorNombre}</span>
                <span className="text-gray-700 text-sm sm:text-[15px]">{archivosTexto(t)}</span>
                <a
                  href={enlaceGoogleMaps({ lat: t.lat, lng: t.lng })}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-[#0062e3] font-bold underline text-sm"
                >
                  Ver
                </a>
              </div>
              {abierto && <div className="px-3 pb-3 bg-blue-50">{renderTrabajo(t)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
