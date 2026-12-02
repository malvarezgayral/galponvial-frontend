// src/features/gestion/components/HistorialProximos.tsx
// Historial de Próximos Trabajos: filtros de búsqueda y tabla compacta sobre los
// próximos abiertos (pendientes y en curso). Los ya realizados están en Historial de
// Trabajos. Al tocar una fila se abre la tarjeta completa (la dibuja ProximosTrabajos,
// con Pasar a realizado, Editar y Eliminar).
import { useMemo, useState, type ReactNode } from "react";
import type { ProximoGestion } from "../services/gestionService";
import { enlaceGoogleMaps, puntoDesdeTexto } from "../utils/ubicacion";
import { RADIOS, rangoEsteMes } from "../utils/filtros";
import {
  FILTROS_PROXIMOS_VACIOS,
  estaVencido,
  filtrarProximos,
  hayFiltrosProximos,
  hoyIso,
  rangoEstaSemana,
  type FiltrosProximos,
} from "../utils/filtrosProximos";

interface Props {
  proximos: ProximoGestion[];
  filtros: FiltrosProximos;
  setFiltros: (f: FiltrosProximos) => void;
  renderProximo: (p: ProximoGestion) => ReactNode;
}

const TEXTO_PRIORIDAD = { alta: "Alta", media: "Media", baja: "Baja" } as const;
const COLOR_PRIORIDAD = {
  alta: "bg-red-100 text-red-800",
  media: "bg-amber-100 text-amber-800",
  baja: "bg-gray-100 text-gray-700",
} as const;

