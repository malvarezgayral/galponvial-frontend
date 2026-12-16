import { useJurisdicciones, dependenciasPorNombre } from "@/shared/hooks/useJurisdicciones";
import { useEffect, useState } from "react";
import { useAppStore } from "@/app/stores/appStore";
import { useAdminPermissions } from "../../usuarios/hooks/useAdminPermissions";
import { vehiculosService } from "../../vehiculos/services/vehiculosService";
import type { Vehiculo } from "../../vehiculos/types";
import {
  lubricanteService,
  type Lubricante,
  type CreateLubricantePayload,
} from "../services/lubricanteService";
import { registroService } from "../../documentacionpersonal/services/personalService";
import AgregarLubricantePanel from "../components/AgregarLubricantePanel";
import StockLubricantePanel from "../components/StockLubricantePanel";
import ListadoStockLubricantePanel from "../components/ListadoStockLubricantePanel";
import EliminarEditarLubricantePanel from "../components/EliminarEditarLubricantePanel";
import { lubricanteEntradaService } from "../services/lubricanteEntradaService";

interface FilaNueva {
  id: number;
  id_vehiculo: number;
  fecha: string;
  ordenRetiro: string;
  cantidad: number;
  tipo: string;
  direccion: string;
  lubricante: string;
  cantidadGrasa: string;
  pesoGrasa: string;
  observaciones: string;
}

const filaNuevaVacia = (id: number): FilaNueva => ({
  id,
  id_vehiculo: 0,
  fecha: "",
  ordenRetiro: "",
  cantidad: 0,
  tipo: "",
  direccion: "",
  lubricante: "",
  cantidadGrasa: "",
  pesoGrasa: "",
  observaciones: "",
});

const aNumeroOpcional = (v: string | number | null | undefined): number | null =>
  v === "" || v == null ? null : Number(v);

type Vista = "lubricantes" | "listado-lubricantes" | "historial-lubricantes" | "agregar-lubricante" | "editar-lubricante" | "stock" | "listado-stock";

