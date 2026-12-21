import { traducirErroresValidacion } from '../../shared/utils/erroresValidacion';
import { create } from 'zustand';
import { vehiculosService } from './services/vehiculosService';
import type { CreateVehiculoPayload, DropdownData, Vehiculo, VehiculosEnums } from './types';

interface VehiculosFilters {
  estado: string | null;
  tipo: string | null;
  jurisdiccion: string | null;
  dependencia: string | null;
  searchTerm: string;
}

interface VehiculosState {
  // Dropdown data
  dropdownData: DropdownData | null;
  dropdownLoading: boolean;
  dropdownError: string | null;

  // Enums data
  enums: VehiculosEnums | null;
  enumsLoading: boolean;
  enumsError: string | null;

  // Create vehicle
  createLoading: boolean;
  createError: string | null;
  createSuccess: boolean;

  // Vehicles list
  vehiculos: Vehiculo[];
  filteredVehiculos: Vehiculo[];
  listLoading: boolean;
  listError: string | null;

  // Filters
  filters: VehiculosFilters;

  // Actions
  fetchDropdownOptions: () => Promise<void>;
  fetchEnums: () => Promise<void>;
  createVehiculo: (vehiculo: CreateVehiculoPayload, imagenes?: File[]) => Promise<void>;
  resetCreateState: () => void;
  fetchAllVehiculos: () => Promise<void>;
  setFilter: (filterKey: keyof VehiculosFilters, value: string | null) => void;
  resetFilters: () => void;
  updateVehiculo: (id: number, vehiculo: Partial<Vehiculo>) => Promise<void>;
  deleteVehiculo: (id: number) => Promise<void>;
}

/**
 * Helper function to apply filters to vehicles
 */
const applyFilters = (vehiculos: Vehiculo[], filters: VehiculosFilters): Vehiculo[] => {
  return vehiculos.filter((vehiculo) => {
    // Filter by estado
    if (filters.estado && vehiculo.status !== filters.estado) {
      return false;
    }

    // Filter by tipo
    if (filters.tipo && vehiculo.tipo_vehiculo !== filters.tipo) {
      return false;
    }

    // Filter by jurisdiccion
    if (filters.jurisdiccion) {
      // 1. Usamos ?. para que no crashee si infoAdicional o jurisdiccion son null/undefined
      const jurisdiccionDelVehiculo = vehiculo.infoAdicional?.jurisdiccion;
      
      // Si el filtro está activo pero el vehículo no tiene jurisdiccion, lo descartamos
      if (!jurisdiccionDelVehiculo) return false;

      // 2. Comparamos de forma segura (soporta si el filtro es el ID o el Nombre)
      const filtroComoNumero = Number(filters.jurisdiccion);
      
      if (!isNaN(filtroComoNumero)) {
        // Si el filtro es un número (ID)
        if (jurisdiccionDelVehiculo.id_jurisdiccion !== filtroComoNumero) return false;
      } else {
        // Si el filtro es texto (Nombre del jurisdiccion)
        if (jurisdiccionDelVehiculo.nombre !== filters.jurisdiccion) return false;
      }
    }

    // Filter by dependencia
    if (filters.dependencia && vehiculo.dependencia !== filters.dependencia) {
      return false;
    }

    // Filter by search term (nombre or codigo)
    if (filters.searchTerm) {
      const searchLower = filters.searchTerm.toLowerCase();
      // Agregamos ?. por si nombre o codigo vienen vacíos desde la API
      const codigoMatch = vehiculo.codigo?.toLowerCase().includes(searchLower) || false;
      const nombreMatch = vehiculo.nombre?.toLowerCase().includes(searchLower) || false;
      
      if (!codigoMatch && !nombreMatch) {
        return false;
      }
    }

    return true;
  });
};

/** Etiquetas de los campos de Vehículos, para traducir los errores del backend */
const ETIQUETAS_VEHICULO: Record<string, string> = {
  codigo: 'Código vehículo',
  nombre: 'Nombre',
  marca: 'Marca',
  modelo: 'Modelo',
  anio: 'Año',
  tipo_vehiculo: 'Tipo de vehículo',
  status: 'Estado',
  uso_combustible: 'Uso de Combustible',
  uso_km: 'Uso de kilometraje',
  dependencia: 'Dependencia',
  infoAdicional: 'Información adicional',
  numero_serie: 'Número de serie',
  numero_motor: 'Número de motor',
  numero_chasis: 'Número de chasis',
  tipo_combustible: 'Tipo de combustible',
  patente: 'Número de patente',
  licencia_conductor: 'Licencia del conductor',
  licencia_categoria: 'Categoría',
  licencia_clase: 'Clase',
  licencia_vencimiento: 'Fecha de vencimiento',
  observaciones: 'Observaciones',
  color: 'Color',
  seguro_empresa: 'Empresa de Seguros',
  poliza: 'Número de Póliza',
  id_jurisdiccion: 'Jurisdicción',
};

