import { apiClient } from '@/services/api';
import { API_ENDPOINTS } from '@/services/apiEndpoints';
import type {
  Vehiculo,
  CreateVehiculoPayload,
  DropdownData,
  RecordatoriosResponse,
  StatusUpdatesResponse,
  IncidentesResponse,
  CargasCombustibleResponse,
  CargaCombustible,
  Incidente,
  Recordatorio,
  VehiculosEnums,
  EnumsApiResponse,
  ImagenVehiculo,
} from '../types';

// Mensaje legible de un error de la API al subir o quitar imágenes
function mensajeImagenes(e: unknown): string {
  const m = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(m)) return m.join(' ');
  return m || (e instanceof Error ? e.message : 'Error desconocido');
}

// Licencia del conductor, categoría, clase y vencimiento son opcionales.
// Si quedan vacíos se mandan como null: un "" en la columna date de la base da error.
const CAMPOS_LICENCIA = ['licencia_conductor', 'licencia_categoria', 'licencia_clase', 'licencia_vencimiento'];
const licenciasVaciasANull = (info: object): Record<string, unknown> => {
  const copia: Record<string, unknown> = { ...info };
  for (const campo of CAMPOS_LICENCIA) {
    if (copia[campo] === '') copia[campo] = null;
  }
  return copia;
};

/**
 * Transform CreateVehiculoPayload to backend format
 * Converts jurisdiccion object to id_jurisdiccion
 */
const transformVehiculoPayload = (
  vehiculo: CreateVehiculoPayload
): Record<string, unknown> => {
  return {
    codigo: vehiculo.codigo,
    nombre: vehiculo.nombre,
    marca: vehiculo.marca,
    modelo: vehiculo.modelo,
    anio: vehiculo.anio,
    tipo_vehiculo: vehiculo.tipo_vehiculo,
    status: vehiculo.status,
    uso_combustible: vehiculo.uso_combustible,
    uso_km: vehiculo.uso_km,
    dependencia: vehiculo.dependencia,
    infoAdicional: licenciasVaciasANull({
      numero_motor: vehiculo.infoAdicional.numero_motor,
      numero_chasis: vehiculo.infoAdicional.numero_chasis,
      tipo_combustible: vehiculo.infoAdicional.tipo_combustible,
      patente: vehiculo.infoAdicional.patente,
      licencia_conductor: vehiculo.infoAdicional.licencia_conductor,
      licencia_categoria: vehiculo.infoAdicional.licencia_categoria,
      licencia_clase: vehiculo.infoAdicional.licencia_clase,
      licencia_vencimiento: vehiculo.infoAdicional.licencia_vencimiento,
      observaciones: vehiculo.infoAdicional.observaciones,
      color: vehiculo.infoAdicional.color,
      seguro_empresa: vehiculo.infoAdicional.seguro_empresa,
      poliza: vehiculo.infoAdicional.poliza,
      id_jurisdiccion: vehiculo.infoAdicional.jurisdiccion.id_jurisdiccion,
    }),
  };
};

/**
 * Transform Partial<Vehiculo> to backend format for updates
 * Converts jurisdiccion object to id_jurisdiccion if present
 */
const transformUpdatePayload = (vehiculo: Partial<Vehiculo>): Record<string, unknown> => {
  if (!vehiculo.infoAdicional) {
    return vehiculo;
  }

  return {
    ...vehiculo,
    dependencia: vehiculo.dependencia,
    infoAdicional: {
      ...licenciasVaciasANull(vehiculo.infoAdicional),
      id_jurisdiccion: vehiculo.infoAdicional.jurisdiccion
        ? vehiculo.infoAdicional.jurisdiccion.id_jurisdiccion
        : undefined,
      // Remove the jurisdiccion object since backend expects id_jurisdiccion
      jurisdiccion: undefined,
    },
  };
};

/**
 * Service for vehicle-related API calls
 */
