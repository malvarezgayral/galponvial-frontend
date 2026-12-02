// src/features/gestion/pages/GestionPage.tsx
// Gestión: trabajos realizados con fotos, videos, PDF y ubicación en Google Maps.
// Solo entran el super admin y quien tenga gestion:read (lo controla también el back).
// Editar: los dos. Eliminar trabajos y quitar archivos: solo el super admin.
// Vistas: Nuevo trabajo (formulario), Listado de Trabajos, Historial de Trabajos (con filtros)
// Próximos Trabajos (alta de un próximo), Listado de Próximos Trabajos (con Pasar a
// realizado, que abre el formulario con sus datos, Editar y Eliminar) e Historial de
// Próximos Trabajos (filtros sobre los próximos abiertos) y Proyectos (obras grandes con
// entregas parciales, finales o "cómo se vería").
import { useCallback, useEffect, useRef, useState } from "react";
import {
  crearTrabajo,
  editarTrabajo,
  eliminarTrabajo,
  listarTrabajos,
  mensajeDeError,
  urlArchivo,
  type ProximoGestion,
  type TipoArchivo,
  type TrabajoGestion,
} from "../services/gestionService";
import { useAdminPermissions } from "@/features/usuarios/hooks/useAdminPermissions";
import HistorialTrabajos from "../components/HistorialTrabajos";
import ProximosTrabajos from "../components/ProximosTrabajos";
import ProyectosGestion from "../components/ProyectosGestion";
import { FILTROS_VACIOS, type FiltrosHistorial } from "../utils/filtros";
import { FILTROS_PROXIMOS_VACIOS, type FiltrosProximos } from "../utils/filtrosProximos";
import { achicarFoto } from "../utils/imagen";
import { enlaceGoogleMaps, puntoDesdeTexto, textoPunto, type Punto } from "../utils/ubicacion";

const MB = 1024 * 1024;
const MAX_FOTOS = 20;
const MAX_VIDEOS = 3;
const MAX_PDFS = 5;
const MAX_VIDEO_BYTES = 100 * MB;
const MAX_PDF_BYTES = 10 * MB;
const TITULO_MAX = 150;
const DESCRIPCION_MAX = 5000;
// Los enlaces de los archivos vencen a las 2 horas: se renuevan antes
const RENOVAR_MS = 90 * 60 * 1000;

interface Adjunto {
  clave: string;
  file: File;
  vista: string; // object URL para la miniatura
}

let contadorClaves = 0;
// Clave para la lista de adjuntos (crypto.randomUUID solo existe en https)
function nuevaClave(): string {
  contadorClaves += 1;
  return `${Date.now()}-${contadorClaves}`;
}

