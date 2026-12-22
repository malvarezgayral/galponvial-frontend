import { useState, useMemo } from "react";
import type { Notificacion, Tab } from "../types";
import PersonalDetalleModal from "../components/PersonalDetalleModal";
import { useNotificaciones } from "../hooks/useNotificaciones";
import { useNoLeidas, REFRESCAR_NO_LEIDAS } from "../hooks/useNoLeidas";
import { marcarComoLeida, marcarTipoComoLeido, eliminarNotificacion } from "../services/notificacionesService";
import { useAdminPermissions } from "@/features/usuarios/hooks/useAdminPermissions";
import { ValidPermissions } from "@/features/usuarios/types";

// Ordenadas alfabéticamente por label
const TABS: { key: Tab; label: string }[] = [
  { key: "almacen", label: "Almacén" },
  { key: "combustible-carro", label: "Carro de Combustible" },
  { key: "chats", label: "Chats" },
  { key: "combustible", label: "Combustible" },
  { key: "compras", label: "Compras" },
  { key: "gestion", label: "Gestión" },
  { key: "incidentes", label: "Incidentes" },
  { key: "lubricentro", label: "Lubricentro" },
  { key: "privada", label: "Mensajes Privados" },
  { key: "personal", label: "Personal" },
  { key: "proveedores", label: "Proveedores" },
  { key: "recordatorio", label: "Recordatorios" },
  { key: "reparacion", label: "Reparación" },
  { key: "service", label: "Service" },
  { key: "vehiculos", label: "Vehículos" },
];

// Tabs visibles para un admin acotado a Almacén (sin acceso global all:read/all:write)
const TABS_ALMACEN: Tab[] = ["almacen", "personal", "recordatorio", "privada", "reparacion", "incidentes", "combustible-carro", "vehiculos"];

