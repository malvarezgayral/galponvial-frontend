import React, { useState, useEffect } from "react";
import { Button } from "@/shared/ui/Button";
import { useVehiculosStore } from "../store";
import { useJurisdicciones, dependenciasPorId } from "@/shared/hooks/useJurisdicciones";
import type { CreateVehiculoPayload, DropdownData } from "../types";
import { SelectorImagenes } from "./SelectorImagenes";

const INITIAL_FORM_STATE: CreateVehiculoPayload = {
  codigo: "",
  nombre: "",
  marca: "",
  modelo: "",
  anio: new Date().getFullYear(),
  tipo_vehiculo: "",
  status: "activo",
  uso_combustible: 0,
  uso_km: 0,
  dependencia: "",
  infoAdicional: {
    numero_motor: "",
    numero_chasis: "",
    tipo_combustible: "",
    patente: "",
    licencia_conductor: "",
    licencia_categoria: "",
    licencia_clase: "",
    licencia_vencimiento: "",
    observaciones: "",
    color: "",
    seguro_empresa: "Provincia Seguros",
    poliza: "",
    jurisdiccion: {
      id_jurisdiccion: 0,
      nombre: "",
    },
  },
};

interface CreateVehiculoFormProps {
  dropdownData: DropdownData | null;
}

/**
 * Form component for creating new vehicles
 */
