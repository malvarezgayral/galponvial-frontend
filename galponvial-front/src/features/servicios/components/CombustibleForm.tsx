/* eslint-disable @typescript-eslint/no-explicit-any */
import { ESTACIONES_SERVICIO } from '../estacionesServicio';
import React, { useState } from 'react';
import { combustibleService } from '../services/combustibleService';
import { CombustibleSuccessModal } from './CombustibleSuccessModal';
import type { CombustibleCargaRequest, CombustibleCargaResponse } from '../types';

interface CombustibleFormProps {
  vehiculoId: number;
  onSuccess?: (response: CombustibleCargaResponse) => void;
}

export const CombustibleForm: React.FC<CombustibleFormProps> = ({
  vehiculoId,
  onSuccess,
}) => {
  const todayString = new Date().toISOString().split('T')[0];

  const [formData, setFormData] = useState<CombustibleCargaRequest>({
    fecha_carga: todayString,
    despachante: '',
    destino: '',
    tipo_combustible: '',
    Galpón_Vial: '',
    km_actual: 0,
    cant_combustible_despachado: 0,
    chofer: '',
    estacion_servicio: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successData, setSuccessData] = useState<CombustibleCargaResponse | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const esNafta = formData.tipo_combustible.startsWith('Nafta');
  const cambiarLitros = (paso: number) => {
    setFormData((prev) => ({ ...prev, cant_combustible_despachado: Math.max(0, (Number(prev.cant_combustible_despachado) || 0) + paso) }));
    setErrors((prev) => ({ ...prev, cant_combustible_despachado: '' }));
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.fecha_carga) {
      newErrors.fecha_carga = 'La fecha de carga es obligatoria';
    } else {
      const selectedDate = formData.fecha_carga.split(' ')[0];
      if (selectedDate > todayString) {
        newErrors.fecha_carga = 'La fecha no puede ser mayor al día actual';
      }
    }

    if (!formData.tipo_combustible || formData.tipo_combustible.trim() === '') {
      newErrors.tipo_combustible = 'El tipo de combustible es obligatorio';
    }

    if (esNafta && !formData.destino?.trim()) {
      newErrors.destino = 'El destino es obligatorio';
    }

    if (!formData.cant_combustible_despachado || formData.cant_combustible_despachado <= 0) {
      newErrors.cant_combustible_despachado = 'La cantidad de combustible es obligatoria y debe ser mayor a 0';
    }

    if (!formData.chofer || formData.chofer.trim() === '') {
      newErrors.chofer = 'El chofer es obligatorio';
    }

    if (!formData.estacion_servicio || formData.estacion_servicio.trim() === '') {
      newErrors.estacion_servicio = 'La estación de servicio es obligatoria';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const numericValue = type === 'number' ? parseFloat(value) : value;

    setFormData((prev) => ({
      ...prev,
      [name]: numericValue,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: '',
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const { km_actual, destino, ...datos } = formData;
      const resto = esNafta ? { ...datos, destino: destino?.trim() } : datos;
      const payload = km_actual && km_actual > 0 ? { ...resto, km_actual } : resto;
      const response = await combustibleService.crearCarga(vehiculoId, payload);
      setSuccessData(response);
      setShowSuccessModal(true);

      if (onSuccess) {
        onSuccess(response);
      }
    } catch (error: any) {
      let errorMessage = 'Error al registrar la carga de combustible';

      if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      } else if (error.message) {
        errorMessage = error.message;
      }

      setGeneralError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFormData({
      fecha_carga: todayString,
      despachante: '',
      destino: '',
      tipo_combustible: '',
      Galpón_Vial: '',
      km_actual: 0,
      cant_combustible_despachado: 0,
      chofer: '',
      estacion_servicio: '',
    });
    setErrors({});
    setGeneralError(null);
  };

  const handleModalClose = () => {
    setShowSuccessModal(false);
    setSuccessData(null);
    handleReset();
  };

  const inputClass = (field: string) => `
    w-full px-4 py-2 border rounded-lg
    focus:outline-none focus:ring-2 focus:ring-[#378AFE]
    ${errors[field] ? 'border-red-500' : 'border-[var(--color-border-light)]'}
  `;

  return (
    <>
      <div className="w-full max-w-2xl mx-auto bg-white rounded-lg shadow-md p-8">
        <h2 className="text-3xl font-bold text-[var(--color-text-primary)] mb-6">
          Registrar Carga de Combustible
        </h2>

        {generalError && (
          <div className="mb-6 p-4 bg-red-100 border border-red-400 rounded-lg">
            <p className="text-red-700 font-medium">{generalError}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">

          {/* Fecha de carga */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Fecha de carga *
            </label>
            <input
              type="date"
              name="fecha_carga"
              value={formData.fecha_carga}
              max={todayString}
              onChange={handleChange}
              className={inputClass('fecha_carga')}
            />
            {errors.fecha_carga && (
              <p className="text-red-500 text-sm mt-1">{errors.fecha_carga}</p>
            )}
          </div>

          {/* Chofer */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Chofer *
            </label>
            <input
              type="text"
              name="chofer"
              value={formData.chofer || ''}
              onChange={handleChange}
              placeholder="Nombre del chofer"
              className={inputClass('chofer')}
            />
            {errors.chofer && (
              <p className="text-red-500 text-sm mt-1">{errors.chofer}</p>
            )}
          </div>

          {/* Estación de servicio */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Estación de servicio *
            </label>
            <select
              name="estacion_servicio"
              value={formData.estacion_servicio || ''}
              onChange={handleChange}
              className={inputClass('estacion_servicio')}
            >
              <option value="">Seleccionar estación...</option>
              {ESTACIONES_SERVICIO.map((estacion) => (
                <option key={estacion} value={estacion}>
                  {estacion}
                </option>
              ))}
            </select>
            {errors.estacion_servicio && (
              <p className="text-red-500 text-sm mt-1">{errors.estacion_servicio}</p>
            )}
          </div>

          {/* Despachante */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Despachante <span className="text-gray-500">(Opcional)</span>
            </label>
            <input
              type="text"
              name="despachante"
              value={formData.despachante || ''}
              onChange={handleChange}
              placeholder="Nombre del despachante"
              className="
                w-full px-4 py-2 border border-[var(--color-border-light)] rounded-lg
                focus:outline-none focus:ring-2 focus:ring-[#378AFE]
              "
            />
          </div>

          {/* Tipo de combustible */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Tipo de combustible *
            </label>
            <select
              name="tipo_combustible"
              value={formData.tipo_combustible}
              onChange={handleChange}
              className={`${inputClass('tipo_combustible')} bg-white`}
            >
              <option value="">Seleccione un tipo...</option>
              <option value="Diesel">Diesel</option>
              <option value="Diesel Premium">Diesel Premium</option>
              <option value="Nafta">Nafta</option>
              <option value="Nafta Súper">Nafta Súper</option>
              <option value="Nafta Premium">Nafta Premium</option>
              <option value="GNC">GNC</option>
              <option value="Otro">Otro</option>
            </select>
            {errors.tipo_combustible && (
              <p className="text-red-500 text-sm mt-1">{errors.tipo_combustible}</p>
            )}
          </div>

          {/* Naftas: destino y litros */}
          {esNafta && (
            <>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">Destino *</label>
                <input type="text" name="destino" maxLength={150} value={formData.destino || ''} onChange={handleChange} placeholder="Escribí el destino" className={inputClass('destino')} />
                {errors.destino && <p className="text-red-500 text-sm mt-1">{errors.destino}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">Litros *</label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => cambiarLitros(-1)} aria-label="Restar un litro" className="w-14 border border-[var(--color-border-light)] rounded-lg text-2xl cursor-pointer">−</button>
                  <input type="number" name="cant_combustible_despachado" value={formData.cant_combustible_despachado || ''} onChange={handleChange} placeholder="0" min="0" step="any" className={`${inputClass('cant_combustible_despachado')} text-center`} />
                  <button type="button" onClick={() => cambiarLitros(1)} aria-label="Sumar un litro" className="w-14 border border-[var(--color-border-light)] rounded-lg text-2xl cursor-pointer">+</button>
                </div>
                {errors.cant_combustible_despachado && <p className="text-red-500 text-sm mt-1">{errors.cant_combustible_despachado}</p>}
              </div>
            </>
          )}

          {/* Galpón Vial */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Galpón Vial <span className="text-xs font-normal text-[var(--color-text-secondary)]">(Opcional)</span>
            </label>
            <select
              name="Galpón_Vial"
              value={formData.Galpón_Vial}
              onChange={handleChange}
              className={`${inputClass('Galpón_Vial')} bg-white`}
            >
              <option value="">Seleccione una opción...</option>
              <option value="Depósito">Depósito</option>
              <option value="Tanque">Tanque</option>
            </select>
            {errors.Galpón_Vial && (
              <p className="text-red-500 text-sm mt-1">{errors.Galpón_Vial}</p>
            )}
          </div>

          {/* KM actuales */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              KM actuales <span className="text-xs font-normal text-[var(--color-text-secondary)]">(Opcional)</span>
            </label>
            <input
              type="number"
              name="km_actual"
              value={formData.km_actual || ''}
              onChange={handleChange}
              placeholder="0"
              min="0"
              step="1"
              className={inputClass('km_actual')}
            />
            {errors.km_actual && (
              <p className="text-red-500 text-sm mt-1">{errors.km_actual}</p>
            )}
          </div>

          {/* Cantidad de combustible despachado */}
          {!esNafta && (
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
                Cantidad de combustible despachado (litros) *
              </label>
              <input
                type="number"
                name="cant_combustible_despachado"
                value={formData.cant_combustible_despachado || ''}
                onChange={handleChange}
                placeholder="0.00"
                min="0"
                step="0.01"
                className={inputClass('cant_combustible_despachado')}
              />
              {errors.cant_combustible_despachado && (
                <p className="text-red-500 text-sm mt-1">{errors.cant_combustible_despachado}</p>
              )}
            </div>
          )}

          {/* Botones */}
          <div className="flex gap-4 pt-6">
            <button
              type="submit"
              disabled={loading}
              className="
                flex-1 px-6 py-3 bg-[#378AFE] text-white font-medium rounded-lg
                hover:bg-[#0962DE] disabled:opacity-50 disabled:cursor-not-allowed
                transition-colors duration-200 cursor-pointer
              "
            >
              {loading ? 'Registrando...' : 'Registrar Carga'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="
                flex-1 px-6 py-3 bg-gray-300 text-[var(--color-text-primary)] font-medium rounded-lg
                hover:bg-gray-400 disabled:opacity-50 disabled:cursor-not-allowed
                transition-colors duration-200 cursor-pointer
              "
            >
              Limpiar
            </button>
          </div>

          <p className="text-sm text-[var(--color-text-secondary)] mt-4">
            * Campos obligatorios
          </p>
        </form>
      </div>

      {showSuccessModal && successData && (
        <CombustibleSuccessModal data={successData} onClose={handleModalClose} />
      )}
    </>
  );
};