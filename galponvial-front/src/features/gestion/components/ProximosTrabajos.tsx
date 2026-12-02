// src/features/gestion/components/ProximosTrabajos.tsx
// Próximos Trabajos: lo que hay que hacer, con prioridad, fecha prevista, estado,
// ubicación, fotos y PDF opcionales. "Pasar a realizado" abre Nuevo trabajo con los
// datos cargados (lo maneja GestionPage con onRealizar).
// modo "cargar" (botón Próximos Trabajos): solo el formulario de alta; al guardar o
// cancelar avisa con onListo. modo "listado" (Listado de Próximos Trabajos): pestañas y
// tarjetas con Pasar a realizado, Editar y Eliminar.
// Cargar y editar: super admin y gestion:read. Eliminar y quitar archivos: solo super admin.
import { useCallback, useEffect, useState } from "react";
import {
  crearProximo,
  editarProximo,
  eliminarProximo,
  listarProximos,
  mensajeDeError,
  urlArchivo,
  type EstadoProximo,
  type Prioridad,
  type ProximoGestion,
} from "../services/gestionService";
import { achicarFoto } from "../utils/imagen";
import { enlaceGoogleMaps, puntoDesdeTexto, textoPunto, type Punto } from "../utils/ubicacion";

const MB = 1024 * 1024;
const MAX_FOTOS = 10;
const MAX_PDFS = 5;
const MAX_PDF_BYTES = 10 * MB;
const TITULO_MAX = 150;
const DESCRIPCION_MAX = 5000;

const PRIORIDADES: { valor: Prioridad; texto: string }[] = [
  { valor: "alta", texto: "Alta" },
  { valor: "media", texto: "Media" },
  { valor: "baja", texto: "Baja" },
];
const ESTADOS: { valor: EstadoProximo; texto: string }[] = [
  { valor: "pendiente", texto: "Pendiente" },
  { valor: "en_curso", texto: "En curso" },
];
const BORDE: Record<Prioridad, string> = {
  alta: "border-l-red-600",
  media: "border-l-amber-500",
  baja: "border-l-gray-400",
};
const COLOR_PRIORIDAD: Record<Prioridad, string> = {
  alta: "text-red-700",
  media: "text-amber-700",
  baja: "text-gray-600",
};

type Pestana = "pendiente" | "en_curso" | "todos";

interface Adjunto {
  clave: string;
  file: File;
  vista: string;
}

let contador = 0;
function nuevaClave(): string {
  contador += 1;
  return `p-${Date.now()}-${contador}`;
}

