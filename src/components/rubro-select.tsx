"use client";

import { palabras, RUBROS } from "@/lib/rubros";

/** Selector de rubro. Con `value` vacío obliga a elegir: no hay uno por defecto. */
export function RubroSelect({ id, value, onChange }: { id: string; value: string; onChange: (rubro: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        Rubro
      </label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="" disabled>
          Elegí el rubro
        </option>
        {RUBROS.map((rubro) => (
          <option key={rubro} value={rubro}>
            {palabras(rubro).rubro}
          </option>
        ))}
      </select>
    </div>
  );
}
