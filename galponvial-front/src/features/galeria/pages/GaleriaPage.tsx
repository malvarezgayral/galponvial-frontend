// Galería de fotos por álbum. Ven todos; cargan el super admin y quien tenga
// gestion:read; elimina solo el super admin (el back también lo controla).
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useAppStore } from "@/app/stores/appStore";
import { useAdminPermissions } from "@/features/usuarios/hooks/useAdminPermissions";
import { mensajeDeError, urlArchivo } from "@/features/gestion/services/gestionService";
import { achicarFoto } from "@/features/gestion/utils/imagen";
import {
  crearAlbum,
  eliminarAlbum,
  eliminarFoto,
  listarAlbumes,
  subirFoto,
  type AlbumGaleria,
} from "../services/galeriaService";

// Los enlaces vencen a las 2 horas: se renuevan antes
const RENOVAR_MS = 90 * 60 * 1000;
const BOTON = "bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-lg px-4 py-2 disabled:opacity-50";
const BOTON_ROJO = "bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-lg px-4 py-2";

function hoy(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

function fechaAR(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

const GaleriaPage = () => {
  const { user } = useAppStore();
  const { canAccessGestion } = useAdminPermissions();
  const puedeCargar = canAccessGestion();
  const puedeEliminar = user?.rol === "superadmin";

  const [albumes, setAlbumes] = useState<AlbumGaleria[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [avance, setAvance] = useState("");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [visor, setVisor] = useState<number | null>(null); // posición de la foto ampliada
  const [nuevo, setNuevo] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [archivos, setArchivos] = useState<File[]>([]);

  const cargar = useCallback(async () => {
    try {
      setAlbumes(await listarAlbumes());
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo cargar la Galería."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    const id = window.setInterval(() => void cargar(), RENOVAR_MS);
    return () => window.clearInterval(id);
  }, [cargar]);

  const album = albumes.find((a) => a.id === abierto) ?? null;
  const total = album?.fotos.length ?? 0;
  const foto = album && visor !== null ? album.fotos[visor] : undefined;

  const mover = useCallback(
    (paso: number) => setVisor((v) => (v === null || total === 0 ? v : (v + paso + total) % total)),
    [total],
  );

  useEffect(() => {
    if (visor === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVisor(null);
      if (e.key === "ArrowRight") mover(1);
      if (e.key === "ArrowLeft") mover(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [visor, mover]);

  // Achica y sube las fotos de a una; si alguna falla, sigue con las demás
  async function subir(albumId: number, lista: File[]) {
    const fallas: string[] = [];
    for (let i = 0; i < lista.length; i++) {
      setAvance(`Subiendo foto ${i + 1} de ${lista.length}...`);
      try {
        await subirFoto(albumId, await achicarFoto(lista[i]));
      } catch (e) {
        const motivo = mensajeDeError(e, e instanceof Error ? e.message : "no se pudo subir");
        fallas.push(`${lista[i].name}: ${motivo}`);
      }
    }
    setAvance("");
    setError(fallas.join(" | "));
    await cargar();
  }

  async function guardarAlbum(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!titulo.trim() || archivos.length === 0) {
      setError("Poné un título y elegí al menos una foto.");
      return;
    }
    setAvance("Creando el álbum...");
    try {
      const { id } = await crearAlbum(titulo, fecha);
      setNuevo(false);
      setTitulo("");
      setArchivos([]);
      setAbierto(id);
      await subir(id, archivos);
    } catch (err) {
      setAvance("");
      setError(mensajeDeError(err, "No se pudo crear el álbum."));
    }
  }

  function agregarFotos(e: ChangeEvent<HTMLInputElement>, albumId: number) {
    const lista = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (lista.length > 0) void subir(albumId, lista);
  }

  async function borrar(pregunta: string, accion: () => Promise<void>) {
    if (!window.confirm(pregunta)) return;
    setError("");
    try {
      await accion();
      setVisor(null);
      await cargar();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo eliminar."));
    }
  }

  // Los álbumes vacíos solo los ve quien puede completarlos
  const visibles = albumes.filter((a) => puedeCargar || a.fotos.length > 0);

  return (
    <div className="p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold text-gray-900">{album ? album.titulo : "Galería"}</h1>
        <div className="flex flex-wrap gap-2">
          {album ? (
            <>
              <button className={BOTON} onClick={() => setAbierto(null)}>← Volver a los álbumes</button>
              {puedeCargar && (
                <label className={`${BOTON} cursor-pointer`}>
                  + Agregar fotos
                  <input type="file" accept="image/*" multiple className="hidden" disabled={!!avance}
                    onChange={(e) => agregarFotos(e, album.id)} />
                </label>
              )}
              {puedeEliminar && (
                <button className={BOTON_ROJO} disabled={!!avance}
                  onClick={() => void borrar(`¿Eliminar el álbum "${album.titulo}" con todas sus fotos?`, async () => {
                    await eliminarAlbum(album.id);
                    setAbierto(null);
                  })}>
                  Eliminar álbum
                </button>
              )}
            </>
          ) : (
            puedeCargar && (
              <button className={BOTON} onClick={() => setNuevo((v) => !v)}>
                {nuevo ? "Cancelar" : "+ Nuevo álbum"}
              </button>
            )
          )}
        </div>
      </div>

      {error && <p className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm">{error}</p>}
      {avance && <p className="mb-4 p-3 bg-blue-100 text-blue-800 rounded-lg text-sm font-bold">{avance}</p>}

      {nuevo && !album && (
        <form onSubmit={guardarAlbum} className="bg-white rounded-xl shadow p-6 mb-6 grid gap-4 max-w-xl">
          <label className="grid gap-1 text-sm font-bold">Título
            <input className="border rounded-lg px-3 py-2 font-normal" maxLength={150} value={titulo}
              placeholder="Camino La Horqueta" onChange={(e) => setTitulo(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Fecha
            <input type="date" className="border rounded-lg px-3 py-2 font-normal" value={fecha}
              onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Fotos
            <input type="file" accept="image/*" multiple className="font-normal"
              onChange={(e) => setArchivos(Array.from(e.target.files ?? []))} />
          </label>
          <button type="submit" className={BOTON} disabled={!!avance}>Guardar álbum</button>
        </form>
      )}

      {cargando ? (
        <p className="text-gray-500">Cargando...</p>
      ) : album ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {album.fotos.map((f, i) => (
            <button key={f.id} onClick={() => setVisor(i)} className="rounded-xl overflow-hidden shadow bg-white">
              <img src={urlArchivo(f)} alt={f.nombreOriginal} loading="lazy" className="w-full aspect-[4/3] object-cover" />
            </button>
          ))}
        </div>
      ) : visibles.length === 0 ? (
        <p className="bg-white rounded-xl shadow p-6 text-gray-500">Todavía no hay fotos cargadas.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
          {visibles.map((a) => (
            <button key={a.id} onClick={() => setAbierto(a.id)} className="text-left bg-white rounded-xl shadow overflow-hidden hover:shadow-lg">
              {a.fotos[0] ? (
                <img src={urlArchivo(a.fotos[0])} alt="" loading="lazy" className="w-full aspect-[4/3] object-cover" />
              ) : (
                <div className="w-full aspect-[4/3] bg-gray-200" />
              )}
              <div className="p-4">
                <p className="font-bold text-gray-900">{a.titulo}</p>
                <p className="text-sm text-gray-500">
                  {fechaAR(a.fecha)} · {a.fotos.length} {a.fotos.length === 1 ? "foto" : "fotos"}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {foto && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center gap-4 p-4">
          <img src={urlArchivo(foto)} alt={foto.nombreOriginal} className="max-h-[80vh] max-w-full object-contain" />
          <div className="flex flex-wrap justify-center gap-2">
            <button className={BOTON} onClick={() => mover(-1)}>← Anterior</button>
            <button className={BOTON} onClick={() => mover(1)}>Siguiente →</button>
            <button className={BOTON} onClick={() => setVisor(null)}>Cerrar</button>
            {puedeEliminar && (
              <button className={BOTON_ROJO}
                onClick={() => void borrar("¿Eliminar esta foto?", () => eliminarFoto(foto.id))}>
                Eliminar foto
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default GaleriaPage;