function fechaAR(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function fechaHoraAR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function tamano(bytes: number): string {
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface Props {
  modo: "cargar" | "listado";
  esSuper: boolean;
  onRealizar: (p: ProximoGestion) => void;
  // Solo en modo "cargar": al guardar (con el mensaje) o al cancelar (null)
  onListo?: (mensaje: string | null) => void;
}

export default function ProximosTrabajos({ modo, esSuper, onRealizar, onListo }: Props) {
  const [lista, setLista] = useState<ProximoGestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("pendiente");
  const [exito, setExito] = useState<string | null>(null);

  // Formulario (nuevo o edición)
  const [abierto, setAbierto] = useState(modo === "cargar");
  const [editando, setEditando] = useState<ProximoGestion | null>(null);
  const [titulo, setTitulo] = useState("");
  const [prioridad, setPrioridad] = useState<Prioridad>("media");
  const [fechaPrevista, setFechaPrevista] = useState("");
  const [estado, setEstado] = useState<EstadoProximo>("pendiente");
  const [descripcion, setDescripcion] = useState("");
  const [punto, setPunto] = useState<Punto | null>(null);
  const [enlace, setEnlace] = useState("");
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [fotos, setFotos] = useState<Adjunto[]>([]);
  const [pdfs, setPdfs] = useState<Adjunto[]>([]);
  const [quitarIds, setQuitarIds] = useState<number[]>([]);
  const [preparando, setPreparando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  // Eliminar
  const [confirmarBorrar, setConfirmarBorrar] = useState<number | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setErrorLista(null);
    try {
      setLista(await listarProximos());
    } catch (e) {
      setErrorLista(mensajeDeError(e, "No se pudieron cargar los próximos trabajos."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
    // Los enlaces de las fotos vencen a las 2 horas: se renuevan al volver a la pestaña
    let cargadoEn = Date.now();
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - cargadoEn > 90 * 60 * 1000) {
        cargadoEn = Date.now();
        void recargar();
      }
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [recargar]);

  const guardadosDe = (tipo: "foto" | "pdf") =>
    (editando?.archivos ?? []).filter((a) => a.tipo === tipo && !quitarIds.includes(a.id));

  const limpiar = () => {
    fotos.forEach((a) => URL.revokeObjectURL(a.vista));
    pdfs.forEach((a) => URL.revokeObjectURL(a.vista));
    setEditando(null);
    setTitulo("");
    setPrioridad("media");
    setFechaPrevista("");
    setEstado("pendiente");
    setDescripcion("");
    setPunto(null);
    setEnlace("");
    setAvisoUbicacion(null);
    setFotos([]);
    setPdfs([]);
    setQuitarIds([]);
    setErrorForm(null);
    setProgreso(0);
  };

  const abrirEdicion = (p: ProximoGestion) => {
    limpiar();
    setExito(null);
    setConfirmarBorrar(null);
    setEditando(p);
    setTitulo(p.titulo);
    setPrioridad(p.prioridad);
    setFechaPrevista(p.fechaPrevista ?? "");
    setEstado(p.estado);
    setDescripcion(p.descripcion ?? "");
    setPunto(p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng } : null);
    setAbierto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cerrar = () => {
    limpiar();
    setAbierto(false);
  };

  // Cancelar: en modo "cargar" vuelve al Listado de Próximos Trabajos
  const cancelar = () => {
    cerrar();
    if (modo === "cargar") onListo?.(null);
  };

  const usarMiUbicacion = () => {
    setAvisoUbicacion(null);
    if (!("geolocation" in navigator)) {
      setAvisoUbicacion("Este navegador no puede dar la ubicación. Pegá el enlace de Google Maps.");
      return;
    }
    setBuscandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscandoGps(false);
        setPunto({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setEnlace("");
      },
      (err) => {
        setBuscandoGps(false);
        setAvisoUbicacion(
          err.code === err.PERMISSION_DENIED
            ? "No se dio permiso para usar la ubicación. Habilitalo en el navegador o pegá el enlace de Google Maps."
            : "No se pudo obtener la ubicación. Probá de nuevo o pegá el enlace de Google Maps.",
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  const alCambiarEnlace = (texto: string) => {
    setEnlace(texto);
    setAvisoUbicacion(null);
    if (!texto.trim()) return;
    const r = puntoDesdeTexto(texto);
    if (r === "corto") {
      setAvisoUbicacion("Ese enlace corto no trae las coordenadas. Abrilo, esperá a que cargue el mapa y copiá el enlace largo.");
    } else if (!r) {
      setAvisoUbicacion("No encontré coordenadas en ese texto. Pegá el enlace de Google Maps del lugar.");
    } else {
      setPunto(r);
    }
  };

  const agregarFotos = async (archivos: FileList | null) => {
    if (!archivos?.length) return;
    setErrorForm(null);
    if (fotos.length + guardadosDe("foto").length + archivos.length > MAX_FOTOS) {
      setErrorForm(`Hasta ${MAX_FOTOS} fotos por próximo trabajo.`);
      return;
    }
    setPreparando(true);
    try {
      const nuevas: Adjunto[] = [];
      for (const f of Array.from(archivos)) {
        const chica = await achicarFoto(f);
        nuevas.push({ clave: nuevaClave(), file: chica, vista: URL.createObjectURL(chica) });
      }
      setFotos((prev) => [...prev, ...nuevas]);
    } catch (e) {
      setErrorForm(e instanceof Error ? e.message : "No se pudo preparar una foto.");
    } finally {
      setPreparando(false);
    }
  };

  const agregarPdfs = (archivos: FileList | null) => {
    if (!archivos?.length) return;
    setErrorForm(null);
    const nuevos = Array.from(archivos);
    if (pdfs.length + guardadosDe("pdf").length + nuevos.length > MAX_PDFS) {
      setErrorForm(`Hasta ${MAX_PDFS} PDF por próximo trabajo.`);
      return;
    }
    for (const f of nuevos) {
      if (!(f.type === "application/pdf" || /\.pdf$/i.test(f.name))) {
        setErrorForm(`"${f.name}" no es un PDF.`);
        return;
      }
      if (f.size > MAX_PDF_BYTES) {
        setErrorForm(`"${f.name}" pesa ${tamano(f.size)}; el máximo es 10 MB.`);
        return;
      }
    }
    setPdfs((prev) => [...prev, ...nuevos.map((f) => ({ clave: nuevaClave(), file: f, vista: URL.createObjectURL(f) }))]);
  };

  const quitarNuevo = (setter: (fn: (prev: Adjunto[]) => Adjunto[]) => void, clave: string) =>
    setter((prev) => {
      const a = prev.find((x) => x.clave === clave);
      if (a) URL.revokeObjectURL(a.vista);
      return prev.filter((x) => x.clave !== clave);
    });

  const guardar = async () => {
    setErrorForm(null);
    const t = titulo.replace(/\s+/g, " ").trim();
    if (!t) return setErrorForm("Completá qué hay que hacer.");
    const datos = {
      titulo: t,
      descripcion: descripcion.trim(),
      prioridad,
      fechaPrevista,
      estado,
      lat: punto?.lat ?? null,
      lng: punto?.lng ?? null,
      fotos: fotos.map((a) => a.file),
      pdfs: pdfs.map((a) => a.file),
    };
    setGuardando(true);
    setProgreso(0);
    try {
      if (editando) {
        await editarProximo(editando.id, datos, quitarIds, setProgreso);
      } else {
        await crearProximo(datos, setProgreso);
      }
      const eraEdicion = editando !== null;
      const mensaje =
        (eraEdicion ? "Cambios guardados." : "Próximo trabajo agregado.") +
        " Se avisó al super admin y a María José en Notificaciones › Gestión.";
      cerrar();
      if (modo === "cargar") {
        onListo?.(mensaje);
        return;
      }
      setExito(mensaje);
      await recargar();
    } catch (e) {
      setErrorForm(mensajeDeError(e, "No se pudo guardar el próximo trabajo."));
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async (p: ProximoGestion) => {
    setErrorBorrar(null);
    setBorrando(true);
    try {
      await eliminarProximo(p.id);
      setConfirmarBorrar(null);
      setExito(`Próximo trabajo "${p.titulo}" eliminado. Se avisó al super admin y a María José en Notificaciones › Gestión.`);
      await recargar();
    } catch (e) {
      setErrorBorrar(mensajeDeError(e, "No se pudo eliminar el próximo trabajo."));
    } finally {
      setBorrando(false);
    }
  };

  const visibles = lista.filter((p) => pestana === "todos" || p.estado === pestana);
  const cuenta = (e: EstadoProximo) => lista.filter((p) => p.estado === e).length;
  const ocupado = guardando || preparando;

  const etiqueta = "block text-sm font-bold text-gray-800 mb-1";
  const campo =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-[15px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0062e3]";
  const ayuda = "text-xs text-gray-500 mt-1 mb-4";
  const cajaAdjuntos = "border-2 border-dashed border-gray-400 rounded-xl p-3 flex flex-wrap gap-3 items-center bg-gray-50";
  const botonAgregar =
    "w-24 h-20 border-2 border-dashed border-[#0062e3] rounded-lg text-[#0062e3] font-bold text-sm flex items-center justify-center text-center bg-white cursor-pointer hover:bg-blue-50";
  const cruz =
    "absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 text-xs font-bold flex items-center justify-center";
  const pastilla = (activa: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-bold border ${activa ? "bg-[#0062e3] text-white border-[#0062e3]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`;

  // Archivos ya guardados en la edición: el super admin los puede marcar para quitar
  const guardadosEnForm = (tipo: "foto" | "pdf") =>
    (editando?.archivos ?? [])
      .filter((a) => a.tipo === tipo)
      .map((a) => {
        const sale = quitarIds.includes(a.id);
        return (
          <div key={`g-${a.id}`} className="relative" title={a.nombreOriginal}>
            {tipo === "foto" ? (
              <img src={urlArchivo(a)} alt={a.nombreOriginal} className={`w-24 h-20 object-cover rounded-lg ${sale ? "opacity-40" : ""}`} />
            ) : (
              <div className={`bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px] ${sale ? "opacity-40" : ""}`}>
                <span className="font-bold text-red-700">PDF</span> <span className="break-all">{a.nombreOriginal}</span>
              </div>
            )}
            {sale && (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-white/70 text-xs font-bold text-red-700">
                Se quita
              </span>
            )}
            {esSuper && (
              <button
                type="button"
                title={sale ? "No quitar" : "Quitar al guardar"}
                className={sale ? cruz.replace("bg-red-600", "bg-gray-600") : cruz}
                onClick={() => setQuitarIds((prev) => (prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]))}
                disabled={guardando}
              >
                {sale ? "↺" : "✕"}
              </button>
            )}
          </div>
        );
      });

  return (
    <div className="space-y-4">
      {exito && (
        <div className="bg-emerald-50 border border-emerald-500 text-emerald-800 rounded-lg px-4 py-3 text-sm font-medium">{exito}</div>
      )}

      {abierto ? (
        <div className="bg-white rounded-xl shadow border-2 border-[#0062e3] p-5 sm:p-6">
          <p className="text-xl font-bold text-gray-900 mb-4 break-words">
            {editando ? `Editar próximo trabajo: ${editando.titulo}` : "Nuevo próximo trabajo"}
          </p>
          {editando && !esSuper && (
            <p className="mb-4 bg-blue-50 border border-blue-300 text-blue-900 rounded-lg px-3 py-2 text-sm">
              Podés cambiar los datos y agregar archivos. Para quitar un archivo, pedíselo al super admin.
            </p>
          )}

          <label className={etiqueta} htmlFor="p-titulo">Qué hay que hacer</label>
          <input
            id="p-titulo"
            className={campo}
            value={titulo}
            maxLength={TITULO_MAX}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ej.: Bacheo en av. San Martín y 9"
          />
          <p className={ayuda}>Obligatorio · hasta {TITULO_MAX} caracteres</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
            <div>
              <label className={etiqueta} htmlFor="p-prioridad">Prioridad</label>
              <select id="p-prioridad" className={campo} value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
                {PRIORIDADES.map((p) => (
                  <option key={p.valor} value={p.valor}>{p.texto}</option>
                ))}
              </select>
              <p className={ayuda}>Alta, media o baja</p>
            </div>
            <div>
              <label className={etiqueta} htmlFor="p-fecha">Fecha prevista</label>
              <input id="p-fecha" type="date" className={campo} value={fechaPrevista} onChange={(e) => setFechaPrevista(e.target.value)} />
              <p className={ayuda}>Opcional</p>
            </div>
            <div>
              <label className={etiqueta} htmlFor="p-estado">Estado</label>
              <select id="p-estado" className={campo} value={estado} onChange={(e) => setEstado(e.target.value as EstadoProximo)}>
                {ESTADOS.map((s) => (
                  <option key={s.valor} value={s.valor}>{s.texto}</option>
                ))}
              </select>
              <p className={ayuda}>Cuando se termine, usá "Pasar a realizado"</p>
            </div>
          </div>

          <label className={etiqueta} htmlFor="p-descripcion">Detalle</label>
          <textarea
            id="p-descripcion"
            className={campo}
            rows={3}
            maxLength={DESCRIPCION_MAX}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Materiales, quién lo pidió, qué hay que tener en cuenta…"
          />
          <p className={ayuda}>Opcional</p>

          <span className={etiqueta}>Ubicación</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={usarMiUbicacion}
              disabled={buscandoGps || ocupado}
              className="bg-white text-[#0062e3] border-2 border-[#0062e3] rounded-lg px-4 py-2 font-bold text-sm disabled:opacity-50"
            >
              {buscandoGps ? "Buscando ubicación…" : "Usar mi ubicación"}
            </button>
            <span className="text-sm text-gray-500">o pegá el enlace de Google Maps:</span>
          </div>
          <input
            className={`${campo} mt-2`}
            value={enlace}
            onChange={(e) => alCambiarEnlace(e.target.value)}
            placeholder="Enlace de Google Maps del lugar"
          />
          {punto && (
            <div className="mt-2 flex flex-wrap items-center gap-2 bg-emerald-50 border border-emerald-500 text-emerald-800 rounded-lg px-3 py-2 text-sm">
              Punto guardado: {textoPunto(punto)} ·
              <a href={enlaceGoogleMaps(punto)} target="_blank" rel="noreferrer" className="text-[#0062e3] font-bold underline">
                Ver en Google Maps
              </a>
              ·
              <button type="button" className="text-red-700 font-bold underline" onClick={() => { setPunto(null); setEnlace(""); }}>
                Quitar ubicación
              </button>
            </div>
          )}
          {avisoUbicacion && <p className="mt-2 text-sm text-amber-700">{avisoUbicacion}</p>}
          <p className={ayuda}>Opcional</p>

          <span className={etiqueta}>Fotos</span>
          <div className={cajaAdjuntos}>
            <label className={botonAgregar}>
              {preparando ? "Preparando…" : <>+ Agregar<br />fotos</>}
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                disabled={ocupado}
                onChange={(e) => {
                  void agregarFotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {guardadosEnForm("foto")}
            {fotos.map((a) => (
              <div key={a.clave} className="relative">
                <img src={a.vista} alt={a.file.name} className="w-24 h-20 object-cover rounded-lg" />
                <button type="button" title="Quitar" className={cruz} onClick={() => quitarNuevo(setFotos, a.clave)} disabled={guardando}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          <p className={ayuda}>Opcional · hasta {MAX_FOTOS} · por ejemplo, cómo está el lugar ahora</p>

          <span className={etiqueta}>PDF</span>
          <div className={cajaAdjuntos}>
            <label className={botonAgregar}>
              + Agregar<br />PDF
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                hidden
                disabled={ocupado}
                onChange={(e) => {
                  agregarPdfs(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {guardadosEnForm("pdf")}
            {pdfs.map((a) => (
              <div key={a.clave} className="relative bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px]">
                <span className="font-bold text-red-700">PDF</span> <span className="break-all">{a.file.name}</span>
                <span className="text-gray-500"> · {tamano(a.file.size)}</span>
                <button type="button" title="Quitar" className={cruz} onClick={() => quitarNuevo(setPdfs, a.clave)} disabled={guardando}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          <p className={ayuda}>Opcional · hasta {MAX_PDFS} · hasta 10 MB cada uno · por ejemplo, un presupuesto o un pedido</p>

          {errorForm && (
            <div className="mb-3 bg-red-50 border border-red-400 text-red-700 rounded-lg px-3 py-2 text-sm font-medium">{errorForm}</div>
          )}
          {guardando && (
            <div className="mb-3">
              <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-[#0062e3] transition-all" style={{ width: `${progreso}%` }} />
              </div>
              <p className="text-sm text-gray-600 mt-1">{progreso < 100 ? `Subiendo… ${progreso}%` : "Guardando…"} No cierres esta página.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-3 justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={cancelar}
              className="bg-gray-400 hover:bg-gray-500 text-white font-bold px-5 py-2.5 rounded-lg disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void guardar()}
              className="bg-[#0062e3] hover:bg-[#0050b8] text-white font-bold px-5 py-2.5 rounded-lg disabled:opacity-50"
            >
              {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Agregar próximo trabajo"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={pastilla(pestana === "pendiente")} onClick={() => setPestana("pendiente")}>
              Pendientes ({cuenta("pendiente")})
            </button>
            <button type="button" className={pastilla(pestana === "en_curso")} onClick={() => setPestana("en_curso")}>
              En curso ({cuenta("en_curso")})
            </button>
            <button type="button" className={pastilla(pestana === "todos")} onClick={() => setPestana("todos")}>
              Todos ({lista.length})
            </button>
          </div>

          {cargando ? (
            <p className="text-gray-400 text-sm">Cargando próximos trabajos…</p>
          ) : errorLista ? (
            <p className="text-red-500 text-sm">{errorLista}</p>
          ) : visibles.length === 0 ? (
            <div className="bg-white rounded-xl shadow border border-gray-200 p-6 text-gray-500 text-sm">
              {lista.length === 0
                ? 'Todavía no hay próximos trabajos. Cargá el primero desde el botón "Próximos Trabajos".'
                : pestana === "en_curso"
                  ? "No hay trabajos en curso."
                  : "No hay trabajos pendientes."}
            </div>
          ) : (
            visibles.map((p) => (
              <div key={p.id} className={`bg-white rounded-xl shadow border border-gray-200 border-l-8 ${BORDE[p.prioridad]} p-4 sm:p-5`}>
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="min-w-0">
                    <p className="text-[#0062e3] font-bold text-lg break-words">{p.titulo}</p>
                    <p className="text-sm text-gray-600 mt-0.5 flex flex-wrap gap-x-2">
                      <span>{p.fechaPrevista ? `Previsto: ${fechaAR(p.fechaPrevista)}` : "Sin fecha"}</span>
                      <span>·</span>
                      <span className={`font-bold ${COLOR_PRIORIDAD[p.prioridad]}`}>
                        Prioridad {PRIORIDADES.find((x) => x.valor === p.prioridad)?.texto.toLowerCase()}
                      </span>
                      <span>·</span>
                      <span className={p.estado === "en_curso" ? "font-bold text-blue-700" : ""}>
                        {ESTADOS.find((x) => x.valor === p.estado)?.texto}
                      </span>
                      {p.lat !== null && p.lng !== null && (
                        <>
                          <span>·</span>
                          <a
                            href={enlaceGoogleMaps({ lat: p.lat, lng: p.lng })}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#0062e3] font-bold underline"
                          >
                            Ver en Google Maps
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onRealizar(p)}
                      disabled={borrando}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50"
                    >
                      ✓ Pasar a realizado
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirEdicion(p)}
                      disabled={borrando}
                      className="bg-white text-[#0062e3] border-2 border-[#0062e3] hover:bg-blue-50 rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50"
                    >
                      Editar
                    </button>
                    {esSuper && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorBorrar(null);
                          setConfirmarBorrar(p.id);
                        }}
                        disabled={borrando}
                        className="bg-white text-red-700 border-2 border-red-600 hover:bg-red-50 rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                </div>

                {confirmarBorrar === p.id && (
                  <div className="mt-3 bg-red-50 border-2 border-red-500 rounded-lg p-4">
                    <p className="font-bold text-red-800 break-words">¿Eliminar "{p.titulo}"?</p>
                    <p className="text-sm text-red-700 mt-1">
                      Se borra el próximo trabajo
                      {p.archivos.length > 0 ? ` y ${p.archivos.length === 1 ? "su archivo" : `sus ${p.archivos.length} archivos`}` : ""}.
                      Si ya se hizo, usá "Pasar a realizado" en lugar de eliminar.
                    </p>
                    {errorBorrar && <p className="text-sm text-red-700 font-bold mt-2">{errorBorrar}</p>}
                    <div className="flex flex-wrap gap-3 mt-3">
                      <button
                        type="button"
                        disabled={borrando}
                        onClick={() => setConfirmarBorrar(null)}
                        className="bg-gray-400 hover:bg-gray-500 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={borrando}
                        onClick={() => void eliminar(p)}
                        className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50"
                      >
                        {borrando ? "Eliminando…" : "Eliminar"}
                      </button>
                    </div>
                  </div>
                )}

                {p.descripcion && <p className="text-[15px] text-gray-800 mt-2 whitespace-pre-line">{p.descripcion}</p>}
                {p.archivos.length > 0 && (
                  <div className="flex flex-wrap gap-3 mt-3 items-center">
                    {p.archivos
                      .filter((a) => a.tipo === "foto")
                      .map((a) => (
                        <a key={a.id} href={urlArchivo(a)} target="_blank" rel="noreferrer" title={a.nombreOriginal}>
                          <img src={urlArchivo(a)} alt={a.nombreOriginal} loading="lazy" className="w-28 h-20 object-cover rounded-lg hover:opacity-90" />
                        </a>
                      ))}
                    {p.archivos
                      .filter((a) => a.tipo === "pdf")
                      .map((a) => (
                        <a
                          key={a.id}
                          href={urlArchivo(a)}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                        >
                          <span className="font-bold text-red-700">PDF</span> {a.nombreOriginal}
                        </a>
                      ))}
                  </div>
                )}
                <p className="text-sm text-gray-500 mt-2">
                  Cargado por {p.creadoPorNombre} · {fechaHoraAR(p.created_at)}
                  {p.editadoPorNombre && p.editadoAt ? ` · Editado por ${p.editadoPorNombre} · ${fechaHoraAR(p.editadoAt)}` : ""}
                </p>
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
}