/** Devuelve el motivo que manda el backend (p. ej. validaciones de un 400), traducido al castellano, en lugar del texto genérico de axios */
const mensajeDeError = (error: unknown, porDefecto: string): string => {
  const msg = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  const lista = Array.isArray(msg) ? msg : typeof msg === 'string' && msg ? [msg] : [];
  const traducidos = traducirErroresValidacion(lista, ETIQUETAS_VEHICULO);
  if (traducidos.length === 1) return traducidos[0];
  if (traducidos.length > 1) return `Revisá estos campos:\n• ${traducidos.join('\n• ')}`;
  return error instanceof Error ? error.message : porDefecto;
};

export const useVehiculosStore = create<VehiculosState>((set, get) => ({
  dropdownData: null,
  dropdownLoading: false,
  dropdownError: null,

  enums: null,
  enumsLoading: false,
  enumsError: null,

  createLoading: false,
  createError: null,
  createSuccess: false,

  vehiculos: [],
  filteredVehiculos: [],
  listLoading: false,
  listError: null,

  filters: {
    estado: null,
    tipo: null,
    jurisdiccion: null,
    dependencia: null,
    searchTerm: '',
  },

  /**
   * Fetch enums from API
   */
  fetchEnums: async () => {
    set({ enumsLoading: true, enumsError: null });
    try {
      const data = await vehiculosService.getEnums();
      set({ enums: data });
      // Also update dropdownData with enum values
      const dropdownData = vehiculosService.enumsToDropdownData(data);
      set({ dropdownData });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error al cargar enums';
      set({ enumsError: message });
      console.error('Error fetching enums:', error);
    } finally {
      set({ enumsLoading: false });
    }
  },

  /**
   * Fetch dropdown options for vehicle form
   */
  fetchDropdownOptions: async () => {
    set({ dropdownLoading: true, dropdownError: null });
    try {
      const data = await vehiculosService.getDropdownOptions();
      set({ dropdownData: data });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error al cargar opciones';
      set({ dropdownError: message });
    } finally {
      set({ dropdownLoading: false });
    }
  },

  /**
   * Create a new vehicle
   */
  createVehiculo: async (vehiculo: CreateVehiculoPayload, imagenes: File[] = []) => {
    set({ createLoading: true, createError: null, createSuccess: false });
    try {
      const creado = await vehiculosService.create(vehiculo);
      set({ createSuccess: true });
      // Las imágenes van aparte: si fallan, el vehículo igual quedó creado
      if (imagenes.length > 0 && creado?.id_vehiculo) {
        try {
          await vehiculosService.subirImagenes(creado.id_vehiculo, imagenes);
        } catch (errImg) {
          const detalle = errImg instanceof Error ? errImg.message : 'error desconocido';
          set({
            createError:
              'El vehículo se creó, pero las imágenes no se subieron: ' + detalle +
              ' Podés agregarlas desde Editar.',
          });
        }
      }
    } catch (error) {
      const message = mensajeDeError(error, 'Error al crear vehículo');
      set({ createError: message });
    } finally {
      set({ createLoading: false });
    }
  },

  /**
   * Reset create vehicle state
   */
  resetCreateState: () => {
    set({ createError: null, createSuccess: false });
  },

  /**
   * Fetch all vehicles
   */
  fetchAllVehiculos: async () => {
    set({ listLoading: true, listError: null });
    try {
      const data = await vehiculosService.getAll();
      const vehiculos = Array.isArray(data) ? data : [];
      console.log(vehiculos)
      const filtered = applyFilters(vehiculos, get().filters);
      set({ vehiculos, filteredVehiculos: filtered });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error al cargar vehículos';
      set({ listError: message });
    } finally {
      set({ listLoading: false });
    }
  },

  /**
   * Set a filter and apply all filters
   */
  setFilter: (filterKey: keyof VehiculosFilters, value: string | null) => {
    const newFilters = { ...get().filters, [filterKey]: value };
    const filtered = applyFilters(get().vehiculos, newFilters);
    set({ filters: newFilters, filteredVehiculos: filtered });
  },

  /**
   * Reset all filters
   */
  resetFilters: () => {
    const resetFilters: VehiculosFilters = {
      estado: null,
      tipo: null,
      jurisdiccion: null,
      dependencia: null,
      searchTerm: '',
    };
    const filtered = applyFilters(get().vehiculos, resetFilters);
    set({ filters: resetFilters, filteredVehiculos: filtered });
  },

  /**
   * Update a vehicle
   */
  updateVehiculo: async (id: number, vehiculo: Partial<Vehiculo>) => {
    try {
      const updated = await vehiculosService.update(String(id), vehiculo);
      const vehiculos = get().vehiculos.map((v) => (v.id_vehiculo === id ? updated : v));
      const filtered = applyFilters(vehiculos, get().filters);
      set({ vehiculos, filteredVehiculos: filtered });
    } catch (error) {
      const message = mensajeDeError(error, 'Error al actualizar vehículo');
      throw new Error(message);
    }
  },

  /**
   * Soft delete a vehicle (logical deletion)
   */
  deleteVehiculo: async (id: number) => {
    try {
      await vehiculosService.softDelete(String(id));
      // Refetch vehicles after soft delete
      await get().fetchAllVehiculos();
    } catch (error) {
      const message = mensajeDeError(error, 'Error al eliminar vehículo');
      throw new Error(message);
    }
  },
}));
