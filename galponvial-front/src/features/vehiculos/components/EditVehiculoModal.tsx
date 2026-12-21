import { useState, useEffect } from 'react';
import { Button } from '@/shared/ui/Button';
import { useVehiculosStore } from '../store';
import { useJurisdicciones, dependenciasPorId } from '@/shared/hooks/useJurisdicciones';
import type { Vehiculo, DropdownData } from '../types';
import { vehiculosService } from '../services/vehiculosService';
import { SelectorImagenes } from './SelectorImagenes';
import { useAppStore } from '@/app/stores/appStore';

interface EditVehiculoModalProps {
  isOpen: boolean;
  vehiculoId: number | null;
  dropdownData: DropdownData | null;
  onClose: () => void;
}

/**
 * Modal for editing a vehicle
 */
export const EditVehiculoModal: React.FC<EditVehiculoModalProps> = ({
  isOpen,
  vehiculoId,
  dropdownData,
  onClose,
}) => {
  const { vehiculos, updateVehiculo, fetchAllVehiculos } = useVehiculosStore();

  // Form state
  const [formData, setFormData] = useState<Partial<Vehiculo>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Find the vehicle to edit
  const vehiculo = vehiculoId ? vehiculos.find((v) => v.id_vehiculo === vehiculoId) : null;

  const { jurisdicciones } = useJurisdicciones();
  const idJurisdiccionElegida = Number(formData.infoAdicional?.jurisdiccion?.id_jurisdiccion) || 0;
  const dependenciasDisponibles = dependenciasPorId(jurisdicciones, idJurisdiccionElegida);

  // Imágenes: las nuevas se suben al guardar; quitar una ya subida es inmediato (solo superadmin)
  const { user } = useAppStore();
  const esSuperAdmin = !!user && 'rol' in user && user.rol === 'superadmin';
  const [nuevasImagenes, setNuevasImagenes] = useState<File[]>([]);

  useEffect(() => {
    if (!isOpen) setNuevasImagenes([]);
  }, [isOpen]);

  const quitarImagenExistente = async (imagenId: number) => {
    setError(null);
    try {
      await vehiculosService.quitarImagen(imagenId);
      await fetchAllVehiculos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar la imagen');
    }
  };

  // Initialize form when modal opens or vehicle changes
  useEffect(() => {
    if (isOpen && vehiculo) {
      setFormData({
        codigo: vehiculo.codigo,
        nombre: vehiculo.nombre,
        marca: vehiculo.marca,
        modelo: vehiculo.modelo,
        anio: vehiculo.anio,
        tipo_vehiculo: vehiculo.tipo_vehiculo,
        status: vehiculo.status,
        dependencia: vehiculo.dependencia,
        infoAdicional: {
          numero_motor: vehiculo.infoAdicional.numero_motor ?? '',
            numero_chasis: vehiculo.infoAdicional.numero_chasis ?? '',
            tipo_combustible: vehiculo.infoAdicional.tipo_combustible ?? '',
            patente: vehiculo.infoAdicional.patente ?? '',
            licencia_categoria: vehiculo.infoAdicional.licencia_categoria ?? '',
            licencia_clase: vehiculo.infoAdicional.licencia_clase ?? '',
            licencia_vencimiento: vehiculo.infoAdicional.licencia_vencimiento ?? '',
            observaciones: vehiculo.infoAdicional.observaciones ?? '',
          licencia_conductor: vehiculo.infoAdicional.licencia_conductor,
          color: vehiculo.infoAdicional.color,
          seguro_empresa: 'Provincia Seguros',
          poliza: vehiculo.infoAdicional.poliza,
          jurisdiccion: vehiculo.infoAdicional.jurisdiccion,
        },
      });
      setError(null);
      setSuccess(false);
      setFieldErrors({});
    }
  }, [isOpen, vehiculo]);

  if (!isOpen) return null;

  /**
   * Validate form before submission
   */
  const validateForm = (): { isValid: boolean; errors: Record<string, string> } => {
    const errors: Record<string, string> = {};
    const requiredFields = ['codigo', 'nombre', 'marca', 'modelo', 'anio', 'tipo_vehiculo', 'status', 'dependencia'];
    const requiredAdditionalFields = ['numero_motor', 'numero_chasis', 'tipo_combustible', 'patente', 'color', 'seguro_empresa', 'poliza', 'jurisdiccion'];

    for (const field of requiredFields) {
      const value = formData[field as keyof Vehiculo];
      if (!value) {
        errors[field] = 'Este campo es requerido';
      }
    }

    for (const field of requiredAdditionalFields) {
      if (field === 'jurisdiccion') {
        const jurisdiccion = formData.infoAdicional?.jurisdiccion as { id_jurisdiccion: number; nombre: string } | undefined;
        if (!jurisdiccion || jurisdiccion.id_jurisdiccion === 0) {
          errors[`infoAdicional.${field}`] = 'Este campo es requerido';
        }
      } else {
        const value = formData.infoAdicional?.[field as keyof Omit<typeof formData.infoAdicional, 'jurisdiccion'>];
        if (value === '' || value === 0) {
          errors[`infoAdicional.${field}`] = 'Este campo es requerido';
        }
      }
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
    };
  };

  /**
   * Handle form submission
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehiculo) return;

    const validation = validateForm();
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      await updateVehiculo(vehiculo.id_vehiculo, formData);
      if (nuevasImagenes.length > 0) {
        try {
          await vehiculosService.subirImagenes(vehiculo.id_vehiculo, nuevasImagenes);
          setNuevasImagenes([]);
          await fetchAllVehiculos();
        } catch (errImg) {
          const detalle = errImg instanceof Error ? errImg.message : 'error desconocido';
          throw new Error('Los datos se guardaron, pero las imágenes no se subieron: ' + detalle);
        }
      }
      setSuccess(true);
      // Close modal after 1.5 seconds on success
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al actualizar vehículo';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle input change
   */
  const handleInputChange = (
    field: string,
    value: any,
    isNested = false,
    nestedField?: string
  ) => {
    if (isNested && nestedField) {
      setFormData((prev) => ({
        ...prev,
        ...(nestedField === 'jurisdiccion' && { dependencia: '' }),
        infoAdicional: {
          numero_motor: prev.infoAdicional?.numero_motor ?? '',
            numero_chasis: prev.infoAdicional?.numero_chasis ?? '',
            tipo_combustible: prev.infoAdicional?.tipo_combustible ?? '',
            patente: prev.infoAdicional?.patente ?? '',
            licencia_categoria: prev.infoAdicional?.licencia_categoria ?? '',
            licencia_clase: prev.infoAdicional?.licencia_clase ?? '',
            licencia_vencimiento: prev.infoAdicional?.licencia_vencimiento ?? '',
            observaciones: prev.infoAdicional?.observaciones ?? '',
          licencia_conductor: prev.infoAdicional?.licencia_conductor ?? '',
          color: prev.infoAdicional?.color ?? '',
          seguro_empresa: prev.infoAdicional?.seguro_empresa ?? '',
          poliza: prev.infoAdicional?.poliza ?? '',
          jurisdiccion: nestedField === 'jurisdiccion' 
            ? { id_jurisdiccion: value, nombre: prev.infoAdicional?.jurisdiccion?.nombre ?? '' }
            : prev.infoAdicional?.jurisdiccion ?? { id_jurisdiccion: 0, nombre: '' },
          ...(nestedField !== 'jurisdiccion' && { [nestedField]: value }),
        } as any,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [field]: value,
      }));
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-8 max-w-2xl w-full mx-4 shadow-xl max-h-96 overflow-y-auto">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Editar Vehículo</h2>

        {/* Error message */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded text-red-800 text-sm whitespace-pre-line">
            {error}
          </div>
        )}

        {/* Success message */}
        {success && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded text-green-800 text-sm">
            ¡Vehículo actualizado correctamente!
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Row 1: Código y Nombre */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Código
              </label>
              <input
                type="text"
                value={formData.codigo || ''}
                onChange={(e) => handleInputChange('codigo', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.codigo ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              />
              {fieldErrors.codigo && <p className="text-red-500 text-sm mt-1">{fieldErrors.codigo}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nombre
              </label>
              <input
                type="text"
                value={formData.nombre || ''}
                onChange={(e) => handleInputChange('nombre', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.nombre ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              />
              {fieldErrors.nombre && <p className="text-red-500 text-sm mt-1">{fieldErrors.nombre}</p>}
            </div>
          </div>

          {/* Row 2: Marca y Modelo */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Marca
              </label>
              <input
                type="text"
                value={formData.marca || ''}
                onChange={(e) => handleInputChange('marca', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.marca ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              />
              {fieldErrors.marca && <p className="text-red-500 text-sm mt-1">{fieldErrors.marca}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Modelo
              </label>
              <input
                type="text"
                value={formData.modelo || ''}
                onChange={(e) => handleInputChange('modelo', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.modelo ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              />
              {fieldErrors.modelo && <p className="text-red-500 text-sm mt-1">{fieldErrors.modelo}</p>}
            </div>
          </div>

          {/* Row 3: Año, Tipo y Estado */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Año
              </label>
              <input
                type="number"
                value={formData.anio || ''}
                onChange={(e) => handleInputChange('anio', parseInt(e.target.value))}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.anio ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              />
              {fieldErrors.anio && <p className="text-red-500 text-sm mt-1">{fieldErrors.anio}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tipo
              </label>
              <select
                value={formData.tipo_vehiculo || ''}
                onChange={(e) => handleInputChange('tipo_vehiculo', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.tipo_vehiculo ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              >
                <option value="">Seleccionar tipo</option>
                {dropdownData?.tiposVehiculo.map((tipo) => (
                  <option key={tipo.id} value={tipo.value}>
                    {tipo.label}
                  </option>
                ))}
              </select>
              {fieldErrors.tipo_vehiculo && <p className="text-red-500 text-sm mt-1">{fieldErrors.tipo_vehiculo}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Estado
              </label>
              <select
                value={formData.status || ''}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.status ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading}
              >
                <option value="">Seleccionar estado</option>
                <option value="activo">Activos</option>
                <option value="inactivo">Inactivos</option>
                <option value="en_reparacion">En Reparación</option>
              </select>
              {fieldErrors.status && <p className="text-red-500 text-sm mt-1">{fieldErrors.status}</p>}
            </div>
          </div>

          {/* Row 4: Dependencia */}
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Dependencia
              </label>
              <select
                value={formData.dependencia || ''}
                onChange={(e) => handleInputChange('dependencia', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.dependencia ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                }`}
                disabled={loading || !idJurisdiccionElegida}
              >
                <option value="">
                  {idJurisdiccionElegida ? 'Seleccionar dependencia' : 'Primero seleccionar jurisdicción'}
                </option>
                {dependenciasDisponibles.map((d) => (
                  <option key={d.id_dependencia} value={d.nombre}>
                    {d.nombre}
                  </option>
                ))}
                {formData.dependencia &&
                  !dependenciasDisponibles.some((d) => d.nombre === formData.dependencia) && (
                    <option value={formData.dependencia}>{formData.dependencia} (anterior)</option>
                  )}
              </select>
              {fieldErrors.dependencia && <p className="text-red-500 text-sm mt-1">{fieldErrors.dependencia}</p>}
            </div>
          </div>

          {/* Info Adicional Section */}
          <div className="border-t pt-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Información Adicional</h3>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Color
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.color || ''}
                    onChange={(e) =>
                      handleInputChange('color', e.target.value, true, 'color')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.color'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.color'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.color']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Empresa de Seguros
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.seguro_empresa || 'Provincia Seguros'}
                    readOnly
                    style={{ backgroundColor: '#f3f4f6', cursor: 'not-allowed' }}
                    onChange={(e) =>
                      handleInputChange('seguro_empresa', e.target.value, true, 'seguro_empresa')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.seguro_empresa'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.seguro_empresa'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.seguro_empresa']}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Número de Motor
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.numero_motor || ''}
                    onChange={(e) =>
                      handleInputChange('numero_motor', e.target.value, true, 'numero_motor')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.numero_motor'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.numero_motor'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.numero_motor']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Número de Chasis
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.numero_chasis || ''}
                    onChange={(e) =>
                      handleInputChange('numero_chasis', e.target.value, true, 'numero_chasis')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.numero_chasis'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.numero_chasis'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.numero_chasis']}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tipo de Combustible
                  </label>
                  <select
                    value={formData.infoAdicional?.tipo_combustible || ''}
                    onChange={(e) =>
                      handleInputChange('tipo_combustible', e.target.value, true, 'tipo_combustible')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.tipo_combustible'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  >
                    <option value="">Seleccionar tipo</option>
                    <option value="Diesel">Diesel</option>
                    <option value="Euro">Euro</option>
                    <option value="Nafta">Nafta</option>
                    <option value="Ninguno">Ninguno</option>
                  </select>
                  {fieldErrors['infoAdicional.tipo_combustible'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.tipo_combustible']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Número de Patente
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.patente || ''}
                    onChange={(e) =>
                      handleInputChange('patente', e.target.value, true, 'patente')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.patente'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.patente'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.patente']}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Número de Póliza
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.poliza || ''}
                    onChange={(e) =>
                      handleInputChange('poliza', e.target.value, true, 'poliza')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.poliza'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.poliza'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.poliza']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Licencia Conductor
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.licencia_conductor || ''}
                    onChange={(e) =>
                      handleInputChange('licencia_conductor', e.target.value, true, 'licencia_conductor')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.licencia_conductor'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.licencia_conductor'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.licencia_conductor']}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Categoría
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.licencia_categoria || ''}
                    onChange={(e) =>
                      handleInputChange('licencia_categoria', e.target.value, true, 'licencia_categoria')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.licencia_categoria'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.licencia_categoria'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.licencia_categoria']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Clase
                  </label>
                  <input
                    type="text"
                    value={formData.infoAdicional?.licencia_clase || ''}
                    onChange={(e) =>
                      handleInputChange('licencia_clase', e.target.value, true, 'licencia_clase')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.licencia_clase'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.licencia_clase'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.licencia_clase']}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Fecha de Vencimiento
                  </label>
                  <input
                    type="date"
                    value={formData.infoAdicional?.licencia_vencimiento || ''}
                    onChange={(e) =>
                      handleInputChange('licencia_vencimiento', e.target.value, true, 'licencia_vencimiento')
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.licencia_vencimiento'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  />
                  {fieldErrors['infoAdicional.licencia_vencimiento'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.licencia_vencimiento']}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Jurisdicción
                  </label>
                  <select
                    value={formData.infoAdicional?.jurisdiccion?.id_jurisdiccion || ''}
                    onChange={(e) =>
                      handleInputChange(
                        'jurisdiccion',
                        parseInt(e.target.value),
                        true,
                        'jurisdiccion'
                      )
                    }
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                      fieldErrors['infoAdicional.jurisdiccion'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                    }`}
                    disabled={loading}
                  >
                    <option value="">Seleccionar jurisdicción</option>
                    {jurisdicciones.map((j) => (
                      <option key={j.id_jurisdiccion} value={j.id_jurisdiccion}>
                        {j.nombre}
                      </option>
                    ))}
                  </select>
                  {fieldErrors['infoAdicional.jurisdiccion'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.jurisdiccion']}</p>}
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Observaciones
                </label>
                <textarea
                  rows={3}
                  value={formData.infoAdicional?.observaciones || ''}
                  onChange={(e) =>
                    handleInputChange('observaciones', e.target.value, true, 'observaciones')
                  }
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                    fieldErrors['infoAdicional.observaciones'] ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                  }`}
                  disabled={loading}
                />
                {fieldErrors['infoAdicional.observaciones'] && <p className="text-red-500 text-sm mt-1">{fieldErrors['infoAdicional.observaciones']}</p>}
              </div>
            </div>


          {/* Imágenes (máximo 3) */}
          <div className="grid grid-cols-1">
            <SelectorImagenes
              archivos={nuevasImagenes}
              onChange={setNuevasImagenes}
              existentes={vehiculo?.imagenes ?? []}
              onQuitarExistente={esSuperAdmin ? quitarImagenExistente : undefined}
              disabled={loading}
            />
          </div>

          {/* Buttons */}
          <div className="flex gap-4 mt-6 border-t pt-4">
            <Button
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={loading}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              isLoading={loading}
              className="flex-1"
            >
              Guardar Cambios
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
