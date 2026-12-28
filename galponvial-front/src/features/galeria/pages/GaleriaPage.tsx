// Galería de fotos en cuadrícula, las más nuevas primero. Ven todos; suben el
// super admin y quien tenga gestion:read; elimina solo el super admin.
// El back agrupa las fotos en álbumes: acá se usa uno solo, sin mostrarlo.
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useAppStore } from "@/app/stores/appStore";
import { useAdminPermissions } from "@/features/usuarios/hooks/useAdminPermissions";
import { mensajeDeError, urlArchivo } from "@/features/gestion/services/gestionService";
import { achicarFoto } from "@/features/gestion/utils/imagen";
import {
  crearAlbum,
  eliminarFoto,
  listarAlbumes,
  subirFoto,
  type AlbumGaleria,
} from "../services/galeriaService";

// Los enlaces vencen a las 2 horas: se renuevan antes
const RENOVAR_MS = 90 * 60 * 1000;
const BOTON = "bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-lg px-4 py-2";
const BOTON_ROJO = "bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-lg px-4 py-2";

function hoy(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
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
  const [visor, setVisor] = useState<number | null>(null); // posición de la foto ampliada

  const fotos = albumes.flatMap((a) => a.fotos).sort((a, b) => b.id - a.id);
  const total = fotos.length;
  const foto = visor !== null ? fotos[visor] : undefined;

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
  async function subir(e: ChangeEvent<HTMLInputElement>) {
    const lista = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (lista.length === 0) return;
    setError("");
    setAvance("Preparando...");
    const fallas: string[] = [];
    try {
      const albumId = albumes[0]?.id ?? (await crearAlbum("Galería", hoy())).id;
      for (let i = 0; i < lista.length; i++) {
        setAvance(`Subiendo foto ${i + 1} de ${lista.length}...`);
        try {
          await subirFoto(albumId, await achicarFoto(lista[i]));
        } catch (err) {
          const motivo = mensajeDeError(err, err instanceof Error ? err.message : "no se pudo subir");
          fallas.push(`${lista[i].name}: ${motivo}`);
        }
      }
    } catch (err) {
      fallas.push(mensajeDeError(err, "No se pudieron subir las fotos."));
    }
    setAvance("");
    setError(fallas.join(" | "));
    await cargar();
  }

  async function borrar(id: number) {
    if (!window.confirm("¿Eliminar esta foto?")) return;
    setError("");
    try {
      await eliminarFoto(id);
      setVisor(null);
      await cargar();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo eliminar."));
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Galería</h1>
        {puedeCargar && (
          <label className={`${BOTON} ${avance ? "opacity-50" : "cursor-pointer"}`}>
            + Subir fotos
            <input type="file" accept="image/*" multiple className="hidden" disabled={!!avance || cargando}
              onChange={(e) => void subir(e)} />
          </label>
        )}
      </div>

      {error && <p className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm">{error}</p>}
      {avance && <p className="mb-4 p-3 bg-blue-100 text-blue-800 rounded-lg text-sm font-bold">{avance}</p>}

      {cargando ? (
        <p className="text-gray-500">Cargando...</p>
      ) : total === 0 ? (
        <p className="bg-white rounded-xl shadow p-6 text-gray-500">Todavía no hay fotos cargadas.</p>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {fotos.map((f, i) => (
            <button key={f.id} onClick={() => setVisor(i)} className="aspect-square overflow-hidden bg-gray-200 hover:opacity-90">
              <img src={urlArchivo(f)} alt={f.nombreOriginal} loading="lazy" className="w-full h-full object-cover" />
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
              <button className={BOTON_ROJO} onClick={() => void borrar(foto.id)}>Eliminar foto</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default GaleriaPage;