function hoy(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

function fechaAR(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function fechaHoraAR(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function tamano(bytes: number): string {
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function cantidades(t: TrabajoGestion): string {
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
    .join(" · ");
}

const PIN = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="#dc2626" aria-hidden="true">
    <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z" />
  </svg>
);

export default function GestionPage() {
  const { isSuperAdmin } = useAdminPermissions();
  const esSuper = isSuperAdmin();
  const [trabajos, setTrabajos] = useState<TrabajoGestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const cargadoEn = useRef(0);

  const [abierto, setAbierto] = useState(false);
  // Lo que se ve con el formulario cerrado
  const [vista, setVista] = useState<
    "listado" | "historial" | "proximos" | "listadoProximos" | "historialProximos" | "proyectos"
  >("listado");
  // Próximo trabajo que se está pasando a realizado (null = trabajo nuevo común)
  const [desdeProximo, setDesdeProximo] = useState<ProximoGestion | null>(null);
  const [filtros, setFiltros] = useState<FiltrosHistorial>(FILTROS_VACIOS);
  const [filtrosProx, setFiltrosProx] = useState<FiltrosProximos>(FILTROS_PROXIMOS_VACIOS);
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(hoy());
  const [descripcion, setDescripcion] = useState("");
  const [punto, setPunto] = useState<Punto | null>(null);
  const [precision, setPrecision] = useState<number | null>(null);
  const [enlace, setEnlace] = useState("");
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [fotos, setFotos] = useState<Adjunto[]>([]);
  const [videos, setVideos] = useState<Adjunto[]>([]);
  const [pdfs, setPdfs] = useState<Adjunto[]>([]);
  const [preparando, setPreparando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [exito, setExito] = useState<string | null>(null);

  // Edición: el trabajo que se edita y los archivos guardados que se van a quitar
  const [editando, setEditando] = useState<TrabajoGestion | null>(null);
  const [quitarIds, setQuitarIds] = useState<number[]>([]);
  // Eliminar: id del trabajo con la confirmación abierta
  const [confirmarBorrar, setConfirmarBorrar] = useState<number | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);

  // Archivos ya guardados del trabajo en edición que se conservan
  const guardados = (tipo: TipoArchivo) =>
    (editando?.archivos ?? []).filter((a) => a.tipo === tipo && !quitarIds.includes(a.id));

  // Para los límites: lo ya guardado más lo que se suma desde el próximo trabajo
  const yaHay = (tipo: TipoArchivo) =>
    guardados(tipo).length + (desdeProximo?.archivos ?? []).filter((a) => a.tipo === tipo).length;

  const recargar = useCallback(async () => {
    setErrorLista(null);
    try {
      setTrabajos(await listarTrabajos());
      cargadoEn.current = Date.now();
    } catch (e) {
      setErrorLista(mensajeDeError(e, "No se pudieron cargar los trabajos."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - cargadoEn.current > RENOVAR_MS) {
        void recargar();
      }
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    const intervalo = window.setInterval(alVolver, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
      window.clearInterval(intervalo);
    };
  }, [recargar]);

  const liberar = (lista: Adjunto[]) => lista.forEach((a) => URL.revokeObjectURL(a.vista));

  const limpiarFormulario = () => {
    liberar(fotos);
    liberar(videos);
    liberar(pdfs);
    setTitulo("");
    setFecha(hoy());
    setDescripcion("");
    setPunto(null);
    setPrecision(null);
    setEnlace("");
    setAvisoUbicacion(null);
    setFotos([]);
    setVideos([]);
    setPdfs([]);
    setErrorForm(null);
    setProgreso(0);
    setEditando(null);
    setQuitarIds([]);
    setDesdeProximo(null);
  };

  const abrirNuevo = () => {
    limpiarFormulario();
    setExito(null);
    setConfirmarBorrar(null);
    setAbierto(true);
  };

  const abrirEdicion = (t: TrabajoGestion) => {
    limpiarFormulario();
    setExito(null);
    setConfirmarBorrar(null);
    setEditando(t);
    setTitulo(t.titulo);
    setFecha(t.fechaTrabajo.slice(0, 10));
    setDescripcion(t.descripcion ?? "");
    setPunto({ lat: t.lat, lng: t.lng });
    setAbierto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const verListado = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("listado");
  };

  const verHistorial = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("historial");
    setExito(null);
    setConfirmarBorrar(null);
  };

  const verProximos = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("proximos");
    setExito(null);
    setConfirmarBorrar(null);
  };

  const verListadoProximos = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("listadoProximos");
    setExito(null);
    setConfirmarBorrar(null);
  };

  const verHistorialProximos = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("historialProximos");
    setExito(null);
    setConfirmarBorrar(null);
  };

  const verProyectos = () => {
    limpiarFormulario();
    setAbierto(false);
    setVista("proyectos");
    setExito(null);
    setConfirmarBorrar(null);
  };

  // Al guardar o cancelar el alta de un próximo trabajo se pasa a su listado
  const alTerminarProximo = (mensaje: string | null) => {
    setVista("listadoProximos");
    setExito(mensaje);
  };

  // "Pasar a realizado": el formulario de Nuevo trabajo con los datos del próximo
  const abrirDesdeProximo = (p: ProximoGestion) => {
    limpiarFormulario();
    setExito(null);
    setConfirmarBorrar(null);
    setDesdeProximo(p);
    setTitulo(p.titulo);
    setDescripcion(p.descripcion ?? "");
    if (p.lat !== null && p.lng !== null) setPunto({ lat: p.lat, lng: p.lng });
    setAbierto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const alternarQuitar = (id: number) => {
    setErrorForm(null);
    setQuitarIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const eliminar = async (t: TrabajoGestion) => {
    setErrorBorrar(null);
    setBorrando(true);
    try {
      await eliminarTrabajo(t.id);
      setConfirmarBorrar(null);
      setExito(`Trabajo "${t.titulo}" eliminado. Se avisó al super admin y a María José en Notificaciones › Gestión.`);
      await recargar();
    } catch (e) {
      setErrorBorrar(mensajeDeError(e, "No se pudo eliminar el trabajo."));
    } finally {
      setBorrando(false);
    }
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
        setPrecision(Math.round(pos.coords.accuracy));
        setEnlace("");
      },
      (err) => {
        setBuscandoGps(false);
        setAvisoUbicacion(
          err.code === err.PERMISSION_DENIED
            ? "No se dio permiso para usar la ubicación. Habilitalo en el navegador o pegá el enlace de Google Maps."
            : "No se pudo obtener la ubicación. Probá de nuevo al aire libre o pegá el enlace de Google Maps.",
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
      setAvisoUbicacion(
        "Ese enlace corto no trae las coordenadas. Abrilo, esperá a que cargue el mapa y copiá el enlace largo de la barra del navegador.",
      );
    } else if (!r) {
      setAvisoUbicacion("No encontré coordenadas en ese texto. Pegá el enlace de Google Maps del punto.");
    } else {
      setPunto(r);
      setPrecision(null);
    }
  };

  const agregarFotos = async (lista: FileList | null) => {
    if (!lista?.length) return;
    setErrorForm(null);
    if (fotos.length + yaHay("foto") + lista.length > MAX_FOTOS) {
      setErrorForm(`Hasta ${MAX_FOTOS} fotos por trabajo.`);
      return;
    }
    setPreparando(true);
    try {
      const nuevas: Adjunto[] = [];
      for (const f of Array.from(lista)) {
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

  const agregarArchivos = (
    lista: FileList | null,
    actuales: Adjunto[],
    setter: (fn: (prev: Adjunto[]) => Adjunto[]) => void,
    max: number,
    maxBytes: number,
    tipoOk: (f: File) => boolean,
    que: string,
    yaGuardados: number,
  ) => {
    if (!lista?.length) return;
    setErrorForm(null);
    const archivos = Array.from(lista);
    if (actuales.length + yaGuardados + archivos.length > max) {
      setErrorForm(`Hasta ${max} ${que} por trabajo.`);
      return;
    }
    for (const f of archivos) {
      if (!tipoOk(f)) {
        setErrorForm(`"${f.name}" no es ${que === "videos" ? "un video" : "un PDF"}.`);
        return;
      }
      if (f.size > maxBytes) {
        setErrorForm(`"${f.name}" pesa ${tamano(f.size)}; el máximo es ${maxBytes / MB} MB.`);
        return;
      }
    }
    setter((prev) => [
      ...prev,
      ...archivos.map((f) => ({ clave: nuevaClave(), file: f, vista: URL.createObjectURL(f) })),
    ]);
  };

  const quitar = (setter: (fn: (prev: Adjunto[]) => Adjunto[]) => void, clave: string) => {
    setter((prev) => {
      const a = prev.find((x) => x.clave === clave);
      if (a) URL.revokeObjectURL(a.vista);
      return prev.filter((x) => x.clave !== clave);
    });
  };

  const guardar = async () => {
    setErrorForm(null);
    const t = titulo.replace(/\s+/g, " ").trim();
    if (!t) return setErrorForm("Completá el trabajo realizado.");
    if (!fecha) return setErrorForm("Completá la fecha del trabajo.");
    if (!punto) return setErrorForm("Marcá la ubicación: tocá \"Usar mi ubicación\" o pegá el enlace de Google Maps.");
    if (fotos.length + guardados("foto").length === 0) {
      return setErrorForm(
        editando
          ? "El trabajo tiene que tener al menos una foto."
          : desdeProximo
            ? "Agregá al menos una foto de cómo quedó."
            : "Agregá al menos una foto.",
      );
    }
    const datos = {
      titulo: t,
      descripcion: descripcion.trim(),
      fechaTrabajo: fecha,
      lat: punto.lat,
      lng: punto.lng,
      fotos: fotos.map((a) => a.file),
      videos: videos.map((a) => a.file),
      pdfs: pdfs.map((a) => a.file),
    };
    setGuardando(true);
    setProgreso(0);
    try {
      if (editando) {
        await editarTrabajo(editando.id, datos, quitarIds, setProgreso);
      } else {
        await crearTrabajo(datos, setProgreso, desdeProximo?.id);
      }
      const eraEdicion = editando !== null;
      const eraProximo = desdeProximo !== null;
      limpiarFormulario();
      setAbierto(false);
      if (eraProximo) setVista("listado");
      setExito(
        (eraEdicion
          ? "Cambios guardados."
          : eraProximo
            ? "Trabajo guardado como realizado y quitado de Próximos Trabajos."
            : "Trabajo guardado.") + " Se avisó al super admin y a María José en Notificaciones › Gestión.",
      );
      await recargar();
    } catch (e) {
      setErrorForm(mensajeDeError(e, editando ? "No se pudieron guardar los cambios." : "No se pudo guardar el trabajo."));
    } finally {
      setGuardando(false);
    }
  };

  const ocupado = guardando || preparando;
  const etiqueta = "block text-sm font-bold text-gray-800 mb-1";
  const campo =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#0062e3]";
  const ayuda = "text-xs text-gray-500 mt-1 mb-4";
  const cajaAdjuntos = "border-2 border-dashed border-gray-400 rounded-xl p-3 flex flex-wrap gap-3 items-center bg-gray-50";
  const botonAgregar =
    "w-24 h-20 border-2 border-dashed border-[#0062e3] rounded-lg text-[#0062e3] font-bold text-sm flex items-center justify-center text-center bg-white cursor-pointer hover:bg-blue-50";
  // En la PC (xl) los 7 botones entran en una fila: un poco menos de relleno y letra
  const botonVista =
    "bg-[#0062e3] hover:bg-[#0050b8] text-white font-bold px-5 xl:px-3 py-2.5 xl:text-sm whitespace-nowrap rounded-lg disabled:opacity-50";
  const separador = <span aria-hidden="true" className="hidden xl:block w-px h-8 bg-gray-300 mx-1" />;
  const botonActivo = "ring-2 ring-offset-2 ring-[#0050b8]";
  const cruz =
    "absolute -top-2 -right-2 bg-red-600 text-white rounded-full w-5 h-5 text-xs font-bold flex items-center justify-center";

  // Archivos ya guardados del trabajo en edición. El super admin puede marcarlos
  // para quitar (✕) y desmarcarlos (↺); se quitan recién al guardar.
  const mostrarGuardados = (tipo: TipoArchivo) =>
    (editando?.archivos ?? [])
      .filter((a) => a.tipo === tipo)
      .map((a) => {
        const sale = quitarIds.includes(a.id);
        const atenuado = sale ? "opacity-40" : "";
        return (
          <div key={`g-${a.id}`} className="relative" title={a.nombreOriginal}>
            {tipo === "foto" && (
              <img src={urlArchivo(a)} alt={a.nombreOriginal} className={`w-24 h-20 object-cover rounded-lg ${atenuado}`} />
            )}
            {tipo === "video" && (
              <video src={urlArchivo(a)} muted preload="metadata" className={`w-24 h-20 object-cover rounded-lg bg-gray-800 ${atenuado}`} />
            )}
            {tipo === "pdf" && (
              <div className={`bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px] ${atenuado}`}>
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
                onClick={() => alternarQuitar(a.id)}
                disabled={guardando}
              >
                {sale ? "↺" : "✕"}
              </button>
            )}
          </div>
        );
      });

  // Tarjeta completa de un trabajo (Listado e Historial), con Editar y Eliminar según el permiso
  const tarjeta = (t: TrabajoGestion) => (
    <div key={t.id} className="bg-white rounded-xl shadow border border-gray-200 p-5 sm:p-6">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <p className="text-[#0062e3] font-bold text-lg break-words min-w-0">{t.titulo}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => abrirEdicion(t)}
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
                setConfirmarBorrar(t.id);
              }}
              disabled={borrando}
              className="bg-white text-red-700 border-2 border-red-600 hover:bg-red-50 rounded-lg px-4 py-1.5 font-bold text-sm disabled:opacity-50"
            >
              Eliminar
            </button>
          )}
        </div>
      </div>
      {confirmarBorrar === t.id && (
        <div className="mt-3 bg-red-50 border-2 border-red-500 rounded-lg p-4">
          <p className="font-bold text-red-800 break-words">¿Eliminar "{t.titulo}"?</p>
          <p className="text-sm text-red-700 mt-1">
            Se borran el trabajo y {t.archivos.length === 1 ? "su archivo" : `sus ${t.archivos.length} archivos`}. No se puede deshacer desde la página.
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
              onClick={() => void eliminar(t)}
              className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {borrando ? "Eliminando…" : "Eliminar"}
            </button>
          </div>
        </div>
      )}
      {t.descripcion && <p className="text-[15px] text-gray-800 mt-1 whitespace-pre-line">{t.descripcion}</p>}
      <div className="flex flex-wrap gap-3 mt-3">
        {t.archivos
          .filter((a) => a.tipo === "foto")
          .map((a) => (
            <a key={a.id} href={urlArchivo(a)} target="_blank" rel="noreferrer" title={a.nombreOriginal}>
              <img src={urlArchivo(a)} alt={a.nombreOriginal} loading="lazy" className="w-40 h-28 object-cover rounded-lg hover:opacity-90" />
            </a>
          ))}
        {t.archivos
          .filter((a) => a.tipo === "video")
          .map((a) => (
            <video key={a.id} src={urlArchivo(a)} controls preload="metadata" playsInline className="w-64 h-36 rounded-lg bg-black" />
          ))}
      </div>
      {t.archivos.some((a) => a.tipo === "pdf") && (
        <div className="flex flex-wrap gap-2 mt-3">
          {t.archivos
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
      <div className="flex flex-wrap gap-x-4 gap-y-1 items-center text-sm text-gray-500 mt-3">
        <a
          href={enlaceGoogleMaps({ lat: t.lat, lng: t.lng })}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-[#0062e3] font-bold underline"
        >
          {PIN} Ver en Google Maps
        </a>
        <span>Trabajo del {fechaAR(t.fechaTrabajo)}</span>
        <span>
          Cargado por {t.creadoPorNombre} · {fechaHoraAR(t.created_at)}
        </span>
        <span>{cantidades(t)}</span>
        {t.editadoPorNombre && t.editadoAt && (
          <span>
            Editado por {t.editadoPorNombre} · {fechaHoraAR(t.editadoAt)}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        {/* Dos bloques: Trabajos y "Próximos Trabajos y Proyectos". En la PC (xl) van uno al
            lado del otro, con los títulos a la misma altura; en pantallas chicas, uno abajo del otro. */}
        <div className="flex flex-col xl:flex-row gap-6 xl:gap-0">
          <div className="xl:shrink-0">
            <h1 className="text-3xl font-bold text-gray-900 xl:whitespace-nowrap">Gestión · Trabajos realizados</h1>
        <div className="flex flex-wrap items-center gap-3 xl:gap-2 mt-4">
          <button
            type="button"
            onClick={abrirNuevo}
            disabled={guardando}
            className={`${botonVista} ${abierto && !editando && !desdeProximo ? botonActivo : ""}`}
          >
            + Nuevo trabajo
          </button>
          <button
            type="button"
            onClick={verListado}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "listado" ? botonActivo : ""}`}
          >
            Listado de Trabajos
          </button>
          <button
            type="button"
            onClick={verHistorial}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "historial" ? botonActivo : ""}`}
          >
            Historial de Trabajos
          </button>
        </div>
          </div>
          <span aria-hidden="true" className="hidden xl:block w-px self-stretch bg-gray-300 mx-3" />
          <div className="min-w-0">
            <h2 className="text-3xl font-bold text-gray-900 xl:whitespace-nowrap">Próximos Trabajos y Proyectos</h2>
        <div className="flex flex-wrap items-center gap-3 xl:gap-2 mt-4">
          <button
            type="button"
            onClick={verProximos}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "proximos" ? botonActivo : ""}`}
          >
            Próximos Trabajos
          </button>
          <button
            type="button"
            onClick={verListadoProximos}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "listadoProximos" ? botonActivo : ""}`}
          >
            Listado de Próximos Trabajos
          </button>
          <button
            type="button"
            onClick={verHistorialProximos}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "historialProximos" ? botonActivo : ""}`}
          >
            Historial de Próximos Trabajos
          </button>
          {separador}
          <button
            type="button"
            onClick={verProyectos}
            disabled={guardando}
            className={`${botonVista} ${!abierto && vista === "proyectos" ? botonActivo : ""}`}
          >
            Proyectos
          </button>
        </div>
          </div>
        </div>
      </div>

      {exito && (
        <div className="bg-emerald-50 border border-emerald-500 text-emerald-800 rounded-lg px-4 py-3 text-sm font-medium">
          {exito}
        </div>
      )}

      {abierto && (
        <div className="bg-white rounded-xl shadow border-2 border-[#0062e3] p-5 sm:p-6">
          <p className="text-xl font-bold text-gray-900 mb-4 break-words">
            {editando
              ? `Editar trabajo: ${editando.titulo}`
              : desdeProximo
                ? `Pasar a realizado: ${desdeProximo.titulo}`
                : "Nuevo trabajo"}
          </p>
          {desdeProximo && (
            <p className="mb-4 bg-emerald-50 border border-emerald-500 text-emerald-900 rounded-lg px-3 py-2 text-sm">
              Revisá los datos, poné la fecha en que se hizo y agregá las fotos de cómo quedó.
              {desdeProximo.archivos.length > 0 &&
                ` Se suman ${desdeProximo.archivos.length === 1 ? "el archivo" : `los ${desdeProximo.archivos.length} archivos`} del próximo trabajo, con el nombre "Antes - …".`}
              {" "}Al guardar, sale de Próximos Trabajos.
            </p>
          )}
          {editando && !esSuper && (
            <p className="mb-4 bg-blue-50 border border-blue-300 text-blue-900 rounded-lg px-3 py-2 text-sm">
              Podés cambiar los datos y agregar archivos. Para quitar un archivo, pedíselo al super admin.
            </p>
          )}
          <div className="flex flex-col sm:flex-row sm:gap-4">
            <div className="sm:flex-[3]">
              <label className={etiqueta} htmlFor="g-titulo">Trabajo realizado</label>
              <input
                id="g-titulo"
                className={campo}
                value={titulo}
                maxLength={TITULO_MAX}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej.: Bacheo en calle San Martín al 400"
              />
              <p className={ayuda}>Obligatorio · hasta {TITULO_MAX} caracteres</p>
            </div>
            <div className="sm:flex-1">
              <label className={etiqueta} htmlFor="g-fecha">Fecha del trabajo</label>
              <input id="g-fecha" type="date" className={campo} value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} />
              <p className={ayuda}>Por defecto, hoy</p>
            </div>
          </div>

          <label className={etiqueta} htmlFor="g-descripcion">Descripción</label>
          <textarea
            id="g-descripcion"
            className={campo}
            rows={3}
            maxLength={DESCRIPCION_MAX}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Qué se hizo, materiales, qué quedó pendiente…"
          />
          <p className={ayuda}>Opcional</p>

          <span className={etiqueta}>Ubicación</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={usarMiUbicacion}
              disabled={buscandoGps || ocupado}
              className="flex items-center gap-2 bg-white text-[#0062e3] border-2 border-[#0062e3] rounded-lg px-4 py-2 font-bold text-sm disabled:opacity-50"
            >
              {PIN} {buscandoGps ? "Buscando ubicación…" : "Usar mi ubicación"}
            </button>
            <span className="text-sm text-gray-500">desde el celular, en el lugar</span>
          </div>
          <div className="text-sm text-gray-500 my-2">— o —</div>
          <input
            className={campo}
            value={enlace}
            onChange={(e) => alCambiarEnlace(e.target.value)}
            placeholder="Pegá acá el enlace de Google Maps del lugar (desde la PC)"
          />
          {punto && (
            <div className="mt-2 flex flex-wrap items-center gap-2 bg-emerald-50 border border-emerald-500 text-emerald-800 rounded-lg px-3 py-2 text-sm">
              {PIN} Punto guardado: {textoPunto(punto)}
              {precision !== null && <span>· precisión: unos {precision} m</span>}·
              <a href={enlaceGoogleMaps(punto)} target="_blank" rel="noreferrer" className="text-[#0062e3] font-bold underline">
                Ver en Google Maps
              </a>
            </div>
          )}
          {avisoUbicacion && <p className="mt-2 text-sm text-amber-700">{avisoUbicacion}</p>}
          <p className={ayuda}>Obligatoria</p>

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
            {mostrarGuardados("foto")}
            {fotos.map((a) => (
              <div key={a.clave} className="relative">
                <img src={a.vista} alt={a.file.name} className="w-24 h-20 object-cover rounded-lg" />
                <button type="button" title="Quitar" className={cruz} onClick={() => quitar(setFotos, a.clave)} disabled={guardando}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          <p className={ayuda}>Al menos 1 · hasta {MAX_FOTOS} · desde el celular abre la cámara · se achican antes de subir</p>

          <span className={etiqueta}>Videos</span>
          <div className={cajaAdjuntos}>
            <label className={botonAgregar}>
              + Agregar<br />videos
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/*"
                multiple
                hidden
                disabled={ocupado}
                onChange={(e) => {
                  agregarArchivos(e.target.files, videos, setVideos, MAX_VIDEOS, MAX_VIDEO_BYTES, (f) => f.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(f.name), "videos", yaHay("video"));
                  e.target.value = "";
                }}
              />
            </label>
            {mostrarGuardados("video")}
            {videos.map((a) => (
              <div key={a.clave} className="relative">
                <video src={a.vista} muted preload="metadata" className="w-24 h-20 object-cover rounded-lg bg-gray-800" />
                <span className="absolute bottom-1 right-1 text-[11px] font-bold text-white bg-black/60 rounded px-1">{tamano(a.file.size)}</span>
                <button type="button" title="Quitar" className={cruz} onClick={() => quitar(setVideos, a.clave)} disabled={guardando}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          <p className={ayuda}>Opcional · hasta {MAX_VIDEOS} · MP4 o MOV · hasta 100 MB cada uno (alrededor de 1 minuto)</p>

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
                  agregarArchivos(e.target.files, pdfs, setPdfs, MAX_PDFS, MAX_PDF_BYTES, (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name), "PDF", yaHay("pdf"));
                  e.target.value = "";
                }}
              />
            </label>
            {mostrarGuardados("pdf")}
            {pdfs.map((a) => (
              <div key={a.clave} className="relative bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm max-w-[220px]">
                <span className="font-bold text-red-700">PDF</span> <span className="break-all">{a.file.name}</span>
                <span className="text-gray-500"> · {tamano(a.file.size)}</span>
                <button type="button" title="Quitar" className={cruz} onClick={() => quitar(setPdfs, a.clave)} disabled={guardando}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          <p className={ayuda}>Opcional · hasta {MAX_PDFS} · hasta 10 MB cada uno</p>

          {errorForm && (
            <div className="mb-3 bg-red-50 border border-red-400 text-red-700 rounded-lg px-3 py-2 text-sm font-medium">{errorForm}</div>
          )}
          {guardando && (
            <div className="mb-3">
              <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-[#0062e3] transition-all" style={{ width: `${progreso}%` }} />
              </div>
              <p className="text-sm text-gray-600 mt-1">
                {progreso < 100 ? `Subiendo… ${progreso}%` : "Guardando…"} No cierres esta página.
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-3 justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={() => {
                limpiarFormulario();
                setAbierto(false);
              }}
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
              {guardando ? "Guardando…" : editando ? "Guardar cambios" : desdeProximo ? "Guardar como realizado" : "Guardar trabajo"}
            </button>
          </div>
        </div>
      )}

      {abierto ? null : vista === "proyectos" ? (
        <ProyectosGestion esSuper={esSuper} />
      ) : vista === "proximos" || vista === "listadoProximos" || vista === "historialProximos" ? (
        <ProximosTrabajos
          key={vista}
          modo={vista === "proximos" ? "cargar" : vista === "listadoProximos" ? "listado" : "historial"}
          esSuper={esSuper}
          onRealizar={abrirDesdeProximo}
          onListo={alTerminarProximo}
          filtros={filtrosProx}
          setFiltros={setFiltrosProx}
        />
      ) : cargando ? (
        <p className="text-gray-400 text-sm">Cargando trabajos…</p>
      ) : errorLista ? (
        <p className="text-red-500 text-sm">{errorLista}</p>
      ) : vista === "historial" ? (
        <HistorialTrabajos trabajos={trabajos} filtros={filtros} setFiltros={setFiltros} renderTrabajo={tarjeta} />
      ) : trabajos.length === 0 ? (
        <div className="bg-white rounded-xl shadow border border-gray-200 p-6 text-gray-400 text-sm">
          Todavía no hay trabajos cargados.
        </div>
      ) : (
        trabajos.map(tarjeta)
      )}
    </div>
  );
}