function fechaAR(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function archivosTexto(p: ProximoGestion): string {
  const f = p.archivos.filter((a) => a.tipo === "foto").length;
  const d = p.archivos.filter((a) => a.tipo === "pdf").length;
  const partes = [f ? `${f} ${f === 1 ? "foto" : "fotos"}` : "", d ? `${d} PDF` : ""].filter(Boolean);
  return partes.length ? partes.join(", ") : "—";
}

function textoRadio(m: number): string {
  return m >= 1000 ? `${m / 1000} km` : `${m} m`;
}

const COLUMNAS = "sm:grid-cols-[80px_minmax(0,1fr)_150px_90px_160px_110px_50px]";

export default function HistorialProximos({ proximos, filtros, setFiltros, renderProximo }: Props) {
  const [abiertoId, setAbiertoId] = useState<number | null>(null);
  const cambiar = (parcial: Partial<FiltrosProximos>) => setFiltros({ ...filtros, ...parcial });
  const hoy = hoyIso();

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
    () => [...new Set(proximos.map((p) => p.creadoPorNombre))].sort((a, b) => a.localeCompare(b, "es")),
    [proximos],
  );

  const resultado = useMemo(
    () => filtrarProximos(proximos, filtros, lugar.centro, hoy),
    [proximos, filtros, lugar.centro, hoy],
  );

  const vencidosTotal = proximos.filter((p) => estaVencido(p, hoy)).length;
  const filtrando = hayFiltrosProximos(filtros);
  const etiqueta = "block text-sm font-bold text-gray-800 mb-1";
  const campo =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-[15px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0062e3]";
  const atajo = "text-sm text-[#0062e3] font-bold underline";
  const atajoActivo = "text-sm font-bold rounded px-1.5 bg-[#0062e3] text-white";

  // Atajos de fecha prevista: se excluyen entre sí
  const sinAtajos = { desde: "", hasta: "", vencidos: false, sinFecha: false };
  const [semanaDesde, semanaHasta] = rangoEstaSemana();
  const [mesDesde, mesHasta] = rangoEsteMes();
  const esRango = (d: string, h: string) => filtros.desde === d && filtros.hasta === h;

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Acá están los próximos trabajos abiertos (pendientes y en curso). Los que ya se hicieron están en Historial de
        Trabajos.
      </p>

      <div className="bg-white rounded-xl shadow border border-gray-200 p-5 sm:p-6">
        <label className={etiqueta} htmlFor="hp-texto">Buscar</label>
        <input
          id="hp-texto"
          className={campo}
          value={filtros.texto}
          onChange={(e) => cambiar({ texto: e.target.value })}
          placeholder="Bacheo, cuneta, San Martín… (busca en qué hay que hacer y el detalle)"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <div>
            <label className={etiqueta} htmlFor="hp-prioridad">Prioridad</label>
            <select
              id="hp-prioridad"
              className={campo}
              value={filtros.prioridad}
              onChange={(e) => cambiar({ prioridad: e.target.value as FiltrosProximos["prioridad"] })}
            >
              <option value="">Todas</option>
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="baja">Baja</option>
            </select>
          </div>
          <div>
            <label className={etiqueta} htmlFor="hp-estado">Estado</label>
            <select
              id="hp-estado"
              className={campo}
              value={filtros.estado}
              onChange={(e) => cambiar({ estado: e.target.value as FiltrosProximos["estado"] })}
            >
              <option value="">Todos</option>
              <option value="pendiente">Pendiente</option>
              <option value="en_curso">En curso</option>
            </select>
          </div>
          <div>
            <label className={etiqueta} htmlFor="hp-cargado">Cargado por</label>
            <select
              id="hp-cargado"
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
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[15px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={filtros.conFoto} onChange={(e) => cambiar({ conFoto: e.target.checked })} />
                Foto
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={filtros.conPdf} onChange={(e) => cambiar({ conPdf: e.target.checked })} />
                PDF
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filtros.conUbicacion}
                  onChange={(e) => cambiar({ conUbicacion: e.target.checked })}
                />
                Ubicación
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div>
            <span className={etiqueta}>Fecha prevista</span>
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Desde"
                title="Desde"
                className={`${campo} min-w-0 flex-1 px-2`}
                value={filtros.desde}
                onChange={(e) => cambiar({ desde: e.target.value, vencidos: false, sinFecha: false })}
              />
              <input
                type="date"
                aria-label="Hasta"
                title="Hasta"
                className={`${campo} min-w-0 flex-1 px-2`}
                value={filtros.hasta}
                onChange={(e) => cambiar({ hasta: e.target.value, vencidos: false, sinFecha: false })}
              />
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
              <button
                type="button"
                className={
                  filtros.vencidos
                    ? "text-sm font-bold rounded px-1.5 bg-red-600 text-white"
                    : "text-sm text-red-700 font-bold underline"
                }
                onClick={() => cambiar({ ...sinAtajos, vencidos: !filtros.vencidos })}
              >
                Vencidos ({vencidosTotal})
              </button>
              <button
                type="button"
                className={esRango(semanaDesde, semanaHasta) ? atajoActivo : atajo}
                onClick={() => cambiar({ ...sinAtajos, desde: semanaDesde, hasta: semanaHasta })}
              >
                Esta semana
              </button>
              <button
                type="button"
                className={esRango(mesDesde, mesHasta) ? atajoActivo : atajo}
                onClick={() => cambiar({ ...sinAtajos, desde: mesDesde, hasta: mesHasta })}
              >
                Este mes
              </button>
              <button
                type="button"
                className={filtros.sinFecha ? atajoActivo : atajo}
                onClick={() => cambiar({ ...sinAtajos, sinFecha: !filtros.sinFecha })}
              >
                Sin fecha
              </button>
            </div>
          </div>

          <div>
            <label className={etiqueta} htmlFor="hp-lugar">Cerca de un lugar</label>
            <input
              id="hp-lugar"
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
            onClick={() => setFiltros(FILTROS_PROXIMOS_VACIOS)}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <p className="text-sm text-gray-600">
        {filtrando
          ? `${resultado.length} ${resultado.length === 1 ? "próximo encontrado" : "próximos encontrados"} de ${proximos.length}`
          : `${proximos.length} ${proximos.length === 1 ? "próximo trabajo abierto" : "próximos trabajos abiertos"} en total`}
      </p>

      {/* La tabla se ve siempre, aunque todavía no haya próximos */}
      <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
        <div className={`hidden sm:grid ${COLUMNAS} gap-3 px-4 py-2 text-sm font-bold text-gray-600 border-b border-gray-200 bg-gray-50`}>
          <span>Prioridad</span>
          <span>Qué hay que hacer</span>
          <span>Fecha prevista</span>
          <span>Estado</span>
          <span>Cargado por</span>
          <span>Archivos</span>
          <span>Mapa</span>
        </div>
        {resultado.length === 0 && (
          <p className="px-4 py-6 text-sm text-gray-500">
            {proximos.length === 0
              ? "Todavía no hay próximos trabajos abiertos. Cuando se cargue el primero, va a aparecer acá."
              : "No hay próximos trabajos con esos filtros."}
          </p>
        )}
        {resultado.map((p) => {
          const abierto = abiertoId === p.id;
          const vencido = estaVencido(p, hoy);
          return (
            <div key={p.id} className="border-b border-gray-200 last:border-b-0">
              <div
                role="button"
                tabIndex={0}
                aria-expanded={abierto}
                onClick={() => setAbiertoId(abierto ? null : p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setAbiertoId(abierto ? null : p.id);
                  }
                }}
                className={`grid grid-cols-1 ${COLUMNAS} gap-x-3 gap-y-0.5 px-4 py-3 text-[15px] cursor-pointer hover:bg-blue-50 ${abierto ? "bg-blue-50" : ""}`}
              >
                <span>
                  <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${COLOR_PRIORIDAD[p.prioridad]}`}>
                    {TEXTO_PRIORIDAD[p.prioridad]}
                  </span>
                </span>
                <span className="text-[#0062e3] font-bold break-words min-w-0">
                  {abierto ? "▾ " : "▸ "}
                  {p.titulo}
                </span>
                <span className={vencido ? "text-red-700 font-bold" : "text-gray-700"}>
                  {p.fechaPrevista ? `${fechaAR(p.fechaPrevista)}${vencido ? " · vencido" : ""}` : "Sin fecha"}
                </span>
                <span className={p.estado === "en_curso" ? "text-blue-700 font-bold" : "text-gray-700"}>
                  {p.estado === "en_curso" ? "En curso" : "Pendiente"}
                </span>
                <span className="text-gray-700 text-sm sm:text-[15px]">{p.creadoPorNombre}</span>
                <span className="text-gray-700 text-sm sm:text-[15px]">{archivosTexto(p)}</span>
                {p.lat !== null && p.lng !== null ? (
                  <a
                    href={enlaceGoogleMaps({ lat: p.lat, lng: p.lng })}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[#0062e3] font-bold underline text-sm"
                  >
                    Ver
                  </a>
                ) : (
                  <span className="text-gray-400 text-sm">—</span>
                )}
              </div>
              {abierto && <div className="px-3 pb-3 bg-blue-50">{renderProximo(p)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