export const CreateVehiculoForm: React.FC<CreateVehiculoFormProps> = ({
  dropdownData,
}) => {
  const [formData, setFormData] =
    useState<CreateVehiculoPayload>(INITIAL_FORM_STATE);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [imagenes, setImagenes] = useState<File[]>([]);

  const {
    createLoading,
    createError,
    createSuccess,
    createVehiculo,
    resetCreateState,
  } = useVehiculosStore();

  /**
   * Handle input changes for main vehicle fields
   */
  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    field: keyof Omit<CreateVehiculoPayload, "infoAdicional">,
  ) => {
    const { value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [field]:
        field === "anio"
          ? parseInt(value, 10)
          : field === "uso_combustible" || field === "uso_km"
            ? parseFloat(value)
            : value,
    }));
  };

  const { jurisdicciones } = useJurisdicciones();
  const idJurisdiccionElegida = Number(formData.infoAdicional.jurisdiccion?.id_jurisdiccion) || 0;
  const dependenciasDisponibles = dependenciasPorId(jurisdicciones, idJurisdiccionElegida);

  /**
   * Handle input changes for additional info fields
   */
  const handleAdditionalInfoChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
    field: keyof CreateVehiculoPayload["infoAdicional"],
  ) => {
    const { value } = e.target;

    setFormData((prev) => {
      if (field === "jurisdiccion") {
        return {
          ...prev,
          dependencia: "",
          infoAdicional: {
            ...prev.infoAdicional,
            jurisdiccion: {
              id_jurisdiccion: parseInt(value, 10),
              nombre: "",
            },
          },
        };
      }
      return {
        ...prev,
        infoAdicional: {
          ...prev.infoAdicional,
          [field]: value,
        },
      };
    });
  };

  /**
   * Validate form before submission
   */
  const validateForm = (): {
    isValid: boolean;
    errors: Record<string, string>;
  } => {
    const errors: Record<string, string> = {};
    const requiredFields = [
      "codigo",
      "nombre",
      "marca",
      "modelo",
      "tipo_vehiculo",
      "status",
      "anio",
      "dependencia",
    ];

    const requiredAdditionalFields = [
      "numero_motor",
      "numero_chasis",
      "tipo_combustible",
      "patente",
      "color",
      "seguro_empresa",
      "poliza",
      "jurisdiccion",
    ];

    for (const field of requiredFields) {
      const value =
        formData[field as keyof Omit<CreateVehiculoPayload, "infoAdicional">];
      // Para campos numéricos como uso_combustible y uso_km, validar que sean >= 0
      if (field === "uso_combustible" || field === "uso_km") {
        if (typeof value !== "number" || value < 0) {
          errors[field] = "Este campo es requerido";
        }
      } else {
        if (!value) {
          errors[field] = "Este campo es requerido";
        }
      }
    }

    for (const field of requiredAdditionalFields) {
      if (field === "jurisdiccion") {
        const jurisdiccion = formData.infoAdicional.jurisdiccion as {
          id_jurisdiccion: number;
          nombre: string;
        };
        if (!jurisdiccion || jurisdiccion.id_jurisdiccion === 0) {
          errors[`infoAdicional.${field}`] = "Este campo es requerido";
        }
      } else {
        const value =
          formData.infoAdicional[
            field as keyof Omit<typeof formData.infoAdicional, "jurisdiccion">
          ];
        if (value === "" || value === 0) {
          errors[`infoAdicional.${field}`] = "Este campo es requerido";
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
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const validation = validateForm();
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    // Los usos son opcionales: si quedan vacíos se guarda 0
    await createVehiculo({
      ...formData,
      uso_combustible: Number.isFinite(formData.uso_combustible) ? formData.uso_combustible : 0,
      uso_km: Number.isFinite(formData.uso_km) ? formData.uso_km : 0,
    }, imagenes);
  };

  /**
   * Clean the form
   */
  const cleanForm = () => {
    setFormData(INITIAL_FORM_STATE);
    setImagenes([]);
    resetCreateState();
    setShowSuccess(false);
    setShowError(false);
  };

  useEffect(() => {
    if (createSuccess) {
      setShowSuccess(true);

      // Ocultar mensaje después de 3 segundos
      const hideTimer = setTimeout(() => {
        setShowSuccess(false);
      }, 3000);

      // Limpiar formulario después de 3.5 segundos (después de ocultar el mensaje)
      const cleanTimer = setTimeout(() => {
        setFormData(INITIAL_FORM_STATE);
        setImagenes([]);
        resetCreateState();
      }, 3500);

      return () => {
        clearTimeout(hideTimer);
        clearTimeout(cleanTimer);
      };
    }
  }, [createSuccess, resetCreateState]);

  // Handle error message
  useEffect(() => {
    if (createError) {
      setShowError(true);
      const timer = setTimeout(() => setShowError(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [createError]);

  return (
    <div className="bg-gray-100 p-8 rounded-lg">
      {/* Success Message */}
      {showSuccess && (
        <div className="mb-6 p-4 bg-green-100 border border-green-400 text-green-700 rounded-lg">
          ✓ Vehículo creado exitosamente
        </div>
      )}

      {/* Error Message */}
      {showError && (
        <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg whitespace-pre-line">
          ✗ {createError || "Error al crear el vehículo"}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Main Vehicle Information */}
        <div>
          <h3 className="text-2xl font-semibold text-gray-900 mb-6">
            Crear Nuevo Vehículo
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Código */}
            <div>
              <label
                htmlFor="codigo"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Código vehículo
              </label>
              <input
                id="codigo"
                type="text"
                placeholder="Ej: JWLF89-X"
                value={formData.codigo}
                onChange={(e) => handleInputChange(e, "codigo")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.codigo
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.codigo && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.codigo}
                </p>
              )}
            </div>

            {/* Estado */}
            <div>
              <label
                htmlFor="status"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Estado
              </label>
              <select
                id="status"
                value={formData.status}
                onChange={(e) => handleInputChange(e, "status")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 bg-white ${
                  fieldErrors.status
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              >
                <option value="">Selecciona un estado</option>
                {dropdownData?.estados.map((option) => (
                  <option key={option.id} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.status}
                </p>
              )}
            </div>

            {/* Nombre */}
            <div>
              <label
                htmlFor="nombre"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Nombre
              </label>
              <input
                id="nombre"
                type="text"
                placeholder="Ej: Camioneta Toyota Last Gen 4"
                value={formData.nombre}
                onChange={(e) => handleInputChange(e, "nombre")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.nombre
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.nombre && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.nombre}
                </p>
              )}
            </div>

            {/* Uso de Combustible */}
            <div>
              <label
                htmlFor="uso_combustible"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Uso de Combustible (L/100km)
              </label>
              <input
                id="uso_combustible"
                type="number"
                min="0"
                step="0.1"
                placeholder="Ej: 8.5"
                value={formData.uso_combustible}
                onChange={(e) => handleInputChange(e, "uso_combustible")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.uso_combustible
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.uso_combustible && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.uso_combustible}
                </p>
              )}
            </div>

            {/* Marca */}
            <div>
              <label
                htmlFor="marca"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Marca
              </label>
              <input
                id="marca"
                type="text"
                placeholder="Ej: Toyota"
                value={formData.marca}
                onChange={(e) => handleInputChange(e, "marca")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.marca
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.marca && (
                <p className="text-red-500 text-sm mt-1">{fieldErrors.marca}</p>
              )}
            </div>

            {/* Uso de Kilometraje */}
            <div>
              <label
                htmlFor="uso_km"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Uso de kilometraje (km/año)
              </label>
              <input
                id="uso_km"
                type="number"
                min="0"
                step="100"
                placeholder="Ej: 50000"
                value={formData.uso_km}
                onChange={(e) => handleInputChange(e, "uso_km")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.uso_km
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.uso_km && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.uso_km}
                </p>
              )}
            </div>

            {/* Modelo */}
            <div>
              <label
                htmlFor="modelo"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Modelo
              </label>
              <input
                id="modelo"
                type="text"
                placeholder="Ej: D-max"
                value={formData.modelo}
                onChange={(e) => handleInputChange(e, "modelo")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.modelo
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.modelo && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.modelo}
                </p>
              )}
            </div>

            {/* Tipo de vehículo */}
            <div>
              <label
                htmlFor="tipo_vehiculo"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Tipo de vehículo
              </label>
              <select
                id="tipo_vehiculo"
                value={formData.tipo_vehiculo}
                onChange={(e) => handleInputChange(e, "tipo_vehiculo")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 bg-white ${
                  fieldErrors.tipo_vehiculo
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              >
                <option value="">Selecciona un tipo</option>
                {dropdownData?.tiposVehiculo.map((option) => (
                  <option key={option.id} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.tipo_vehiculo && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.tipo_vehiculo}
                </p>
              )}
            </div>

            {/* Año */}
            <div>
              <label
                htmlFor="anio"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Año
              </label>
              <input
                id="anio"
                type="number"
                min="1900"
                max={new Date().getFullYear()}
                placeholder="Ej: 2020"
                value={formData.anio}
                onChange={(e) => handleInputChange(e, "anio")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.anio
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.anio && (
                <p className="text-red-500 text-sm mt-1">{fieldErrors.anio}</p>
              )}
            </div>

            {/* Imágenes (máximo 3) */}
            <SelectorImagenes
              archivos={imagenes}
              onChange={setImagenes}
              disabled={createLoading}
            />

            {/* Jurisdicción */}
            <div>
              <label
                htmlFor="jurisdiccion"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Jurisdicción
              </label>
              <select
                id="jurisdiccion"
                value={formData.infoAdicional.jurisdiccion?.id_jurisdiccion || ""}
                onChange={(e) => handleAdditionalInfoChange(e, "jurisdiccion")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 bg-white ${
                  fieldErrors["infoAdicional.jurisdiccion"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              >
                <option value="">Selecciona una jurisdicción</option>
                {jurisdicciones.map((j) => (
                  <option key={j.id_jurisdiccion} value={j.id_jurisdiccion}>
                    {j.nombre}
                  </option>
                ))}
              </select>
              {fieldErrors["infoAdicional.jurisdiccion"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.jurisdiccion"]}
                </p>
              )}
            </div>

            {/* Dependencia (debajo de Jurisdicción) */}
            <div className="hidden md:block" aria-hidden="true" />
            <div>
              <label
                htmlFor="dependencia"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Dependencia
              </label>
              <select
                id="dependencia"
                value={formData.dependencia}
                onChange={(e) => handleInputChange(e, "dependencia")}
                disabled={!idJurisdiccionElegida}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors.dependencia
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              >
                <option value="">
                  {idJurisdiccionElegida
                    ? "Selecciona una dependencia"
                    : "Primero selecciona una jurisdicción"}
                </option>
                {dependenciasDisponibles.map((d) => (
                  <option key={d.id_dependencia} value={d.nombre}>
                    {d.nombre}
                  </option>
                ))}
              </select>
              {fieldErrors.dependencia && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors.dependencia}
                </p>
              )}
            </div>
          </div>
        </div>
        {/* Additional Information */}
        <div>
          <h3 className="text-lg font-semibold mb-4 text-gray-800">
            Información adicional
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Color */}
            <div>
              <label
                htmlFor="color"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Color
              </label>
              <input
                id="color"
                type="text"
                placeholder="Ej: Rojo"
                value={formData.infoAdicional.color}
                onChange={(e) => handleAdditionalInfoChange(e, "color")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.color"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.color"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.color"]}
                </p>
              )}
            </div>

            {/* Empresa de seguros */}
            <div>
              <label
                htmlFor="seguro_empresa"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Empresa de Seguros
              </label>
              <input
                id="seguro_empresa"
                type="text"
                readOnly
                style={{ backgroundColor: "#f3f4f6", cursor: "not-allowed" }}
                value={formData.infoAdicional.seguro_empresa}
                onChange={(e) =>
                  handleAdditionalInfoChange(e, "seguro_empresa")
                }
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.seguro_empresa"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.seguro_empresa"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.seguro_empresa"]}
                </p>
              )}
            </div>

            {/* Número de motor */}
            <div>
              <label
                htmlFor="numero_motor"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Número de motor
              </label>
              <input
                id="numero_motor"
                type="text"
                placeholder="Ej: MOT123456"
                value={formData.infoAdicional.numero_motor}
                onChange={(e) => handleAdditionalInfoChange(e, "numero_motor")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.numero_motor"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.numero_motor"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.numero_motor"]}
                </p>
              )}
            </div>

            {/* Número de chasis */}
            <div>
              <label
                htmlFor="numero_chasis"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Número de chasis
              </label>
              <input
                id="numero_chasis"
                type="text"
                placeholder="Ej: CHA987654"
                value={formData.infoAdicional.numero_chasis}
                onChange={(e) => handleAdditionalInfoChange(e, "numero_chasis")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.numero_chasis"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.numero_chasis"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.numero_chasis"]}
                </p>
              )}
            </div>

            {/* Tipo de combustible */}
            <div>
              <label
                htmlFor="tipo_combustible"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Tipo de combustible
              </label>
              <select
                id="tipo_combustible"
                value={formData.infoAdicional.tipo_combustible}
                onChange={(e) => handleAdditionalInfoChange(e, "tipo_combustible")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 bg-white ${
                  fieldErrors["infoAdicional.tipo_combustible"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              >
                <option value="">Selecciona un tipo</option>
                <option value="Diesel">Diesel</option>
                <option value="Euro">Euro</option>
                <option value="Nafta">Nafta</option>
                <option value="Ninguno">Ninguno</option>
              </select>
              {fieldErrors["infoAdicional.tipo_combustible"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.tipo_combustible"]}
                </p>
              )}
            </div>

            {/* Número de patente */}
            <div>
              <label
                htmlFor="patente"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Número de patente
              </label>
              <input
                id="patente"
                type="text"
                placeholder="Ej: AB123CD"
                value={formData.infoAdicional.patente}
                onChange={(e) => handleAdditionalInfoChange(e, "patente")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.patente"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.patente"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.patente"]}
                </p>
              )}
            </div>

            {/* Póliza */}
            <div>
              <label
                htmlFor="poliza"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Número de Póliza
              </label>
              <input
                id="poliza"
                type="text"
                placeholder="Ej: 123456789"
                value={formData.infoAdicional.poliza}
                onChange={(e) => handleAdditionalInfoChange(e, "poliza")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.poliza"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.poliza"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.poliza"]}
                </p>
              )}
            </div>

            {/* Licencia del conductor */}
            <div>
              <label
                htmlFor="licencia_conductor"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Licencia del conductor
              </label>
              <input
                id="licencia_conductor"
                type="text"
                placeholder="Ej: LC887"
                value={formData.infoAdicional.licencia_conductor}
                onChange={(e) =>
                  handleAdditionalInfoChange(e, "licencia_conductor")
                }
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.licencia_conductor"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.licencia_conductor"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.licencia_conductor"]}
                </p>
              )}
            </div>

            {/* Categoría */}
            <div>
              <label
                htmlFor="licencia_categoria"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Categoría
              </label>
              <input
                id="licencia_categoria"
                type="text"
                placeholder="Ej: B1"
                value={formData.infoAdicional.licencia_categoria}
                onChange={(e) => handleAdditionalInfoChange(e, "licencia_categoria")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.licencia_categoria"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.licencia_categoria"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.licencia_categoria"]}
                </p>
              )}
            </div>

            {/* Clase */}
            <div>
              <label
                htmlFor="licencia_clase"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Clase
              </label>
              <input
                id="licencia_clase"
                type="text"
                placeholder="Ej: Profesional"
                value={formData.infoAdicional.licencia_clase}
                onChange={(e) => handleAdditionalInfoChange(e, "licencia_clase")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.licencia_clase"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.licencia_clase"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.licencia_clase"]}
                </p>
              )}
            </div>

            {/* Fecha de vencimiento */}
            <div>
              <label
                htmlFor="licencia_vencimiento"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Fecha de vencimiento
              </label>
              <input
                id="licencia_vencimiento"
                type="date"
                value={formData.infoAdicional.licencia_vencimiento}
                onChange={(e) => handleAdditionalInfoChange(e, "licencia_vencimiento")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.licencia_vencimiento"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.licencia_vencimiento"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.licencia_vencimiento"]}
                </p>
              )}
            </div>

            {/* Observaciones */}
            <div>
              <label
                htmlFor="observaciones"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Observaciones
              </label>
              <textarea
                id="observaciones"
                rows={3}
                placeholder="Ej: Comentarios sobre el vehículo"
                value={formData.infoAdicional.observaciones ?? ""}
                onChange={(e) => handleAdditionalInfoChange(e, "observaciones")}
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                  fieldErrors["infoAdicional.observaciones"]
                    ? "border-red-500 focus:ring-red-500"
                    : "border-gray-300 focus:ring-blue-500"
                }`}
              />
              {fieldErrors["infoAdicional.observaciones"] && (
                <p className="text-red-500 text-sm mt-1">
                  {fieldErrors["infoAdicional.observaciones"]}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-4 justify-end pt-4">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={cleanForm}
            disabled={createLoading}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={createLoading}
          >
            Guardar
          </Button>
        </div>
      </form>
    </div>
  );
};
