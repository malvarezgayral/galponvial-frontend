// src/features/gestion/components/ProyectosGestion.tsx
// Proyectos: obras grandes a las que se les van subiendo entregas (parcial, final o
// "cómo se vería") con fotos, videos, PDF, Word y Excel.
// Crear, editar y subir entregas: super admin y gestion:read.
// Eliminar proyectos, entregas y archivos: solo super admin (también lo controla el back).
import { useCallback, useEffect, useState } from "react";
import {
  crearEntrega,
  crearProyecto,
  editarEntrega,
  editarProyecto,
  eliminarEntrega,
  eliminarProyecto,
  listarProyectos,
  mensajeDeError,
  urlArchivo,
  type ArchivoProyecto,
  type EntregaProyecto,
  type EstadoProyecto,
  type ProyectoGestion,
  type TipoArchivoProyecto,
  type TipoEntrega,
} from "../services/gestionService";
import { achicarFoto } from "../utils/imagen";
import { enlaceGoogleMaps, puntoDesdeTexto, textoPunto, type Punto } from "../utils/ubicacion";

const MB = 1024 * 1024;
const MAX_FOTOS = 30;
const MAX_VIDEOS = 5;
const MAX_PDFS = 10;
const MAX_DOCS = 10;
const MAX_VIDEO_BYTES = 100 * MB;
const MAX_DOC_BYTES = 30 * MB;
const NOMBRE_MAX = 150;
const TEXTO_MAX = 5000;

const ESTADOS: { valor: EstadoProyecto; texto: string; color: string }[] = [
  { valor: "elaboracion", texto: "En elaboración", color: "bg-amber-100 text-amber-800" },
  { valor: "ejecucion", texto: "En ejecución", color: "bg-blue-100 text-blue-800" },
  { valor: "terminado", texto: "Terminado", color: "bg-emerald-100 text-emerald-800" },
];
const TIPOS_ENTREGA: { valor: TipoEntrega; texto: string; color: string; borde: string }[] = [
  { valor: "parcial", texto: "Parcial", color: "bg-gray-100 text-gray-700", borde: "border-l-gray-400" },
  { valor: "final", texto: "Final", color: "bg-emerald-100 text-emerald-800", borde: "border-l-emerald-600" },
  { valor: "render", texto: "Cómo se vería", color: "bg-violet-100 text-violet-800", borde: "border-l-violet-500" },
];

type Pestana = EstadoProyecto | "todos";
type CampoArchivo = "fotos" | "videos" | "pdfs" | "docs";

interface Adjunto {
  clave: string;
  file: File;
  vista: string;
}