export default function DepoCombustiblePage() {
  const { user } = useAppStore();
  const { isSuperAdmin } = useAdminPermissions();
  const permisosRaw = (user && "permisos" in user ? user.permisos : []) as unknown as Array<string | { nombre?: string }>;
  // El login guarda los permisos como objetos { nombre }, pero aceptamos tambien texto plano
  const permisosUsuario = permisosRaw.map((p) => (typeof p === "string" ? p : p?.nombre ?? ""));
  const puedeEscribir = isSuperAdmin() || permisosUsuario.includes("lubricentro:write");

  const [vista, setVista] = useState<Vista>("lubricantes");
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [lubricantes, setLubricantes] = useState<Lubricante[]>([]);
  const [cargando, setCargando] = useState(false);
  const [guardandoTodo, setGuardandoTodo] = useState(false);

  const [filas, setFilas] = useState<FilaNueva[]>([filaNuevaVacia(1)]);

  const [filaEditando, setFilaEditando] = useState<number | null>(null);
  const [borrador, setBorrador] = useState<Lubricante | null>(null);

  // Choferes de Personal > Registro Administrativo (Tipo de cargo "Chofer").
  // Se sigue guardando el nombre completo como texto en "tipo", igual que antes.
  const [choferes, setChoferes] = useState<string[]>([]);
  useEffect(() => {
    registroService
      .getChoferes()
      .then((lista) => {
        const ordenados = [...lista].sort(
          (a, b) =>
            (a.apellido ?? "").localeCompare(b.apellido ?? "", "es", { sensitivity: "base" }) ||
            (a.nombre ?? "").localeCompare(b.nombre ?? "", "es", { sensitivity: "base" }),
        );
        const nombres: string[] = [];
        for (const c of ordenados) {
          const nombre = `${c.nombre ?? ""} ${c.apellido ?? ""}`.trim();
          if (nombre !== "" && nombres.indexOf(nombre) === -1) nombres.push(nombre);
        }
        setChoferes(nombres);
      })
      .catch(() => setChoferes([]));
  }, []);
  // Si una entrega vieja tiene un chofer que ya no está en la lista, se agrega para no perderlo
  const opcionesChofer = (actual?: string | null): string[] =>
    actual && choferes.indexOf(actual) === -1 ? [actual, ...choferes] : choferes;
  // Para filtrar: los de Personal y también los que figuran en entregas ya guardadas
  const choferesFiltro = (): string[] => {
    const todos = [...choferes];
    for (const l of lubricantes) {
      const n = (l.tipo ?? "").trim();
      if (n !== "" && todos.indexOf(n) === -1) todos.push(n);
    }
    return todos;
  };

  const [filtroDesde, setFiltroDesde] = useState("");
  const [filtroHasta, setFiltroHasta] = useState("");
  const [filtroOrden, setFiltroOrden] = useState("");
  const [filtroUnidad, setFiltroUnidad] = useState("");
  const [filtroCantidad, setFiltroCantidad] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  // Desplegable "Dirección": las Direcciones cargadas en la plataforma
  const { jurisdicciones } = useJurisdicciones();
  const OPCIONES_DIRECCION = jurisdicciones
    .flatMap((j) => dependenciasPorNombre(jurisdicciones, j.nombre))
    .map((d) => d.nombre)
    .filter((n) => n.startsWith("Direcci\u00f3n "))
    .sort((a, b) => a.localeCompare(b, "es"));
  const [filtroDireccion, setFiltroDireccion] = useState("");
  const [filtroLubricante, setFiltroLubricante] = useState("");
  const [filtrosAplicados, setFiltrosAplicados] = useState({
    desde: "",
    hasta: "",
    orden: "",
    unidad: "",
    cantidad: "",
    tipo: "",
    direccion: "",
    lubricante: "",
  });

  const cargarDatos = async () => {
    try {
      setCargando(true);
      const [vehiculosData, lubricantesData] = await Promise.all([
        vehiculosService.getAll(),
        lubricanteService.getAll(),
      ]);
      setVehiculos(vehiculosData);
      setLubricantes(lubricantesData);
    } catch (err) {
      console.error(err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const [opcionesLubricante, setOpcionesLubricante] = useState<string[]>([]);

  useEffect(() => {
    lubricanteEntradaService
      .obtenerTipos()
      .then(setOpcionesLubricante)
      .catch((err) => console.error("Error al cargar los tipos de lubricante:", err));
  }, [vista]);

  const nombreVehiculo = (l: Lubricante) =>
    l.vehiculo?.nombre || l.vehiculo?.codigo || `Vehículo #${l.vehiculo?.id_vehiculo}`;

  const agregarFila = () => {
    const nuevoId = filas.length > 0 ? Math.max(...filas.map((f) => f.id)) + 1 : 1;
    setFilas((prev) => [...prev, filaNuevaVacia(nuevoId)]);
  };

  const actualizarFila = (
    id: number,
    campo: keyof Omit<FilaNueva, "id">,
    valor: string | number
  ) => {
    setFilas((prev) =>
      prev.map((fila) => (fila.id === id ? { ...fila, [campo]: valor } : fila))
    );
  };

  const eliminarFilaNueva = (id: number) => {
    if (filas.length === 1) return;
    setFilas((prev) => prev.filter((fila) => fila.id !== id));
  };

  const filaCompleta = (f: FilaNueva) =>
    f.id_vehiculo > 0 && f.fecha !== "" && f.tipo.trim() !== "" && f.cantidad > 0;

  const handleGuardarTodo = async () => {
    if (!puedeEscribir) return;
    const filasAGuardar = filas.filter(filaCompleta);
    if (filasAGuardar.length === 0) {
      alert("Completá al menos una fila con Unidad, Fecha, Cantidad y Chofer antes de guardar.");
      return;
    }
    try {
      setGuardandoTodo(true);
      for (const f of filasAGuardar) {
        const payload: CreateLubricantePayload = {
          id_vehiculo: f.id_vehiculo,
          fecha: f.fecha,
          ordenRetiro: f.ordenRetiro || undefined,
          cantidad: f.cantidad,
          tipo: f.tipo,
          direccion: f.direccion || undefined,
          lubricante: f.lubricante || undefined,
          cantidadGrasa: aNumeroOpcional(f.cantidadGrasa),
          pesoGrasa: aNumeroOpcional(f.pesoGrasa),
          observaciones: f.observaciones || undefined,
        };
        await lubricanteService.create(payload);
      }
      const idsGuardados = new Set(filasAGuardar.map((f) => f.id));
      const restantes = filas.filter((f) => !idsGuardados.has(f.id));
      setFilas(restantes.length > 0 ? restantes : [filaNuevaVacia(1)]);
      await cargarDatos();
      alert(`Se registraron ${filasAGuardar.length} lubricante(s) correctamente.`);
    } catch (err) {
      alert("Ocurrió un error al guardar. Revisá las filas e intentá de nuevo.");
      console.error(err);
    } finally {
      setGuardandoTodo(false);
    }
  };

  const iniciarEdicion = (l: Lubricante) => {
    setFilaEditando(l.id);
    setBorrador({ ...l });
  };

  const cancelarEdicion = () => {
    setFilaEditando(null);
    setBorrador(null);
  };

  const updateBorrador = <K extends keyof Lubricante>(campo: K, valor: Lubricante[K]) => {
    setBorrador((prev: Lubricante | null) => (prev ? { ...prev, [campo]: valor } : prev));
  };

  const guardarEdicion = async () => {
    if (filaEditando === null || !borrador || !puedeEscribir) return;
    try {
      await lubricanteService.update(filaEditando, {
        id_vehiculo: borrador.vehiculo.id_vehiculo,
        fecha: borrador.fecha,
        ordenRetiro: borrador.ordenRetiro || undefined,
        cantidad: borrador.cantidad,
        tipo: borrador.tipo,
        direccion: borrador.direccion || undefined,
        lubricante: borrador.lubricante || undefined,
        cantidadGrasa: aNumeroOpcional(borrador.cantidadGrasa),
        pesoGrasa: aNumeroOpcional(borrador.pesoGrasa),
        observaciones: borrador.observaciones || undefined,
      });
      setFilaEditando(null);
      setBorrador(null);
      await cargarDatos();
    } catch (err) {
      alert("No se pudo guardar la edición.");
      console.error(err);
    }
  };

  const handleEliminar = async (id: number) => {
    if (!confirm("¿Eliminar este registro de lubricante?")) return;
    try {
      await lubricanteService.remove(id);
      await cargarDatos();
    } catch (err) {
      alert("No se pudo eliminar el registro.");
      console.error(err);
    }
  };

  const buscarHistorial = () => {
    setFiltrosAplicados({
      desde: filtroDesde,
      hasta: filtroHasta,
      orden: filtroOrden,
      unidad: filtroUnidad,
      cantidad: filtroCantidad,
      tipo: filtroTipo,
      direccion: filtroDireccion,
      lubricante: filtroLubricante,
    });
  };

  const limpiarFiltros = () => {
    setFiltroDesde("");
    setFiltroHasta("");
    setFiltroOrden("");
    setFiltroUnidad("");
    setFiltroCantidad("");
    setFiltroTipo("");
    setFiltroDireccion("");
    setFiltroLubricante("");
    setFiltrosAplicados({ desde: "", hasta: "", orden: "", unidad: "", cantidad: "", tipo: "", direccion: "", lubricante: "" });
  };

  const historialFiltrado = lubricantes.filter((l) => {
    if (filtrosAplicados.desde && l.fecha < filtrosAplicados.desde) return false;
    if (filtrosAplicados.hasta && l.fecha > filtrosAplicados.hasta) return false;
    if (
      filtrosAplicados.orden &&
      !(l.ordenRetiro || "").toLowerCase().includes(filtrosAplicados.orden.toLowerCase())
    )
      return false;
    if (
      filtrosAplicados.unidad &&
      l.vehiculo?.id_vehiculo !== Number(filtrosAplicados.unidad)
    )
      return false;
    if (filtrosAplicados.cantidad !== "" && l.cantidad !== Number(filtrosAplicados.cantidad))
      return false;
    if (filtrosAplicados.tipo && !l.tipo.toLowerCase().includes(filtrosAplicados.tipo.toLowerCase()))
      return false;
    if (filtrosAplicados.direccion && (l.direccion || "") !== filtrosAplicados.direccion)
      return false;
    if (filtrosAplicados.lubricante && (l.lubricante || "") !== filtrosAplicados.lubricante)
      return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <div className="flex flex-nowrap gap-2 overflow-x-auto">
          <div className="flex flex-col gap-4">
            <div className="h-9 flex items-end">
              <h1 className="text-3xl font-bold text-gray-900">Lubricentro</h1>
            </div>
            <div className="flex flex-nowrap gap-2">
              {puedeEscribir && (
                <button
                  onClick={() => setVista("lubricantes")}
                  className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                    vista === "lubricantes" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                  }`}
                >
                  Entrega de Lubricante
                </button>
              )}
              <button
                onClick={() => setVista("listado-lubricantes")}
                className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                  vista === "listado-lubricantes" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                Control de Lubricantes
              </button>
              <button
                onClick={() => setVista("historial-lubricantes")}
                className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                  vista === "historial-lubricantes" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                Historial de Lubricantes
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <div className="h-9 flex items-end">
              <h2 className="text-3xl font-bold text-gray-900 whitespace-nowrap">Creación y stock de Lubricantes</h2>
            </div>
            <div className="flex flex-nowrap gap-2">
              {puedeEscribir && (
                <button
                  onClick={() => setVista("agregar-lubricante")}
                  className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                    vista === "agregar-lubricante" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                  }`}
                >
                  Agregar Lubricante
                </button>
              )}
              {puedeEscribir && (
                <button
                  onClick={() => setVista("editar-lubricante")}
                  className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                    vista === "editar-lubricante" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                  }`}
                >
                  Eliminar/Editar Lubricante
                </button>
              )}
              <button
                onClick={() => setVista("listado-stock")}
                className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                  vista === "listado-stock" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                Listado Stock de Lubricantes
              </button>
              <button
                onClick={() => setVista("stock")}
                className={`px-3 py-2 whitespace-nowrap rounded-lg text-white font-medium transition-colors ${
                  vista === "stock" ? "bg-[#0062e3]" : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                Stock Lubricantes (Consumo)
              </button>
            </div>
          </div>
        </div>

        {!puedeEscribir && (
          <p className="text-sm text-gray-500 italic mt-3">
            Tu perfil solo tiene permiso de visualización en Lubricentro.
          </p>
        )}
      </div>

      {vista === "stock" && (
        <StockLubricantePanel puedeEscribir={puedeEscribir} />
      )}

      {vista === "listado-stock" && <ListadoStockLubricantePanel />}

      {vista === "agregar-lubricante" && puedeEscribir && (
        <AgregarLubricantePanel />
      )}

      {vista === "editar-lubricante" && puedeEscribir && (
        <EliminarEditarLubricantePanel />
      )}

      {vista === "lubricantes" && puedeEscribir && (
        <div className="bg-white rounded-xl shadow border border-gray-200 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Fecha</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">N° Orden de Retiro</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Unidad</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Cantidad</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Chofer</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Dirección</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Lubricante</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Cant. grasa</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Peso grasa (kg)</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Observaciones</th>
                <th className="px-3 py-3 text-right font-semibold text-gray-600"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filas.map((fila) => (
                <tr key={fila.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      value={fila.fecha}
                      onChange={(e) => actualizarFila(fila.id, "fecha", e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-36"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      placeholder="N° Orden"
                      value={fila.ordenRetiro}
                      onChange={(e) => actualizarFila(fila.id, "ordenRetiro", e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-36"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={fila.id_vehiculo || ""}
                      onChange={(e) => actualizarFila(fila.id, "id_vehiculo", Number(e.target.value))}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                    >
                      <option value="">— Seleccionar —</option>
                      {vehiculos.map((v) => (
                        <option key={v.id_vehiculo} value={v.id_vehiculo}>
                          {v.nombre} {v.codigo ? `(${v.codigo})` : ""}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      value={fila.cantidad}
                      onChange={(e) => actualizarFila(fila.id, "cantidad", Math.max(0, Number(e.target.value)))}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500 w-24"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={fila.tipo}
                      onChange={(e) => actualizarFila(fila.id, "tipo", e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                    >
                      <option value="">{choferes.length > 0 ? "Seleccionar chofer..." : "Sin choferes cargados en Personal"}</option>
                      {opcionesChofer(fila.tipo).map((chofer) => (
                        <option key={chofer} value={chofer}>
                          {chofer}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={fila.direccion}
                      onChange={(e) => actualizarFila(fila.id, "direccion", e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                    >
                      <option value="">Seleccionar dirección...</option>
                      {OPCIONES_DIRECCION.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={fila.lubricante}
                      onChange={(e) => actualizarFila(fila.id, "lubricante", e.target.value)}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                    >
                      <option value="">— Seleccionar —</option>
                      {opcionesLubricante.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </td>
<td className="px-3 py-2">
  <input
    type="number"
    min={0}
    step="any"
    value={fila.cantidadGrasa}
    onChange={(e) => actualizarFila(fila.id, "cantidadGrasa", e.target.value)}
    className="border border-gray-300 rounded-md px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500 w-24"
  />
</td>
<td className="px-3 py-2">
  <input
    type="number"
    min={0}
    step="any"
    value={fila.pesoGrasa}
    onChange={(e) => actualizarFila(fila.id, "pesoGrasa", e.target.value)}
    className="border border-gray-300 rounded-md px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500 w-24"
  />
</td>
                  <td className="px-3 py-2">
                    <textarea
                      placeholder="Observaciones..."
                      value={fila.observaciones}
                      onChange={(e) => actualizarFila(fila.id, "observaciones", e.target.value)}
                      rows={1}
                      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-48 resize-y min-h-[36px]"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    {filas.length > 1 && (
                      <button
                        onClick={() => eliminarFilaNueva(fila.id)}
                        className="text-red-500 hover:text-red-700 text-sm"
                      >
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="p-4 flex gap-3">
            <button
              onClick={agregarFila}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow transition-colors"
            >
              <span className="text-lg leading-none">+</span> Agregar Registro
            </button>
            <button
              onClick={handleGuardarTodo}
              disabled={guardandoTodo}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg shadow transition-colors disabled:opacity-50"
            >
              {guardandoTodo ? "Guardando..." : "Guardar todo"}
            </button>
          </div>
        </div>
      )}

      {vista === "listado-lubricantes" && (
        <div className="bg-white rounded-xl shadow border border-gray-200 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Fecha</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">N° Orden de Retiro</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Unidad</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Cantidad</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Chofer</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Dirección</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Lubricante</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Cant. grasa</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Peso grasa (kg)</th>
                <th className="px-3 py-3 text-left font-semibold text-gray-600">Observaciones</th>
                <th className="px-3 py-3 text-right font-semibold text-gray-600">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cargando && (
                <tr>
                  <td colSpan={11} className="px-3 py-6 text-center text-gray-400">Cargando...</td>
                </tr>
              )}
              {!cargando && lubricantes.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-3 py-6 text-center text-gray-400">
                    Todavía no hay lubricantes cargados.
                  </td>
                </tr>
              )}
              {!cargando && lubricantes.map((l) => {
                const editando = filaEditando === l.id && borrador !== null;
                const mostrado = editando ? borrador! : l;

                return (
                  <tr
                    key={l.id}
                    className={`hover:bg-gray-50 transition-colors ${editando ? "bg-blue-50" : ""}`}
                  >
                    <td className="px-3 py-2">
                      {editando ? (
                        <input
                          type="date"
                          value={mostrado.fecha}
                          onChange={(e) => updateBorrador("fecha", e.target.value)}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-36"
                        />
                      ) : (
                        mostrado.fecha || "-"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <input
                          type="text"
                          value={mostrado.ordenRetiro || ""}
                          onChange={(e) => updateBorrador("ordenRetiro", e.target.value)}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-36"
                        />
                      ) : (
                        mostrado.ordenRetiro || "-"
                      )}
                    </td>
                    <td className="px-3 py-2">{nombreVehiculo(mostrado)}</td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <input
                          type="number"
                          min={0}
                          value={mostrado.cantidad}
                          onChange={(e) =>
                            updateBorrador("cantidad", Math.max(0, Number(e.target.value)))
                          }
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm text-center w-24"
                        />
                      ) : (
                        mostrado.cantidad
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <select
                          value={mostrado.tipo}
                          onChange={(e) => updateBorrador("tipo", e.target.value)}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-40"
                        >
                          <option value="">{choferes.length > 0 ? "Seleccionar chofer..." : "Sin choferes cargados en Personal"}</option>
                          {opcionesChofer(mostrado.tipo).map((chofer) => (
                            <option key={chofer} value={chofer}>
                              {chofer}
                            </option>
                          ))}
                        </select>
                      ) : (
                        mostrado.tipo || "-"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <select
                          value={mostrado.direccion || ""}
                          onChange={(e) => updateBorrador("direccion", e.target.value)}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-40"
                        >
                          <option value="">Seleccionar dirección...</option>
                          {OPCIONES_DIRECCION.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      ) : (
                        mostrado.direccion || "-"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <select
                          value={mostrado.lubricante || ""}
                          onChange={(e) => updateBorrador("lubricante", e.target.value)}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-40"
                        >
                          <option value="">— Seleccionar —</option>
                          {opcionesLubricante.map((o) => (
                            <option key={o} value={o}>{o}</option>
                          ))}
                        </select>
                      ) : (
                        mostrado.lubricante || "-"
                      )}
                    </td>
<td className="px-3 py-2">
  {editando ? (
    <input
      type="number"
      min={0}
      step="any"
      value={mostrado.cantidadGrasa ?? ""}
      onChange={(e) => updateBorrador("cantidadGrasa", e.target.value === "" ? null : Number(e.target.value))}
      className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-24"
    />
  ) : (
    mostrado.cantidadGrasa ?? "-"
  )}
</td>
<td className="px-3 py-2">
  {editando ? (
    <input
      type="number"
      min={0}
      step="any"
      value={mostrado.pesoGrasa ?? ""}
      onChange={(e) => updateBorrador("pesoGrasa", e.target.value === "" ? null : Number(e.target.value))}
      className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-24"
    />
  ) : (
    mostrado.pesoGrasa ?? "-"
  )}
</td>
                    <td className="px-3 py-2">
                      {editando ? (
                        <textarea
                          value={mostrado.observaciones || ""}
                          onChange={(e) => updateBorrador("observaciones", e.target.value)}
                          rows={1}
                          className="border border-blue-300 rounded-md px-2 py-1.5 text-sm w-48 resize-y min-h-[36px]"
                        />
                      ) : (
                        mostrado.observaciones || "-"
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        {editando ? (
                          <>
                            <button
                              onClick={guardarEdicion}
                              className="text-white bg-blue-600 hover:bg-blue-700 text-sm font-medium rounded px-3 py-1 transition-colors"
                            >
                              Guardar
                            </button>
                            <button
                              onClick={cancelarEdicion}
                              className="text-gray-600 hover:text-gray-800 text-sm font-medium border border-gray-300 rounded px-3 py-1 hover:bg-gray-50 transition-colors"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <>
                            {puedeEscribir && (
                              <button
                                onClick={() => iniciarEdicion(l)}
                                className="text-blue-600 hover:text-blue-800 text-sm font-medium border border-blue-200 rounded px-3 py-1 hover:bg-blue-50 transition-colors"
                              >
                                Editar
                              </button>
                            )}
                            {isSuperAdmin() && (
                              <button
                                onClick={() => handleEliminar(l.id)}
                                className="text-red-600 hover:text-red-800 text-sm font-medium border border-red-200 rounded px-3 py-1 hover:bg-red-50 transition-colors"
                              >
                                Eliminar
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {vista === "historial-lubricantes" && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow border border-gray-200 p-4">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Periodo desde</label>
                <input
                  type="date"
                  value={filtroDesde}
                  max={filtroHasta || undefined}
                  onChange={(e) => setFiltroDesde(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Periodo hasta</label>
                <input
                  type="date"
                  value={filtroHasta}
                  min={filtroDesde || undefined}
                  onChange={(e) => setFiltroHasta(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">N° Orden de Retiro</label>
                <input
                  type="text"
                  placeholder="Buscar por N° orden"
                  value={filtroOrden}
                  onChange={(e) => setFiltroOrden(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Unidad</label>
                <select
                  value={filtroUnidad}
                  onChange={(e) => setFiltroUnidad(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-48"
                >
                  <option value="">— Seleccionar —</option>
                  {vehiculos.map((v) => (
                    <option key={v.id_vehiculo} value={v.id_vehiculo}>
                      {v.nombre} {v.codigo ? `(${v.codigo})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Cantidad</label>
                <input
                  type="number"
                  placeholder="Ej: 5"
                  value={filtroCantidad}
                  onChange={(e) => setFiltroCantidad(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-28"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Chofer</label>
                <select
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
                >
                  <option value="">— Seleccionar —</option>
                  {choferesFiltro().map((chofer) => (
                    <option key={chofer} value={chofer}>
                      {chofer}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Dirección</label>
                <select
                  value={filtroDireccion}
                  onChange={(e) => setFiltroDireccion(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
                >
                  <option value="">— Seleccionar —</option>
                  {OPCIONES_DIRECCION.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-gray-500">Lubricante</label>
                <select
                  value={filtroLubricante}
                  onChange={(e) => setFiltroLubricante(e.target.value)}
                  className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
                >
                  <option value="">Todos</option>
                  {opcionesLubricante.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={buscarHistorial}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow transition-colors"
                >
                  Buscar
                </button>
                <button
                  onClick={limpiarFiltros}
                  className="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 text-sm font-medium rounded-lg shadow transition-colors"
                >
                  Limpiar filtros
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow border border-gray-200 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Fecha</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">N° Orden de Retiro</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Unidad</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Cantidad</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Chofer</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Dirección</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Lubricante</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Cant. grasa</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Peso grasa (kg)</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Observaciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historialFiltrado.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-3 py-2">{l.fecha || "-"}</td>
                    <td className="px-3 py-2">{l.ordenRetiro || "-"}</td>
                    <td className="px-3 py-2">{nombreVehiculo(l)}</td>
                    <td className="px-3 py-2">{l.cantidad}</td>
                    <td className="px-3 py-2">{l.tipo || "-"}</td>
                    <td className="px-3 py-2">{l.direccion || "-"}</td>
                    <td className="px-3 py-2">{l.lubricante || "-"}</td>
                    <td className="px-3 py-2">{l.cantidadGrasa ?? "-"}</td>
                    <td className="px-3 py-2">{l.pesoGrasa ?? "-"}</td>
                    <td className="px-3 py-2">{l.observaciones || "-"}</td>
                  </tr>
                ))}
                {historialFiltrado.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-3 py-6 text-center text-gray-400">
                      No se encontraron lubricantes con los filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