export const vehiculosService = {
  /**
   * Convert enums to DropdownData format
   */
  enumsToDropdownData: (enums: VehiculosEnums): DropdownData => {
    return {
      tiposVehiculo: enums.TipoVehiculo.map((tipo, index) => ({
        id: index + 1,
        label: tipo.charAt(0).toUpperCase() + tipo.slice(1).replace(/_/g, ' '),
        value: tipo,
      })),
      estados: enums.VehiculoStatus.map((status, index) => ({
        id: index + 1,
        label: status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' '),
        value: status,
      })),
      // Map jurisdicciones from Jurisdiccion enum
      jurisdicciones: enums.Jurisdiccion.map((jurisdiccion, index) => ({
        id: index + 1,
        label: jurisdiccion,
        value: index + 1,
      })),
    };
  },
  /**
   * Fetch all vehicles
   * @returns Array of vehicles
   */
  getAll: async (): Promise<Vehiculo[]> => {
    const { data } = await apiClient.get(API_ENDPOINTS.VEHICULOS.LIST);
    // Handle both wrapped response and direct array response
    if (data && typeof data === 'object' && 'data' in data) {
      return Array.isArray(data.data) ? data.data : [data.data];
    }
    return Array.isArray(data) ? data : [];
  },

  /**
   * Fetch a vehicle by ID
   * @param id - Vehicle ID
   * @returns Vehicle details
   */
  getById: async (id: string): Promise<Vehiculo> => {
    const { data } = await apiClient.get(API_ENDPOINTS.VEHICULOS.DETAIL(id));
    return data;
  },

  /**
   * Create a new vehicle
   * @param vehiculo - Vehicle data to create
   * @returns Created vehicle with ID
   */
  create: async (vehiculo: CreateVehiculoPayload): Promise<Vehiculo> => {
    const transformedPayload = transformVehiculoPayload(vehiculo);
    const { data } = await apiClient.post(API_ENDPOINTS.VEHICULOS.CREATE, transformedPayload);
    return data;
  },

  /**
   * Update an existing vehicle (PATCH)
   * @param id - Vehicle ID
   * @param vehiculo - Vehicle data to update (partial)
   * @returns Updated vehicle
   */
  update: async (id: string, vehiculo: Partial<Vehiculo>): Promise<Vehiculo> => {
    const transformedPayload = transformUpdatePayload(vehiculo);
    const { data } = await apiClient.patch(API_ENDPOINTS.VEHICULOS.UPDATE(id), transformedPayload);
    // Handle both wrapped response and direct object response
    if (data && typeof data === 'object' && 'data' in data) {
      return data.data;
    }
    return data;
  },

  /**
   * Upload up to 3 images for a vehicle (multipart)
   */
  subirImagenes: async (vehiculoId: number, archivos: File[]): Promise<ImagenVehiculo[]> => {
    const fd = new FormData();
    archivos.forEach((f) => fd.append('imagenes', f, f.name));
    try {
      const { data } = await apiClient.post('/vehiculos/' + vehiculoId + '/imagenes', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data;
    } catch (e) {
      throw new Error(mensajeImagenes(e));
    }
  },

  /**
   * Remove one image (superadmin only)
   */
  quitarImagen: async (imagenId: number): Promise<void> => {
    try {
      await apiClient.delete('/vehiculos/imagenes/' + imagenId);
    } catch (e) {
      throw new Error(mensajeImagenes(e));
    }
  },

  /**
   * Soft delete a vehicle (logical deletion)
   * @param id - Vehicle ID
   */
  softDelete: async (id: string): Promise<void> => {
    await apiClient.put(`${API_ENDPOINTS.VEHICULOS.DELETE(id)}/eliminar`, { eliminado: true });
  },

  /**
   * Fetch dropdown options for vehicle creation/editing
   * TODO: Replace with actual API endpoint when available
   * @returns Object with dropdown options for tipos, estados, and jurisdicciones
   */
  getDropdownOptions: async (): Promise<DropdownData> => {
    // Mock data - replace with actual API call when backend is ready
    return {
      tiposVehiculo: [
        { id: 1, label: 'Camioneta', value: 'camioneta' },
        { id: 2, label: 'Auto', value: 'auto' },
        { id: 3, label: 'Camión', value: 'camion' },
        { id: 4, label: 'Moto', value: 'moto' },
        { id: 5, label: 'Utilitario', value: 'utilitario' },
      ],
      estados: [
        { id: 1, label: 'Activos', value: 'activo' },
        { id: 2, label: 'Inactivos', value: 'inactivo' },
        { id: 3, label: 'En Reparación', value: 'en_reparacion' },
      ],
      jurisdicciones: [
        { id: 1, label: 'Jurisdicción Centro', value: 1 },
        { id: 2, label: 'Jurisdicción Puerto', value: 2 },
        { id: 3, label: 'Jurisdicción Rural', value: 3 },
        { id: 4, label: 'Jurisdicción Costa', value: 4 },
      ],
    };
  },

  /**
   * Fetch enums from API for vehicle-related entities
   * @returns Object with arrays of enum values
   */
  getEnums: async (): Promise<VehiculosEnums> => {
    try {
      const { data } = await apiClient.get('/vehiculos/enums/estructura');
      // Handle both wrapped response and direct data response
      if (data && typeof data === 'object' && 'data' in data) {
        return (data as EnumsApiResponse).data;
      }
      return data;
    } catch (error) {
      console.error('Error fetching enums:', error);
      throw error;
    }
  },

  /**
   * Fetch reminders for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param page - Page number (default: 1)
   * @param pageSize - Items per page (default: 5)
   * @returns Paginated recordatorios
   */
  getRecordatorios: async (
    vehiculoId: number,
    page: number = 1,
    pageSize: number = 5
  ): Promise<RecordatoriosResponse> => {
    const { data } = await apiClient.get(
      `/vehiculos/${vehiculoId}/recordatorios-paginado?page=${page}&pageSize=${pageSize}`
    );
    return data.data || data;
  },

  /**
   * Fetch status updates for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param page - Page number (default: 1)
   * @param pageSize - Items per page (default: 5)
   * @returns Paginated status updates
   */
  getStatusUpdates: async (
    vehiculoId: number,
    page: number = 1,
    pageSize: number = 5
  ): Promise<StatusUpdatesResponse> => {
    const { data } = await apiClient.get(
      `/vehiculos/${vehiculoId}/status-updates?page=${page}&pageSize=${pageSize}`
    );
    return data.data || data;
  },

  /**
   * Fetch incidents for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param page - Page number (default: 1)
   * @param pageSize - Items per page (default: 10)
   * @returns Paginated incidentes
   */
  getIncidentes: async (
    vehiculoId: number,
    page: number = 1,
    pageSize: number = 10
  ): Promise<IncidentesResponse> => {
    const { data } = await apiClient.get(
      `/vehiculos/${vehiculoId}/incidentes?page=${page}&pageSize=${pageSize}`
    );
    return data.data || data;
  },

  /**
   * Fetch fuel charges for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param page - Page number (default: 1)
   * @param pageSize - Items per page (default: 5)
   * @returns Paginated cargas de combustible
   */
  getCargasCombustible: async (
    vehiculoId: number,
    page: number = 1,
    pageSize: number = 5
  ): Promise<CargasCombustibleResponse> => {
    const { data } = await apiClient.get(
      `/vehiculos/${vehiculoId}/combustible-cargas?page=${page}&pageSize=${pageSize}`
    );
    return data.data || data;
  },

  /**
   * Create a new recordatorio for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param payload - Recordatorio data
   * @returns Created recordatorio
   */
  createRecordatorio: async (
    vehiculoId: number,
    payload: { fecha: string; descripcion: string }
  ): Promise<Recordatorio> => {
    const { data } = await apiClient.post(
      `/vehiculos/${vehiculoId}/recordatorios`,
      payload
    );
    return data.data || data;
  },

  /**
   * Create a new carga de combustible for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param payload - Carga data
   * @returns Created carga
   */
  createCargaCombustible: async (
    vehiculoId: number,
    payload: {
      fecha_carga: string;
      despachante: string;
      km_actual?: number | null;
      cant_combustible_despachado: number;
    }
  ): Promise<CargaCombustible> => {
    const { data } = await apiClient.post(
      `/vehiculos/${vehiculoId}/combustible-cargas`,
      payload
    );
    return data.data || data;
  },

  /**
   * Create a new incidente for a vehicle
   * @param vehiculoId - Vehicle ID
   * @param payload - Incidente data
   * @returns Created incidente
   */
  createIncidente: async (
    vehiculoId: number,
    payload: {
      fecha: string;
      tipo: string;
      descripcion: string;
      falla: 'baja' | 'media' | 'alta';
      id_usuario: number;
    }
  ): Promise<Incidente> => {
    const { id_usuario } = payload;
    console.log(id_usuario)
    const dniNumber = Number(id_usuario);
    console.log('Creating incidente with DNI:', dniNumber);
    if (isNaN(dniNumber)) {
      throw new Error('DNI must be a valid number');
    }
    payload.id_usuario = dniNumber;
    const { data } = await apiClient.post(
      `/vehiculos/${vehiculoId}/incidentes`,
      payload
    );
    return data.data || data;
  },

  /**
   * Update the status of an incidente
   * @param incidenteId - Incidente ID
   * @param estado - New status for the incidente
   * @returns Updated incidente
   */
  updateIncidenteStatus: async (
    incidenteId: number,
    estado: 'pendiente' | 'resuelto' | 'cerrado'
  ): Promise<Incidente> => {
    const { data } = await apiClient.patch(`/incidentes/${incidenteId}/estado`, {
      estado,
    });
    return data.data || data;
  },
};