let contador = 0;
function nuevaClave(): string {
  contador += 1;
  return `y-${Date.now()}-${contador}`;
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

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function textoArchivos(tipos: TipoArchivoProyecto[]): string {
  const n = (t: TipoArchivoProyecto) => tipos.filter((x) => x === t).length;
  const docs = n("word") + n("excel");
  return [
    n("foto") ? plural(n("foto"), "foto", "fotos") : "",
    n("video") ? plural(n("video"), "video", "videos") : "",
    n("pdf") ? `${n("pdf")} PDF` : "",
    docs ? plural(docs, "Word/Excel", "Word/Excel") : "",
  ]
    .filter(Boolean)
    .join(", ");
}

const esOffice = (f: File) => /\.(docx?|xlsx?)$/i.test(f.name);
const esPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const esVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(f.name);

interface Props {
  esSuper: boolean;
}

export default function ProyectosGestion({ esSuper }: Props) {
  const [lista, setLista] = useState<ProyectoGestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("todos");
  const [exito, setExito] = useState<string | null>(null);
  const [abiertoId, setAbiertoId] = useState<number | null>(null);

  // Formulario de proyecto (nuevo o edición)
  const [formProyecto, setFormProyecto] = useState(false);
  const [editandoProyecto, setEditandoProyecto] = useState<ProyectoGestion | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [estado, setEstado] = useState<EstadoProyecto>("elaboracion");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [punto, setPunto] = useState<Punto | null>(null);
  const [enlace, setEnlace] = useState("");
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);

  // Formulario de entrega (nueva o edición), dentro del proyecto abierto
  const [entregaDe, setEntregaDe] = useState<number | null>(null); // id del proyecto
  const [editandoEntrega, setEditandoEntrega] = useState<EntregaProyecto | null>(null);
  const [tipoEntrega, setTipoEntrega] = useState<TipoEntrega>("parcial");
  const [tituloEntrega, setTituloEntrega] = useState("");
  const [nota, setNota] = useState("");
  const [adjuntos, setAdjuntos] = useState<Record<CampoArchivo, Adjunto[]>>({ fotos: [], videos: [], pdfs: [], docs: [] });
  const [quitarIds, setQuitarIds] = useState<number[]>([]);
  const [preparando, setPreparando] = useState(false);

  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  // Eliminar: "p-<id>" para proyectos, "e-<id>" para entregas
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setErrorLista(null);
    try {
      setLista(await listarProyectos());
    } catch (e) {
      setErrorLista(mensajeDeError(e, "No se pudieron cargar los proyectos."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
    // Los enlaces de los archivos vencen a las 2 horas: se renuevan al volver a la pestaña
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

  // ---------- Proyecto ----------

  const limpiarProyecto = () => {
    setEditandoProyecto(null);
    setNombre("");
    setDescripcion("");
    setEstado("elaboracion");
    setFechaInicio("");
    setFechaFin("");
    setPunto(null);
    setEnlace("");
    setAvisoUbicacion(null);
    setErrorForm(null);
  };

  const cerrarEntrega = () => {
    Object.values(adjuntos).flat().forEach((a) => URL.revokeObjectURL(a.vista));
    setAdjuntos({ fotos: [], videos: [], pdfs: [], docs: [] });
    setEntregaDe(null);
    setEditandoEntrega(null);
    setTipoEntrega("parcial");
    setTituloEntrega("");
    setNota("");
    setQuitarIds([]);
    setErrorForm(null);
    setProgreso(0);
  };

  const abrirNuevoProyecto = () => {
    cerrarEntrega();
    limpiarProyecto();
    setExito(null);
    setConfirmar(null);
    setFormProyecto(true);
  };

  const abrirEdicionProyecto = (p: ProyectoGestion) => {
    cerrarEntrega();
    limpiarProyecto();
    setExito(null);
    setConfirmar(null);
    setEditandoProyecto(p);
    setNombre(p.nombre);
    setDescripcion(p.descripcion ?? "");
    setEstado(p.estado);
    setFechaInicio(p.fechaInicio ?? "");
    setFechaFin(p.fechaFin ?? "");
    setPunto(p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng } : null);
    setFormProyecto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cerrarProyecto = () => {
    limpiarProyecto();
    setFormProyecto(false);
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

  const guardarProyecto = async () => {
    setErrorForm(null);
    const n = nombre.replace(/\s+/g, " ").trim();
    if (!n) return setErrorForm("Completá el nombre del proyecto.");
    if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
      return setErrorForm("La fecha de fin no puede ser anterior a la de inicio.");
    }
    const datos = {
      nombre: n,
      descripcion: descripcion.trim(),
      estado,
      fechaInicio,
      fechaFin,
      lat: punto?.lat ?? null,
      lng: punto?.lng ?? null,
    };
    setGuardando(true);
    try {
      let id: number;
      if (editandoProyecto) {
        id = (await editarProyecto(editandoProyecto.id, datos)).id;
      } else {
        id = (await crearProyecto(datos)).id;
      }
      const eraEdicion = editandoProyecto !== null;
      cerrarProyecto();
      setExito(
        (eraEdicion ? "Cambios guardados." : 'Proyecto creado. Ahora podés subirle la primera entrega con "+ Subir entrega".') +
          " Se avisó al super admin y a María José en Notificaciones › Gestión.",
      );
      setAbiertoId(id);
      if (!eraEdicion) setPestana("todos");
      await recargar();
    } catch (e) {
      setErrorForm(mensajeDeError(e, "No se pudo guardar el proyecto."));
    } finally {
      setGuardando(false);
    }
  };

  const borrarProyecto = async (p: ProyectoGestion) => {
    setErrorBorrar(null);
    setBorrando(true);
    try {
      await eliminarProyecto(p.id);
      setConfirmar(null);
      setAbiertoId(null);
      setExito(`Proyecto "${p.nombre}" eliminado. Se avisó al super admin y a María José en Notificaciones › Gestión.`);
      await recargar();
    } catch (e) {
      setErrorBorrar(mensajeDeError(e, "No se pudo eliminar el proyecto."));
    } finally {
      setBorrando(false);
    }
  };

  // ---------- Entrega ----------

  const abrirNuevaEntrega = (p: ProyectoGestion) => {
    cerrarEntrega();
    setExito(null);
    setConfirmar(null);
    setEntregaDe(p.id);
  };

  const abrirEdicionEntrega = (p: ProyectoGestion, e: EntregaProyecto) => {
    cerrarEntrega();
    setExito(null);
    setConfirmar(null);
    setEntregaDe(p.id);
    setEditandoEntrega(e);
    setTipoEntrega(e.tipo);
    setTituloEntrega(e.titulo);
    setNota(e.nota ?? "");
  };

  const guardadosDe = (tipos: TipoArchivoProyecto[]) =>
    (editandoEntrega?.archivos ?? []).filter((a) => tipos.includes(a.tipo) && !quitarIds.includes(a.id)).length;

  const agregar = async (campo: CampoArchivo, lista: FileList | null) => {
    if (!lista?.length) return;
    setErrorForm(null);
    const archivos = Array.from(lista);
    const reglas: Record<CampoArchivo, { max: number; ya: number; ok: (f: File) => boolean; que: string; bytes: number }> = {
      fotos: { max: MAX_FOTOS, ya: guardadosDe(["foto"]), ok: (f) => f.type.startsWith("image/"), que: "fotos", bytes: 0 },
      videos: { max: MAX_VIDEOS, ya: guardadosDe(["video"]), ok: esVideo, que: "videos", bytes: MAX_VIDEO_BYTES },
      pdfs: { max: MAX_PDFS, ya: guardadosDe(["pdf"]), ok: esPdf, que: "PDF", bytes: MAX_DOC_BYTES },
      docs: { max: MAX_DOCS, ya: guardadosDe(["word", "excel"]), ok: esOffice, que: "archivos de Word o Excel", bytes: MAX_DOC_BYTES },
    };
    const r = reglas[campo];
    if (adjuntos[campo].length + r.ya + archivos.length > r.max) {
      setErrorForm(`Hasta ${r.max} ${r.que} por entrega.`);
      return;
    }
    for (const f of archivos) {
      if (!r.ok(f)) {
        setErrorForm(
          `"${f.name}" no es ${campo === "fotos" ? "una foto" : campo === "videos" ? "un video" : campo === "pdfs" ? "un PDF" : "un archivo de Word o Excel (.doc, .docx, .xls o .xlsx)"}.`,
        );
        return;
      }
      if (r.bytes && f.size > r.bytes) {
        setErrorForm(`"${f.name}" pesa ${tamano(f.size)}; el máximo es ${r.bytes / MB} MB.`);
        return;
      }
    }
    let nuevos = archivos;
    if (campo === "fotos") {
      setPreparando(true);
      try {
        nuevos = [];
        for (const f of archivos) nuevos.push(await achicarFoto(f));
      } catch (e) {
        setErrorForm(e instanceof Error ? e.message : "No se pudo preparar una foto.");
        return;
      } finally {
        setPreparando(false);
      }
    }
    setAdjuntos((prev) => ({
      ...prev,
      [campo]: [...prev[campo], ...nuevos.map((f) => ({ clave: nuevaClave(), file: f, vista: URL.createObjectURL(f) }))],
    }));
  };

  const quitarNuevo = (campo: CampoArchivo, clave: string) =>
    setAdjuntos((prev) => {
      const a = prev[campo].find((x) => x.clave === clave);
      if (a) URL.revokeObjectURL(a.vista);
      return { ...prev, [campo]: prev[campo].filter((x) => x.clave !== clave) };
    });

  const guardarEntrega = async () => {
    setErrorForm(null);
    if (entregaDe === null) return;
    const t = tituloEntrega.replace(/\s+/g, " ").trim();
    if (!t) return setErrorForm("Completá el título de la entrega.");
    const nuevos = Object.values(adjuntos).flat().length;
    const quedan = (editandoEntrega?.archivos ?? []).filter((a) => !quitarIds.includes(a.id)).length;
    if (nuevos + quedan === 0) return setErrorForm("Agregá al menos un archivo.");
    const datos = {
      tipo: tipoEntrega,
      titulo: t,
      nota: nota.trim(),
      fotos: adjuntos.fotos.map((a) => a.file),
      videos: adjuntos.videos.map((a) => a.file),
      pdfs: adjuntos.pdfs.map((a) => a.file),
      docs: adjuntos.docs.map((a) => a.file),
    };
    setGuardando(true);
    setProgreso(0);
    try {
      if (editandoEntrega) {
        await editarEntrega(editandoEntrega.id, datos, quitarIds, setProgreso);
      } else {
        await crearEntrega(entregaDe, datos, setProgreso);
      }
      const eraEdicion = editandoEntrega !== null;
      cerrarEntrega();
      setExito(
        (eraEdicion ? "Entrega guardada." : "Entrega subida.") +
          " Se avisó al super admin y a María José en Notificaciones › Gestión.",
      );
      await recargar();
    } catch (e) {
      setErrorForm(mensajeDeError(e, "No se pudo guardar la entrega."));
    } finally {
      setGuardando(false);
    }
  };

  const borrarEntrega = async (e: EntregaProyecto) => {
    setErrorBorrar(null);
    setBorrando(true);
    try {
      await eliminarEntrega(e.id);
      setConfirmar(null);
      setExito(`Entrega "${e.titulo}" eliminada. Se avisó al super admin y a María José en Notificaciones › Gestión.`);
      await recargar();
    } catch (err) {
      setErrorBorrar(mensajeDeError(err, "No se pudo eliminar la entrega."));
    } finally {
      setBorrando(false);
    }
  };

  // ---------- Vista ----------

  const visibles = lista.filter((p) => pestana === "todos" || p.estado === pestana);
  const cuenta = (e: EstadoProyecto) => lista.filter((p) => p.estado === e).length;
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
  const botonAzul = "bg-[#0062e3] hover:bg-[#0050b8] text-white font-bold px-5 py-2.5 rounded-lg disabled:opacity-50";
  const botonGris = "bg-gray-400 hover:bg-gray-500 text-white font-bold px-5 py-2.5 rounded-lg disabled:opacity-50";
  const botonEditar =
    "bg-white text-[#0062e3] border-2 border-[#0062e3] hover:bg-blue-50 rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50";
  const botonEliminar =
    "bg-white text-red-700 border-2 border-red-600 hover:bg-red-50 rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50";
  const pastilla = (activa: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-bold border ${activa ? "bg-[#0062e3] text-white border-[#0062e3]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`;

  const etiquetaArchivo = (t: TipoArchivoProyecto) =>
    t === "pdf" ? "PDF" : t === "word" ? "Word" : t === "excel" ? "Excel" : t === "video" ? "Video" : "Foto";

  const barraProgreso = guardando && (
    <div className="mb-3">
      <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
        <div className="h-full bg-[#0062e3] transition-all" style={{ width: `${progreso}%` }} />
      </div>
      <p className="text-sm text-gray-600 mt-1">{progreso < 100 ? `Subiendo… ${progreso}%` : "Guardando…"} No cierres esta página.</p>
    </div>
  );

  const confirmacion = (clave: string, titulo: string, texto: string, alConfirmar: () => void) =>
    confirmar === clave && (
      <div className="mt-3 bg-red-50 border-2 border-red-500 rounded-lg p-4">
        <p className="font-bold text-red-800 break-words">{titulo}</p>
        <p className="text-sm text-red-700 mt-1">{texto}</p>
        {errorBorrar && <p className="text-sm text-red-700 font-bold mt-2">{errorBorrar}</p>}
        <div className="flex flex-wrap gap-3 mt-3">
          <button type="button" disabled={borrando} onClick={() => setConfirmar(null)} className="bg-gray-400 hover:bg-gray-500 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50">
            Cancelar
          </button>
          <button type="button" disabled={borrando} onClick={alConfirmar} className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50">
            {borrando ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </div>
    );

  // Archivos de una entrega ya guardada
  const archivosDeEntrega = (archivos: ArchivoProyecto[]) => (
    <div className="mt-2 space-y-2">
      {archivos.some((a) => a.tipo === "foto" || a.tipo === "video") && (
        <div className="flex flex-wrap gap-3">
          {archivos
            .filter((a) => a.tipo === "foto")
            .map((a) => (
              <a key={a.id} href={urlArchivo(a)} target="_blank" rel="noreferrer" title={a.nombreOriginal}>
                <img src={urlArchivo(a)} alt={a.nombreOriginal} loading="lazy" className="w-32 h-24 object-cover rounded-lg hover:opacity-90" />
              </a>
            ))}
          {archivos
            .filter((a) => a.tipo === "video")
            .map((a) => (
              <video key={a.id} src={urlArchivo(a)} controls preload="metadata" playsInline className="w-64 h-36 rounded-lg bg-black" />
            ))}
        </div>
      )}
      {archivos.some((a) => a.tipo === "pdf" || a.tipo === "word" || a.tipo === "excel") && (
        <div className="flex flex-wrap gap-2">
          {archivos
            .filter((a) => a.tipo === "pdf" || a.tipo === "word" || a.tipo === "excel")
            .map((a) => (
              <a
                key={a.id}
                href={urlArchivo(a)}
                target="_blank"
                rel="noreferrer"
                className="bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg px-3 py-1.5 text-sm break-all"
                title={a.tipo === "pdf" ? "Abrir" : "Descargar"}
              >
                <span className={`font-bold ${a.tipo === "pdf" ? "text-red-700" : a.tipo === "word" ? "text-blue-700" : "text-emerald-700"}`}>
                  {etiquetaArchivo(a.tipo)}
                </span>{" "}
                {a.nombreOriginal}
                <span className="text-gray-500"> · {tamano(a.tamano)}</span>
              </a>
            ))}
        </div>
      )}
    </div>
  );

  // Formulario de entrega (dentro del proyecto abierto)
  const formularioEntrega = (p: ProyectoGestion) => {
    const guardadosEnForm = (tipos: TipoArchivoProyecto[]) =>
      (editandoEntrega?.archivos ?? [])
        .filter((a) => tipos.includes(a.tipo))
        .map((a) => {
          const sale = quitarIds.includes(a.id);
          return (
            <div key={`g-${a.id}`} className="relative" title={a.nombreOriginal}>
              {a.tipo === "foto" ? (
                <img src={urlArchivo(a)} alt={a.nombreOriginal} className={`w-24 h-20 object-cover rounded-lg ${sale ? "opacity-40" : ""}`} />
              ) : a.tipo === "video" ? (
                <video src={urlArchivo(a)} muted preload="metadata" className={`w-24 h-20 object-cover rounded-lg bg-gray-800 ${sale ? "opacity-40" : ""}`} />
              ) : (
                <div className={`bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px] ${sale ? "opacity-40" : ""}`}>
                  <span className="font-bold">{etiquetaArchivo(a.tipo)}</span> <span className="break-all">{a.nombreOriginal}</span>
                </div>
              )}
              {sale && (
                <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-white/70 text-xs font-bold text-red-700">Se quita</span>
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

    const caja = (
      c: CampoArchivo,
      texto: string,
      accept: string,
      tipos: TipoArchivoProyecto[],
      ayudaTexto: string,
    ) => (
      <>
        <span className={etiqueta}>{texto}</span>
        <div className={cajaAdjuntos}>
          <label className={botonAgregar}>
            {c === "fotos" && preparando ? "Preparando…" : <>+ Agregar<br />{texto.toLowerCase()}</>}
            <input
              type="file"
              accept={accept}
              multiple
              hidden
              disabled={ocupado}
              onChange={(e) => {
                void agregar(c, e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {guardadosEnForm(tipos)}
          {adjuntos[c].map((a) => (
            <div key={a.clave} className="relative">
              {c === "fotos" ? (
                <img src={a.vista} alt={a.file.name} className="w-24 h-20 object-cover rounded-lg" />
              ) : c === "videos" ? (
                <video src={a.vista} muted preload="metadata" className="w-24 h-20 object-cover rounded-lg bg-gray-800" />
              ) : (
                <div className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px]">
                  <span className="break-all">{a.file.name}</span>
                  <span className="text-gray-500"> · {tamano(a.file.size)}</span>
                </div>
              )}
              <button type="button" title="Quitar" className={cruz} onClick={() => quitarNuevo(c, a.clave)} disabled={guardando}>
                ✕
              </button>
            </div>
          ))}
        </div>
        <p className={ayuda}>{ayudaTexto}</p>
      </>
    );

    return (
      <div className="mt-3 bg-white rounded-xl border-2 border-[#0062e3] p-4 sm:p-5">
        <p className="text-lg font-bold text-gray-900 mb-3 break-words">
          {editandoEntrega ? `Editar entrega: ${editandoEntrega.titulo}` : `Nueva entrega para "${p.nombre}"`}
        </p>
        {editandoEntrega && !esSuper && (
          <p className="mb-4 bg-blue-50 border border-blue-300 text-blue-900 rounded-lg px-3 py-2 text-sm">
            Podés cambiar los datos y agregar archivos. Para quitar un archivo, pedíselo al super admin.
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-x-4">
          <div>
            <label className={etiqueta} htmlFor="y-tipo">Tipo de entrega</label>
            <select id="y-tipo" className={campo} value={tipoEntrega} onChange={(e) => setTipoEntrega(e.target.value as TipoEntrega)}>
              {TIPOS_ENTREGA.map((t) => (
                <option key={t.valor} value={t.valor}>{t.texto}</option>
              ))}
            </select>
            <p className={ayuda}>Parcial, final o cómo se vería</p>
          </div>
          <div>
            <label className={etiqueta} htmlFor="y-titulo">Título</label>
            <input
              id="y-titulo"
              className={campo}
              value={tituloEntrega}
              maxLength={NOMBRE_MAX}
              onChange={(e) => setTituloEntrega(e.target.value)}
              placeholder="Ej.: Relevamiento y fotos del lugar"
            />
            <p className={ayuda}>Obligatorio</p>
          </div>
        </div>
        <label className={etiqueta} htmlFor="y-nota">Nota</label>
        <textarea
          id="y-nota"
          className={campo}
          rows={2}
          maxLength={TEXTO_MAX}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Qué incluye, qué falta, versión…"
        />
        <p className={ayuda}>Opcional</p>

        {caja("fotos", "Fotos", "image/*", ["foto"], `Hasta ${MAX_FOTOS} · imágenes de cómo está o de cómo se vería · se achican antes de subir`)}
        {caja("videos", "Videos", "video/mp4,video/quicktime,video/webm,video/*", ["video"], `Hasta ${MAX_VIDEOS} · MP4 o MOV · hasta 100 MB cada uno`)}
        {caja("pdfs", "PDF", "application/pdf,.pdf", ["pdf"], `Hasta ${MAX_PDFS} · planos, informes · hasta 30 MB cada uno`)}
        {caja("docs", "Word y Excel", ".doc,.docx,.xls,.xlsx", ["word", "excel"], `Hasta ${MAX_DOCS} · cómputos, presupuestos, memorias · hasta 30 MB cada uno · se descargan al abrirlos`)}

        {errorForm && (
          <div className="mb-3 bg-red-50 border border-red-400 text-red-700 rounded-lg px-3 py-2 text-sm font-medium">{errorForm}</div>
        )}
        {barraProgreso}
        <div className="flex flex-wrap gap-3 justify-end">
          <button type="button" disabled={guardando} onClick={cerrarEntrega} className={botonGris}>
            Cancelar
          </button>
          <button type="button" disabled={ocupado} onClick={() => void guardarEntrega()} className={botonAzul}>
            {guardando ? "Guardando…" : editandoEntrega ? "Guardar cambios" : "Subir entrega"}
          </button>
        </div>
      </div>
    );
  };

  const tarjeta = (p: ProyectoGestion) => {
    const abierto = abiertoId === p.id;
    const est = ESTADOS.find((x) => x.valor === p.estado);
    const archivos = p.entregas.flatMap((e) => e.archivos);
    const n = (t: TipoEntrega) => p.entregas.filter((e) => e.tipo === t).length;
    const resumenEntregas = p.entregas.length
      ? `${plural(p.entregas.length, "entrega", "entregas")} (${[
          n("parcial") ? plural(n("parcial"), "parcial", "parciales") : "",
          n("final") ? plural(n("final"), "final", "finales") : "",
          n("render") ? `${n("render")} cómo se vería` : "",
        ]
          .filter(Boolean)
          .join(", ")}) · ${plural(archivos.length, "archivo", "archivos")}`
      : "Sin entregas todavía";
    const ultima = p.entregas[0];
    return (
      <div key={p.id} className={`bg-white rounded-xl shadow border ${abierto ? "border-2 border-[#0062e3]" : "border-gray-200"} p-4 sm:p-5`}>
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
          className="cursor-pointer"
        >
          <div className="flex flex-wrap justify-between items-start gap-3">
            <p className="text-[#0062e3] font-bold text-lg break-words min-w-0">
              {abierto ? "▾ " : "▸ "}
              {p.nombre}
            </p>
            <span className={`rounded px-2.5 py-1 text-xs font-bold ${est?.color ?? ""}`}>{est?.texto}</span>
          </div>
          <p className="text-sm text-gray-600 mt-1 flex flex-wrap gap-x-2">
            <span>{p.fechaInicio ? `Inicio ${fechaAR(p.fechaInicio)}` : "Sin fecha de inicio"}</span>
            <span>·</span>
            <span>{p.fechaFin ? `Fin previsto ${fechaAR(p.fechaFin)}` : "Sin fecha de fin"}</span>
            <span>·</span>
            <span>{resumenEntregas}</span>
            {ultima && (
              <>
                <span>·</span>
                <span>
                  Última: {new Date(ultima.created_at).toLocaleDateString("es-AR")} por {ultima.creadoPorNombre}
                </span>
              </>
            )}
          </p>
        </div>

        {abierto && (
          <div className="mt-3 border-t border-gray-200 pt-3">
            <div className="flex flex-wrap justify-between items-start gap-3">
              <div className="min-w-0 text-sm text-gray-600">
                {p.lat !== null && p.lng !== null && (
                  <a href={enlaceGoogleMaps({ lat: p.lat, lng: p.lng })} target="_blank" rel="noreferrer" className="text-[#0062e3] font-bold underline mr-3">
                    Ver en Google Maps
                  </a>
                )}
                Creado por {p.creadoPorNombre} · {fechaHoraAR(p.created_at)}
                {p.editadoPorNombre && p.editadoAt ? ` · Editado por ${p.editadoPorNombre} · ${fechaHoraAR(p.editadoAt)}` : ""}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => abrirEdicionProyecto(p)} disabled={borrando || guardando} className={botonEditar}>
                  Editar
                </button>
                {esSuper && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBorrar(null);
                      setConfirmar(`p-${p.id}`);
                    }}
                    disabled={borrando || guardando}
                    className={botonEliminar}
                  >
                    Eliminar
                  </button>
                )}
              </div>
            </div>
            {confirmacion(
              `p-${p.id}`,
              `¿Eliminar el proyecto "${p.nombre}"?`,
              `Se borran el proyecto, ${plural(p.entregas.length, "su entrega", "sus entregas")} y ${plural(archivos.length, "archivo", "archivos")}. No se puede deshacer desde la página.`,
              () => void borrarProyecto(p),
            )}
            {p.descripcion && <p className="text-[15px] text-gray-800 mt-2 whitespace-pre-line">{p.descripcion}</p>}

            <div className="flex flex-wrap justify-between items-center gap-3 mt-4">
              <p className="font-bold text-gray-900">Entregas</p>
              {entregaDe !== p.id && (
                <button type="button" onClick={() => abrirNuevaEntrega(p)} disabled={guardando} className={botonAzul}>
                  + Subir entrega
                </button>
              )}
            </div>
            {entregaDe === p.id && formularioEntrega(p)}
            {p.entregas.length === 0 && entregaDe !== p.id && (
              <p className="mt-2 text-sm text-gray-500">
                Todavía no hay entregas. Subí la primera: fotos, videos, planos en PDF, Word o Excel.
              </p>
            )}
            {p.entregas.map((e) => {
              const t = TIPOS_ENTREGA.find((x) => x.valor === e.tipo);
              if (editandoEntrega?.id === e.id) return null;
              return (
                <div key={e.id} className={`mt-3 border-l-4 ${t?.borde ?? ""} pl-3 py-1`}>
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div className="min-w-0">
                      <span className={`rounded px-2 py-0.5 text-xs font-bold mr-2 ${t?.color ?? ""}`}>{t?.texto}</span>
                      <span className="font-bold text-gray-900 break-words">{e.titulo}</span>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {fechaHoraAR(e.created_at)} · {e.creadoPorNombre} · {textoArchivos(e.archivos.map((a) => a.tipo))}
                        {e.editadoPorNombre && e.editadoAt ? ` · Editada por ${e.editadoPorNombre} · ${fechaHoraAR(e.editadoAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => abrirEdicionEntrega(p, e)} disabled={borrando || guardando} className={botonEditar}>
                        Editar
                      </button>
                      {esSuper && (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorBorrar(null);
                            setConfirmar(`e-${e.id}`);
                          }}
                          disabled={borrando || guardando}
                          className={botonEliminar}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                  {confirmacion(
                    `e-${e.id}`,
                    `¿Eliminar la entrega "${e.titulo}"?`,
                    `Se borran la entrega y ${plural(e.archivos.length, "su archivo", "sus archivos")}. No se puede deshacer desde la página.`,
                    () => void borrarEntrega(e),
                  )}
                  {e.nota && <p className="text-[15px] text-gray-800 mt-1 whitespace-pre-line">{e.nota}</p>}
                  {archivosDeEntrega(e.archivos)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {exito && (
        <div className="bg-emerald-50 border border-emerald-500 text-emerald-800 rounded-lg px-4 py-3 text-sm font-medium">{exito}</div>
      )}

      {formProyecto ? (
        <div className="bg-white rounded-xl shadow border-2 border-[#0062e3] p-5 sm:p-6">
          <p className="text-xl font-bold text-gray-900 mb-4 break-words">
            {editandoProyecto ? `Editar proyecto: ${editandoProyecto.nombre}` : "Nuevo proyecto"}
          </p>
          <label className={etiqueta} htmlFor="y-nombre">Nombre del proyecto</label>
          <input
            id="y-nombre"
            className={campo}
            value={nombre}
            maxLength={NOMBRE_MAX}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej.: Pavimentación barrio Norte"
          />
          <p className={ayuda}>Obligatorio · hasta {NOMBRE_MAX} caracteres</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
            <div>
              <label className={etiqueta} htmlFor="y-estado">Estado</label>
              <select id="y-estado" className={campo} value={estado} onChange={(e) => setEstado(e.target.value as EstadoProyecto)}>
                {ESTADOS.map((s) => (
                  <option key={s.valor} value={s.valor}>{s.texto}</option>
                ))}
              </select>
              <p className={ayuda}>En elaboración, en ejecución o terminado</p>
            </div>
            <div>
              <label className={etiqueta} htmlFor="y-inicio">Fecha de inicio</label>
              <input id="y-inicio" type="date" className={campo} value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
              <p className={ayuda}>Opcional</p>
            </div>
            <div>
              <label className={etiqueta} htmlFor="y-fin">Fin previsto</label>
              <input id="y-fin" type="date" className={campo} value={fechaFin} min={fechaInicio || undefined} onChange={(e) => setFechaFin(e.target.value)} />
              <p className={ayuda}>Opcional</p>
            </div>
          </div>

          <label className={etiqueta} htmlFor="y-descripcion">Descripción</label>
          <textarea
            id="y-descripcion"
            className={campo}
            rows={3}
            maxLength={TEXTO_MAX}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="De qué se trata, con quién, alcance…"
          />
          <p className={ayuda}>Opcional</p>

          <span className={etiqueta}>Ubicación</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={usarMiUbicacion}
              disabled={buscandoGps || guardando}
              className="bg-white text-[#0062e3] border-2 border-[#0062e3] rounded-lg px-4 py-2 font-bold text-sm disabled:opacity-50"
            >
              {buscandoGps ? "Buscando ubicación…" : "Usar mi ubicación"}
            </button>
            <span className="text-sm text-gray-500">o pegá el enlace de Google Maps:</span>
          </div>
          <input className={`${campo} mt-2`} value={enlace} onChange={(e) => alCambiarEnlace(e.target.value)} placeholder="Enlace de Google Maps del lugar" />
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

          {!editandoProyecto && (
            <p className="mb-4 text-sm text-gray-600">Después de crearlo vas a poder subirle entregas con fotos, videos, PDF, Word y Excel.</p>
          )}
          {errorForm && (
            <div className="mb-3 bg-red-50 border border-red-400 text-red-700 rounded-lg px-3 py-2 text-sm font-medium">{errorForm}</div>
          )}
          <div className="flex flex-wrap gap-3 justify-end">
            <button type="button" disabled={guardando} onClick={cerrarProyecto} className={botonGris}>
              Cancelar
            </button>
            <button type="button" disabled={guardando} onClick={() => void guardarProyecto()} className={botonAzul}>
              {guardando ? "Guardando…" : editandoProyecto ? "Guardar cambios" : "Crear proyecto"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={pastilla(pestana === "todos")} onClick={() => setPestana("todos")}>
                Todos ({lista.length})
              </button>
              {ESTADOS.map((s) => (
                <button key={s.valor} type="button" className={pastilla(pestana === s.valor)} onClick={() => setPestana(s.valor)}>
                  {s.valor === "terminado" ? "Terminados" : s.texto} ({cuenta(s.valor)})
                </button>
              ))}
            </div>
            <button type="button" onClick={abrirNuevoProyecto} disabled={guardando} className={botonAzul}>
              + Nuevo proyecto
            </button>
          </div>

          {cargando ? (
            <p className="text-gray-400 text-sm">Cargando proyectos…</p>
          ) : errorLista ? (
            <p className="text-red-500 text-sm">{errorLista}</p>
          ) : visibles.length === 0 ? (
            <div className="bg-white rounded-xl shadow border border-gray-200 p-6 text-gray-500 text-sm">
              {lista.length === 0
                ? 'Todavía no hay proyectos. Tocá "+ Nuevo proyecto" para crear el primero.'
                : "No hay proyectos en este estado."}
            </div>
          ) : (
            visibles.map(tarjeta)
          )}
        </>
      )}
    </div>
  );
}
