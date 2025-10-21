import { useState, useMemo, useEffect } from "react";

export default function ExoGasCalculator() {
  // Entradas
  const [N, setN] = useState(3);            // personas
  const [q, setQ] = useState(2);            // meses entre compras
  const [k, setK] = useState(1);            // garrafas por compra
  const [P, setP] = useState(1150);         // UYU por garrafa
  const [Muser, setMuser] = useState(60);   // min/día
  const [autoMinutes, setAutoMinutes] = useState(false); // estimar Muser = 25×N

  // Cuando está activa la estimación, actualiza Muser con 25×N (clipeado 10–180)
  useEffect(() => {
    if (autoMinutes) {
      const est = Math.round(25 * N);
      const clipped = Math.max(10, Math.min(180, est));
      setMuser(clipped);
    }
  }, [N, autoMinutes]);

  // Constantes técnicas
  const TS = 0.30, VS = 0.85, BMP = 0.45, eta = 0.0;
  const rhoCH4 = 0.716, GWP = 27.9, PCI_CH4 = 50, PCI_LPG = 46, EF_LPG = 2.985;
  const CYLINDER_KG = 13;              // kg por garrafa

  // Capacidad base: 50 min/día cuando los residuos son 1,5 kg/día (3 pers × 0,5).
  const CAP_MIN_PER_DAY_BASE = 50;     // min/día a 1,5 kg/día
  const REF_WASTE_KG_DAY = 1.5;        // kg/día de referencia

  // Equivalentes CO₂
  const KG_CO2_PER_KM_CAR = 0.192;
  const KG_CO2_PER_TREE_YEAR = 21;

  const result = useMemo(() => {
    // Sanitizar
    const n = Math.max(1, Number.isFinite(N) ? N : 1);
    const monthsPerPurchase = Number(q) > 0 ? Number(q) : 1;
    const perPurchase = Math.max(1, Number.isFinite(k) ? k : 1);
    const price = Number.isFinite(P) && P > 0 ? P : 1150;
    const mUser = Math.max(1, Number.isFinite(Muser) ? Muser : 60);

    // Consumo y gasto base
    const C_year = (12 / monthsPerPurchase) * perPurchase; // garrafas/año
    const Spend_year_base = C_year * price;                // UYU/año

    // Residuos (0,5 kg/pers·día)
    const m_res_day = n * 0.5;                 // kg/día
    const m_res_wet = m_res_day * 365;         // kg/año
    const m_VS_day = m_res_day * TS * VS;      // kg VS/día
    const m_VS = m_res_wet * TS * VS;          // kg VS/año

    // Producción de CH4
    const V_CH4_day = m_VS_day * BMP;          // Nm³ CH4/día
    const V_CH4 = m_VS * BMP;                  // Nm³ CH4/año
    const m_CH4 = V_CH4 * rhoCH4;              // kg/año

    // Capacidad dinámica de minutos por día (escala con CH4 relativo al caso de referencia)
    const V_CH4_ref_day = REF_WASTE_KG_DAY * TS * VS * BMP; // Nm³ CH4/día referencia
    const r_CH4 = V_CH4_ref_day > 0 ? (V_CH4_day / V_CH4_ref_day) : 0;
    const cap_minutes_day = Math.max(0, CAP_MIN_PER_DAY_BASE * r_CH4); // min/día disponibles por residuos actuales

    // Emisiones evitadas por desvío de residuos
    const E_res = m_CH4 * (1 - eta) * GWP; // kg CO2e/año

    // GLP desplazado potencial por energía producida
    const E_CH4 = m_CH4 * PCI_CH4;              // MJ/año
    const m_LPG_phys = E_CH4 / PCI_LPG;         // kg/año
    const cyl_phys = m_LPG_phys / CYLINDER_KG;  // garrafas/año

    // Cobertura y utilización
    const f_cover = Math.min(1, cap_minutes_day / mUser);                 // % de tu uso cubierto por ExoGas
    const u_util = cap_minutes_day > 0 ? Math.min(1, mUser / cap_minutes_day) : 0; // % de capacidad usada

    // Ahorro absoluto (limitado por producción y baseline)
    const cyl_saved = Math.min(cyl_phys * u_util, C_year);
    const m_LPG_saved = cyl_saved * CYLINDER_KG;

    // Emisiones totales evitadas
    const E_GLP = m_LPG_saved * EF_LPG;         // kg CO2/año
    const E_total = E_res + E_GLP;              // kg CO2e/año
    const E_total_6yr = E_total * 6;

    // Ahorro $
    const Save_year = cyl_saved * price;        // UYU/año
    const Save_6yr = Save_year * 6;

    // Equivalentes CO₂
    const eq_car_km_year = E_total / KG_CO2_PER_KM_CAR;
    const eq_trees_year  = E_total / KG_CO2_PER_TREE_YEAR;

    // Gasto con ExoGas para la comparación de barras
    const Spend_year_with = (C_year - cyl_saved) * price;

    // --- Mejora 1: badge "Uso" explícito (capado solo por minutos, no por baseline) ---
    const usageCapCyl = cyl_phys * Math.min(1, mUser / Math.max(1, cap_minutes_day));

    // Badges de límites (producción, uso, baseline)
    const limits = [
      { key: "phys",     name: "Producción de biogás",          value: cyl_phys },
      { key: "usage",    name: "Uso declarado (minutos)",       value: usageCapCyl },
      { key: "baseline", name: "Consumo actual (garrafas/año)", value: C_year },
    ];
    const minCap = Math.min(cyl_phys, usageCapCyl, C_year);
    let limiting;
    if (minCap === usageCapCyl) limiting = { key: "usage", name: "Uso declarado (minutos)", value: usageCapCyl };
    else if (minCap === cyl_phys) limiting = { key: "phys", name: "Producción de biogás", value: cyl_phys };
    else limiting = { key: "baseline", name: "Consumo actual (garrafas/año)", value: C_year };

    return {
      n, price, C_year, perPurchase, monthsPerPurchase,
      Spend_year_base, Spend_year_with,
      m_res_day, m_res_wet, m_VS, V_CH4, m_CH4,
      cap_minutes_day, r_CH4,
      E_res, E_GLP, E_total, E_total_6yr,
      cyl_phys, cyl_saved, f_cover, u_util,
      Save_year, Save_6yr,
      eq_car_km_year, eq_trees_year,
      limits, limiting,
    };
  }, [N, q, k, P, Muser]);

  // Gráfico de barras (Gasto anual)
  const maxBar = Math.max(result.Spend_year_base, result.Spend_year_with, 1);
  const wBase = Math.round((result.Spend_year_base / maxBar) * 100);
  const wWith = Math.round((result.Spend_year_with / maxBar) * 100);

  // Handler del slider: si el usuario mueve manualmente, desactiva la estimación
  const onMinutesChange = (e) => {
    setAutoMinutes(false);
    setMuser(parseInt(e.target.value));
  };

  // --- Mejora 2: clip visual de la capacidad mostrada (no afecta cálculos) ---
  const capMinutesDisplay = Math.min(180, Math.max(0, result.cap_minutes_day));

  return (
    <div className="max-w-2xl w-full mx-auto p-6 bg-white rounded-2xl shadow-lg space-y-6 text-gray-800">
      <h2 className="text-2xl font-semibold text-center text-green-700">Calculadora de Ahorro ExoGas</h2>

      {/* Entradas */}
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block mb-1">👨‍👩‍👧 Personas en tu hogar: <b>{N}</b></label>
          <input
            type="range" min="1" max="10" value={N}
            onChange={(e) => setN(parseInt(e.target.value))}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">
            Consideramos 0,5 kg de residuos por persona por día ({(N*0.5).toFixed(1)} kg/día).
          </p>
        </div>

        <div>
          <label className="block mb-1">🕐 Cada cuántos meses comprás:</label>
          <select
            value={q}
            onChange={(e) => setQ(parseFloat(e.target.value))}
            className="w-full border rounded p-2"
          >
            <option value="1">Cada 1 mes</option>
            <option value="2">Cada 2 meses</option>
            <option value="3">Cada 3 meses</option>
            <option value="6">Cada 6 meses</option>
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Frecuencia actual, una compra cada {q} mes(es).
          </p>
        </div>

        <div>
          <label className="block mb-1">🧯 Garrafas por compra:</label>
          <input
            type="number" min="1" max="10" value={k}
            onChange={(e) => setK(Math.max(1, parseInt(e.target.value)||1))}
            className="w-full border rounded p-2"
          />
          <p className="text-xs text-gray-500 mt-1">
            Hoy comprás {(12/Number(q)*Number(k)).toFixed(2)} garrafas por año.
          </p>
        </div>

        <div>
          <label className="block mb-1">💰 Precio por garrafa en UYU:</label>
          <input
            type="number" inputMode="numeric" value={P}
            onChange={(e) => { const v = parseFloat(e.target.value); setP(Number.isFinite(v) ? v : 0); }}
            className="w-full border rounded p-2"
          />
        </div>

        <div className="md:col-span-2">
          <div className="flex items-center justify-between">
            <label className="block mb-1">🔥 Minutos de cocina con gas por día: <b>{Muser}</b></label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoMinutes}
                onChange={(e) => setAutoMinutes(e.target.checked)}
              />
              <span>No sé mis minutos, estimar 25×personas</span>
            </label>
          </div>
          <input
            type="range" min="10" max="180" step="1" value={Muser}
            onChange={onMinutesChange}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">
            Con tus residuos actuales, ExoGas aporta ≈ <b>{capMinutesDisplay.toFixed(0)}</b> min/día.
            Cobertura de tu uso: <b>{(result.f_cover*100).toFixed(0)}%</b>.
            Utilizás <b>{(result.u_util*100).toFixed(0)}%</b> de la capacidad diaria.
          </p>
          <p className="text-[11px] text-gray-500">
            La capacidad escala con CH₄ producido: 50 min/día cuando hay 1,5 kg/d de residuos (3 personas).
          </p>
        </div>
      </div>

      {/* Resultados principales */}
      <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-3">
        <div>
          <p className="text-lg font-medium text-green-800">💵 Ahorro estimado</p>
          <p className="text-2xl font-bold">
            ${result.Save_year.toFixed(0)} por año · ${result.Save_6yr.toFixed(0)} en seis años
          </p>
        </div>

        <div>
          <p className="text-lg font-medium text-green-800">🌍 Reducción de emisiones</p>
          <p className="text-3xl font-extrabold text-green-900 leading-tight">
            {(result.E_total/1000).toFixed(2)} t CO₂e por año
          </p>
          <p className="text-xl font-bold text-green-700 mb-2">
            {(result.E_total_6yr/1000).toFixed(2)} t CO₂e en seis años
          </p>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
            <p className="text-2xl font-bold text-green-700">
              ≈ {Math.round(result.eq_car_km_year).toLocaleString()} km de auto por año
            </p>
            <span className="hidden sm:inline text-green-700">·</span>
            <p className="text-2xl font-bold text-green-700">
              ≈ {Math.round(result.eq_trees_year).toLocaleString()} árboles por año
            </p>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            Referencias, 0,192 kg CO₂e por km de auto nafta y 21 kg CO₂e por árbol por año.
          </p>
        </div>

        <p className="text-sm text-gray-700">
          Reemplaza <b>{result.cyl_saved.toFixed(2)}</b> garrafas por año. Con tus residuos, la capacidad diaria es de <b>{capMinutesDisplay.toFixed(0)} min</b>. ExoGas cubre <b>{(result.f_cover*100).toFixed(0)}%</b> de tu uso y estás usando <b>{(result.u_util*100).toFixed(0)}%</b> de su capacidad.
        </p>

        {/* Badges de limitantes */}
        <div className="mt-1 flex flex-wrap gap-2">
          {result.limits.map(l => (
            <span
              key={l.key}
              className={
                "text-xs px-2 py-1 rounded-full border " +
                (l.key === result.limiting.key
                  ? "bg-green-600 text-white border-green-700"
                  : "bg-white text-gray-700 border-gray-300")
              }
              title={`${l.name}: ${l.value.toFixed(2)} garrafas por año`}
            >
              {l.name}
            </span>
          ))}
        </div>
        <p className="text-xs text-gray-600">
          El ahorro real queda fijado por el primer límite que se completa: <b>producción</b>, <b>uso</b> y <b>baseline</b>. La capacidad (min/día) crece/disminuye con los residuos (CH₄).
        </p>
      </div>

      {/* Gráfico de barras, Gasto anual */}
      <div className="bg-white border rounded-xl p-4">
        <p className="text-sm font-medium mb-3">Comparación de gasto anual</p>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Hoy</span>
              <span>${result.Spend_year_base.toFixed(0)}</span>
            </div>
            <div className="h-3 bg-gray-2 00 rounded-full overflow-hidden">
              <div className="h-3 bg-gray-700" style={{ width: `${wBase}%` }} />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Con ExoGas</span>
              <span>${result.Spend_year_with.toFixed(0)}</span>
            </div>
            <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-3 bg-green-600" style={{ width: `${wWith}%` }} />
            </div>
          </div>
        </div>
        <p className="text-[11px] text-gray-500 mt-2">
          Las barras se escalan respecto al mayor gasto anual de ambos escenarios.
        </p>
      </div>

      <p className="text-xs text-gray-500">
        Supuestos base: 0,5 kg residuos/persona·día, TS 0,30, VS 0,85, BMP 0,45 Nm³/kg VS. Capacidad de 50 min/día a 1,5 kg/d de residuos, escalada con la producción de CH₄ (proporcional a VS·BMP). El CO₂ biogénico no se contabiliza como fósil.
      </p>
    </div>
  );
}
