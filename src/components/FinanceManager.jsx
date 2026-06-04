import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Wallet, Calendar, TrendingDown, alertCircle } from 'lucide-react';

export default function FinanceManager() {
  const [suppliers, setSuppliers] = useState([]);
  const [expenses, setExpenses] = useState([]);

  useEffect(() => { fetchFinanceData(); }, []);

  const fetchFinanceData = async () => {
    const { data: supp } = await supabase.from('suppliers').select('*');
    const { data: exp } = await supabase.from('expenses').select('*').order('date', { ascending: false });
    setSuppliers(supp || []);
    setExpenses(exp || []);
  };

  // LÓGICA DE AHORRO DIARIO (Tu propuesta de capital)
  const calculateDailySaving = (amount, dueDate) => {
    const today = new Date();
    const target = new Date(dueDate);
    const diffTime = target - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays <= 0) return "¡Pagar Hoy!";
    return `$${(amount / diffDays).toFixed(2)} / día`;
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-black text-slate-800">Panel Financiero</h2>
      
      {/* SECCIÓN PROVEEDORES */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="text-rose-600" />
          <h3 className="font-bold">Pagos Próximos a Proveedores</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suppliers.map(s => (
            <div key={s.id} className="p-4 bg-slate-50 rounded-xl border-l-4 border-rose-500">
              <div className="flex justify-between font-bold">
                <span>{s.name}</span>
                <span className="text-rose-600">${s.total_debt}</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-2">Fecha límite: {s.next_payment_date}</div>
              <div className="mt-3 p-2 bg-rose-100 rounded-lg flex justify-between items-center">
                <span className="text-[10px] font-black text-rose-700 uppercase italic">Ahorro Sugerido:</span>
                <span className="font-black text-rose-800">{calculateDailySaving(s.total_debt, s.next_payment_date)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECCIÓN GASTOS RÁPIDOS */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border">
        <div className="flex items-center gap-2 mb-4">
          <TrendingDown className="text-amber-600" />
          <h3 className="font-bold">Gastos Operativos (Luz, Renta, Insumos)</h3>
        </div>
        {/* Aquí iría el formulario de gastos... */}
      </div>
    </div>
  );
}