export default function NotificacionesPage() {
  const { hasFullAccess, hasPermission, isSuperAdmin } = useAdminPermissions();

  const esAdminAcotadoAlmacen = useMemo(() => {
    if (hasFullAccess()) return false;
    return (
      hasPermission(ValidPermissions.ALMACEN_TALLER_READ) ||
      hasPermission(ValidPermissions.ALMACEN_COMUN_READ) ||
      hasPermission(ValidPermissions.ALMACEN_TALLER_WRITE) ||
      hasPermission(ValidPermissions.ALMACEN_COMUN_WRITE)
    );
  }, [hasFullAccess, hasPermission]);

  const tabsVisibles = useMemo(() => {
    const base = esAdminAcotadoAlmacen
      ? TABS.filter((t) => TABS_ALMACEN.includes(t.key))
      : TABS;
    // Misma regla que el servidor (tiposPermitidos)
    const superAdmin = isSuperAdmin();
    const acceso = hasFullAccess();
    const puede = (key: Tab): boolean => {
      if (superAdmin) return true;
      switch (key) {
        case "service":
          return acceso || hasPermission("service:read") || hasPermission("service:write");
        case "lubricentro":
          return acceso || hasPermission("lubricentro:read") || hasPermission("lubricentro:write");
        case "combustible-carro":
          return hasPermission("combustible-carro:write");
        case "combustible":
          return acceso || hasPermission("combustible:write");
        case "almacen":
          return (
            acceso ||
            hasPermission("almacen-taller:read") ||
            hasPermission("almacen-taller:write") ||
            hasPermission("almacen-comun:read") ||
            hasPermission("almacen-comun:write")
          );
        case "reparacion":
          return acceso || hasPermission("reparacion:write");
        case "incidentes":
          return acceso || hasPermission("incidente:write");
        case "compras":
        case "proveedores":
          return acceso;
        case "gestion":
          // Sin comodín: superadmin (ya devolvió true arriba) o quien tenga gestion:read
          return hasPermission("gestion:read");
        case "vehiculos":
          return acceso || hasPermission("vehiculos:read") || hasPermission("vehiculos:write");
        case "recordatorio":
          return true;
        case "privada":
        case "chats":
          // Mensajes privados y chats: solo el superadmin (ya devolvio true arriba)
          return false;
        case "personal":
          return hasPermission("personal:read") || hasPermission("personal:write");
        default:
          return false;
      }
    };
    return base.filter((t) => puede(t.key));
  }, [esAdminAcotadoAlmacen, isSuperAdmin, hasFullAccess, hasPermission]);

  const [tab, setTab] = useState<Tab>(tabsVisibles.find((t) => t.key === "service")?.key ?? tabsVisibles[0]?.key ?? "service");
  const { notificaciones, loading, error, recargar } = useNotificaciones(tab);
  const labelActual = tabsVisibles.find((t) => t.key === tab)?.label ?? "";
  const [detalle, setDetalle] = useState<{ tipo: string; id: number } | null>(null);
  const { conteo } = useNoLeidas();

  const handleClick = (n: Notificacion) => {
    marcarComoLeida(n.id).finally(() => {
      window.dispatchEvent(new Event(REFRESCAR_NO_LEIDAS));
      recargar();
    });
    // Personal es confidencial: lo abre el superadmin o quien tenga permiso de Personal
    if (
      (isSuperAdmin() ||
        hasPermission("personal:read") ||
        hasPermission("personal:write")) &&
      n.tipo === "personal" &&
      n.referenciaTipo &&
      n.referenciaId
    ) {
      setDetalle({ tipo: n.referenciaTipo, id: n.referenciaId });
    }
  };

  const handleEliminar = (n: Notificacion) => {
    if (
      !window.confirm(
        "¿Seguro que querés eliminar esta notificación? Se quita solo de tu lista (al resto le sigue apareciendo) y no se puede deshacer.",
      )
    ) {
      return;
    }
    eliminarNotificacion(n.id)
      .catch(() => window.alert("No se pudo eliminar la notificación."))
      .finally(() => {
        window.dispatchEvent(new Event(REFRESCAR_NO_LEIDAS));
        recargar();
      });
  };

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Notificaciones</h1>
        <div className="flex flex-wrap gap-3 mt-4">
          {tabsVisibles.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setTab(t.key);
                // Como Facebook: al tocar la pestaña, sus avisos pasan a leidos y el globo baja
                marcarTipoComoLeido(t.key)
                  .catch(() => undefined)
                  .finally(() => window.dispatchEvent(new Event(REFRESCAR_NO_LEIDAS)));
              }}
              className={`px-6 py-2 rounded-md font-medium transition-colors whitespace-nowrap ${
                tab === t.key ? "bg-blue-600 text-white shadow ring-4 ring-blue-300" : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
            >
              {t.label}
              {(conteo[t.key] ?? 0) > 0 && (
                <span className="ml-2 inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold">
                  {conteo[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-xl shadow border border-gray-200 p-6">
        {loading ? (
          <p className="text-gray-400 text-sm">Cargando notificaciones…</p>
        ) : error ? (
          <p className="text-red-500 text-sm">{error}</p>
        ) : notificaciones.length === 0 ? (
          <p className="text-gray-400 text-sm">
            Todavía no hay notificaciones de {labelActual}.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {notificaciones.map((n) => (
              <li
                key={n.id}
                onClick={() => handleClick(n)}
                className={`py-3 flex justify-between items-start cursor-pointer hover:bg-gray-50 -mx-2 px-2 rounded-lg transition-colors ${
                  ""
                }`}
              >
                <div>
                  <p className="font-bold text-[var(--color-navbar-nav)]">{n.titulo}</p>
                  <p className="text-sm font-bold text-gray-900">{n.mensaje}</p>
                  <p className="text-xs font-bold text-gray-900 mt-1">{n.fecha}</p>
                </div>
                <div className="flex items-center gap-3">
                  {!n.leida && (
                    <span className="w-2 h-2 rounded-full bg-[#0062e3] flex-shrink-0" />
                  )}
                  {isSuperAdmin() && (
                    <button
                      type="button"
                      title="Eliminar notificación"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEliminar(n);
                      }}
                      className="text-red-600 hover:text-red-800 font-bold text-lg leading-none px-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {detalle && (
        <PersonalDetalleModal
          referenciaTipo={detalle.tipo}
          referenciaId={detalle.id}
          onClose={() => setDetalle(null)}
        />
      )}
    </div>
  );
}
