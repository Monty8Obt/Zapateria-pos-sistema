import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { ShoppingCart, History, CheckCircle, Ticket, X, Search, User, Percent, RotateCcw, EyeOff, Plus, RefreshCw, Gift, CreditCard, Banknote, Store } from 'lucide-react';

export default function PosSystem() {
  const [activeTab, setActiveTab] = useState('pos');
  const [products, setProducts] = useState([]);
  const [dbBrands, setDbBrands] = useState([]);
  const [dbColors, setDbColors] = useState([]);
  const [loading, setLoading] = useState(false);

  // ESTADOS DEL POS
  const [step, setStep] = useState(1);
  const [saleData, setSaleData] = useState({ 
    categoria: '', estilo: '', marca: '', modelo: '', size: '', colors: '#000000', colorNames: 'Negro', 
    precio: '', descuento: 0, isHidden: false, variantId: null, fromInventory: false,
    paymentMethod: 'Efectivo', amountCash: '', amountTransfer: '' // NUEVO: Pagos
  });
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [ticket, setTicket] = useState(null);
  const [voucherTicket, setVoucherTicket] = useState(null);
  
  // HISTORIAL Y CAMBIOS
  const [salesHistory, setSalesHistory] = useState([]);
  const [timeFilter, setTimeFilter] = useState('day');
  const [showExchangeModal, setShowExchangeModal] = useState(false);
  const [exchangeData, setExchangeData] = useState({ oldSale: null, reason: '', newProduct: null, newSize: '' });

  useEffect(() => {
    fetchInventory(); fetchCatalogs();
    if (activeTab === 'history') fetchSales();
  }, [activeTab, timeFilter]);

  const fetchInventory = async () => {
    const { data } = await supabase.from('products').select('*, product_variants(*)');
    if (data) setProducts(data);
  };

  const fetchCatalogs = async () => {
    const { data: brands } = await supabase.from('brands').select('*');
    if (brands) setDbBrands(brands);
    const { data: colors } = await supabase.from('colors').select('*');
    if (colors) setDbColors(colors);
  };

  const fetchSales = async () => {
    setLoading(true);
    let query = supabase.from('sales').select('*, customers(name, phone)').order('created_at', { ascending: false });
    const now = new Date();
    if (timeFilter === 'day') query = query.gte('created_at', new Date(now.setHours(0,0,0,0)).toISOString());
    else if (timeFilter === 'week') query = query.gte('created_at', new Date(now.setDate(now.getDate() - 7)).toISOString());
    else if (timeFilter === 'month') query = query.gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString());
    
    const { data } = await query;
    if (data) setSalesHistory(data);
    setLoading(false);
  };

  const resetPOS = () => {
    setStep(1); setTicket(null); setVoucherTicket(null); setCustomer({ name: '', phone: '', address: '' });
    setSaleData({ categoria: '', estilo: '', marca: '', modelo: '', size: '', color: '#000000', colorName: 'Negro', precio: '', descuento: 0, isHidden: false, variantId: null, fromInventory: false, paymentMethod: 'Efectivo', amountCash: '', amountTransfer: '' });
  };

  const handlePosColorToggle = async (hexCode, cName = '') => {
    const h = hexCode.toLowerCase();
    let newColors = [...saleData.colors];
    let newNames = [...saleData.colorNames];

    if (newColors.includes(h)) {
      const index = newColors.indexOf(h);
      newColors.splice(index, 1);
      newNames.splice(index, 1);
    } else {
      if (newColors.length >= 4) return alert("Máximo 4 colores.");
      if (!cName) {
          const existing = dbColors.find(c => c.hex_code.toLowerCase() === h);
          if (existing) cName = existing.name;
          else {
              cName = prompt("Color nuevo. Ingresa el nombre:") || h;
              setDbColors(prev => [...prev, { id: 'temp', name: cName, hex_code: h }]);
              await supabase.from('colors').insert([{name: cName, hex_code: h}]);
          }
      }
      newColors.push(h);
      newNames.push(cName);
    }

    setSaleData(prev => ({
      ...prev, colors: newColors, colorNames: newNames,
      isHidden: newColors.includes('#00fcff') // POKA-YOKE: Si eligen el Cyan, activa Fantasma
    }));
  };

  const handleProcessSale = async (e) => {
    e.preventDefault();
    const finalPrice = parseFloat(saleData.precio) - parseFloat(saleData.descuento || 0);
    
    // Validación de pagos mixtos
    if (saleData.paymentMethod === 'Mixto') {
      const totalPagado = parseFloat(saleData.amountCash || 0) + parseFloat(saleData.amountTransfer || 0);
      if (Math.abs(totalPagado - finalPrice) > 0.01) return alert(`Los montos mixtos ($${totalPagado}) no coinciden con el total a cobrar ($${finalPrice}).`);
    }

    setLoading(true);
    try {
      let customerId = null;
      if (customer.phone || customer.name) {
        const { data: ext } = await supabase.from('customers').select('id').eq('phone', customer.phone).maybeSingle();
        if (ext) {
          customerId = ext.id;
          if (customer.address) await supabase.from('customers').update({ address: customer.address }).eq('id', customerId);
        } else { 
          const { data: n } = await supabase.from('customers').insert([{ name: customer.name || 'Mostrador', phone: customer.phone, address: customer.address }]).select().single(); 
          customerId = n?.id; 
        }
      }

      let finalVariantId = saleData.variantId;
      if (!finalVariantId && saleData.fromInventory) {
        const matchProd = products.find(p => p.brand === saleData.marca && p.model === saleData.modelo);
        if (matchProd) {
          const matchVar = matchProd.product_variants.find(v => v.size === saleData.size);
          if (matchVar && matchVar.stock > 0) {
            finalVariantId = matchVar.id;
            await supabase.from('product_variants').update({ stock: matchVar.stock - 1 }).eq('id', matchVar.id);
          }
        }
      }

      const finalCash = saleData.paymentMethod === 'Efectivo' ? finalPrice : saleData.paymentMethod === 'Transferencia' ? 0 : parseFloat(saleData.amountCash || 0);
      const finalTransfer = saleData.paymentMethod === 'Transferencia' ? finalPrice : saleData.paymentMethod === 'Efectivo' ? 0 : parseFloat(saleData.amountTransfer || 0);

      const newSale = { 
        customer_id: customerId, product_variant_id: finalVariantId, category: saleData.categoria, style: saleData.estilo, brand: saleData.marca, model: saleData.modelo, 
        colors: saleData.colors, size: saleData.size, original_price: parseFloat(saleData.precio), discount: parseFloat(saleData.descuento || 0), final_price: finalPrice, 
        is_hidden: saleData.isHidden, payment_method: saleData.paymentMethod, amount_cash: finalCash, amount_transfer: finalTransfer
      };
      
      const { data: savedSale, error } = await supabase.from('sales').insert([newSale]).select().single();
      if (error) throw error;

      setTicket({ ...newSale, sale_id: savedSale.id, customer_name: customer.name, customer_address: customer.address, customer_phone: customer.phone, date: new Date().toLocaleString(), colorName: saleData.colorNames });
    } catch (error) { alert("Error: " + error.message); } finally { setLoading(false); fetchInventory(); }
  };

  const handleReturnSale = async (sale) => {
    if (window.confirm(`¿Estás seguro de cancelar/devolver el ticket ${sale.id.split('-')[0]}? El stock regresará a bodega.`)) {
      setLoading(true);
      if (sale.product_variant_id) {
        const { data: variant } = await supabase.from('product_variants').select('stock').eq('id', sale.product_variant_id).single();
        if (variant) await supabase.from('product_variants').update({ stock: variant.stock + 1 }).eq('id', sale.product_variant_id);
      }
      await supabase.from('sales').delete().eq('id', sale.id);
      fetchSales(); fetchInventory(); alert("Venta cancelada exitosamente.");
    }
  };

  const filteredProducts = products.filter(p => p.category === saleData.categoria && p.style === saleData.estilo && p.brand === saleData.marca);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20">
      <div className="flex bg-slate-900 rounded-xl p-1 shadow-lg">
        <button onClick={() => setActiveTab('pos')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-colors ${activeTab === 'pos' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}><ShoppingCart className="w-5 h-5 mx-auto"/></button>
        <button onClick={() => setActiveTab('history')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-colors ${activeTab === 'history' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}><History className="w-5 h-5 mx-auto"/></button>
      </div>

      {activeTab === 'pos' && !ticket && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-6">
          <div className="flex justify-between items-center border-b pb-4">
            <h2 className="text-xl font-black text-slate-800">Caja Registradora</h2>
            <div className="flex gap-2">
              <button onClick={resetPOS} className="text-xs font-bold bg-red-100 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-200 flex items-center gap-1"><X className="w-3 h-3"/> Cancelar Venta</button>
              <div className="text-xs font-bold bg-slate-100 px-3 py-1.5 rounded-full text-slate-500">Paso {step}/5</div>
            </div>
          </div>
          
          <form onSubmit={handleProcessSale} className="space-y-6">
            {step >= 1 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">1. Categoría</label><div className="flex gap-2">{['Dama', 'Caballero', 'Niña', 'Niño'].map(c => (<button type="button" key={c} onClick={() => { setSaleData({...saleData, categoria: c}); setStep(2); }} className={`px-4 py-2 rounded-lg font-bold border ${saleData.categoria === c ? 'bg-blue-600 text-white' : 'bg-slate-50'}`}>{c}</button>))}</div></div>)}
            {step >= 2 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">2. Estilo</label><div className="flex flex-wrap gap-2">{['Zapato', 'Tenis', 'Bota', 'Huarache', 'Zapatilla'].map(e => (<button type="button" key={e} onClick={() => { setSaleData({...saleData, estilo: e}); setStep(3); }} className={`px-4 py-2 rounded-lg font-bold border ${saleData.estilo === e ? 'bg-blue-600 text-white' : 'bg-slate-50'}`}>{e}</button>))}</div></div>)}
            {step >= 3 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">3. Marca</label><div className="flex flex-wrap gap-2">{dbBrands.filter(b => b.associated_styles?.includes(saleData.estilo)).map(b => (<button type="button" key={b.id} onClick={() => { setSaleData({...saleData, marca: b.name}); setStep(4); }} className={`px-4 py-2 rounded-lg font-bold border ${saleData.marca === b.name ? 'bg-slate-800 text-white' : 'bg-slate-50'}`}>{b.name}</button>))}
              <button type="button" onClick={() => { const b = prompt("Marca manual (No registrada):"); if(b){ setSaleData({...saleData, marca: b, fromInventory: false}); setStep(4); } }} className="px-4 py-2 rounded-lg font-bold text-blue-600 bg-blue-50 border">+ Manual</button>
            </div></div>)}
            
            {step >= 4 && (
              <div className="bg-slate-50 p-4 rounded-xl border">
                <label className="text-xs font-bold text-slate-500 block mb-3">4. Modelo del Producto</label>
                {filteredProducts.length > 0 ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    {filteredProducts.map(prod => (
                      <button 
                        type="button" 
                        key={prod.id} 
                        onClick={() => { 
                          const defaultHex = prod.colors?.[0] || '#000000';
                          const cName = dbColors.find(c => c.hex_code.toLowerCase() === defaultHex.toLowerCase())?.name || 'Preestablecido';
                          
                          // Actualización a arreglos [] para evitar el error de .join()
                          setSaleData({ 
                            ...saleData, 
                            modelo: prod.model, 
                            precio: prod.sale_price, 
                            colors: [defaultHex], 
                            colorNames: [cName], 
                            fromInventory: true 
                          }); 
                          setStep(5); 
                        }} 
                        className={`p-3 text-left rounded-xl border bg-white transition-all ${saleData.modelo === prod.model ? 'ring-2 ring-blue-500 border-blue-500 shadow-md' : 'border-slate-200 hover:border-blue-300'}`}
                      >
                        <div className="font-black text-sm text-slate-800">{prod.model}</div>
                        <div className="text-xs text-green-700 font-bold">${prod.sale_price}</div>
                      </button>
                    ))}
                  </div>
                ) : (<div className="text-xs text-amber-600 font-bold mb-4">No hay modelos en bodega. Ingreso Manual:</div>)}
                <div className="flex gap-3 border-t pt-4">
                  <input type="text" placeholder="Escribir modelo manual..." value={saleData.modelo} onChange={e=>setSaleData({...saleData, modelo: e.target.value, fromInventory: false})} className="p-2 border rounded-lg text-sm flex-1 outline-none focus:ring-2 focus:ring-blue-500" />
                  <button type="button" onClick={() => { if(saleData.modelo) setStep(5); }} className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg">Confirmar</button>
                </div>
              </div>
            )}

            {step >= 5 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  
                  {/* Detalles Físicos */}
                  <div className="bg-slate-50 p-4 rounded-xl border space-y-3">
                    <h3 className="text-xs font-bold text-slate-500 uppercase">Detalles</h3>
                    <div><label className="text-xs font-bold block mb-1">Talla a vender</label><input required type="text" placeholder="Ej. 26" value={saleData.size} onChange={e=>setSaleData({...saleData, size: e.target.value})} className="w-full p-2 border rounded-lg font-bold" /></div>
                    
                    {/* Color Inteligente (Diseño unificado con Bodega) */}
                    {!saleData.fromInventory ? (
                      <div className="mt-3">
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-2">Color (Registro Manual - Hasta 4)</label>
                        <div className="flex flex-wrap gap-4 max-h-40 overflow-y-auto p-3 bg-white border border-slate-200 rounded-xl shadow-inner">
                          {dbColors.map(c => {
                            const hexLower = c.hex_code.toLowerCase();
                            const isSelected = saleData.colors.includes(hexLower);
                            return (
                              <div key={c.id} className="flex flex-col items-center gap-1">
                                <span className="text-[9px] font-bold text-slate-500 uppercase truncate w-12 text-center" title={c.name}>{c.name}</span>
                                <button type="button" onClick={() => handlePosColorToggle(hexLower, c.name)} className={`w-8 h-8 rounded-full border-2 transition-all ${isSelected ? 'border-blue-500 scale-110 shadow-md' : 'border-slate-200 shadow-sm hover:scale-105'}`} style={{backgroundColor: hexLower}}>
                                  {isSelected && <CheckCircle className={`w-4 h-4 mx-auto ${hexLower === '#ffffff' ? 'text-black' : 'text-white'}`}/>}
                                </button>
                              </div>
                            );
                          })}
                          <div className="flex flex-col items-center gap-1 ml-2 border-l pl-2 border-slate-300">
                            <span className="text-[9px] font-bold text-blue-600 uppercase">Añadir</span>
                            <div className="relative w-8 h-8 rounded-full border-2 border-dashed border-blue-400 flex items-center justify-center bg-blue-50 hover:bg-blue-100"><input type="color" className="absolute opacity-0 w-full h-full cursor-pointer" onChange={(e) => handlePosColorToggle(e.target.value)} /><Plus className="w-4 h-4 text-blue-600"/></div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 bg-white p-3 rounded-xl border flex justify-between items-center shadow-sm">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Color en Bodega:</span>
                        <div className="flex items-center gap-2 text-xs font-bold">
                           <span className="w-5 h-5 rounded-full border shadow-sm" style={{backgroundColor: saleData.colors[0]}}></span> 
                          <div className="mt-3 bg-white p-3 rounded-xl border flex justify-between items-center shadow-sm">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Color en Bodega:</span>
                        <div className="flex items-center gap-2 text-xs font-bold">
                           <span className="w-5 h-5 rounded-full border shadow-sm" style={{backgroundColor: Array.isArray(saleData.colors) ? saleData.colors[0] : saleData.colors}}></span> 
                           {/* POKA-YOKE: Verificamos que sea arreglo antes de unirlo */}
                           {Array.isArray(saleData.colorNames) ? saleData.colorNames.join(' / ') : (saleData.colorNames || 'Sin color')}
                        </div>
                      </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CRM y Método de Pago */}
                  <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-2">
                    <h3 className="text-xs font-bold text-blue-700"><User className="w-4 h-4 inline"/> Cliente y Pago</h3>
                    <input type="text" placeholder="Nombre" value={customer.name} onChange={e=>setCustomer({...customer, name: e.target.value})} className="w-full p-2 border rounded-lg text-sm" />
                    <input type="tel" placeholder="Teléfono" value={customer.phone} onChange={e=>setCustomer({...customer, phone: e.target.value})} className="w-full p-2 border rounded-lg text-sm" />
                    <input type="text" placeholder="Dirección" value={customer.address} onChange={e=>setCustomer({...customer, address: e.target.value})} className="w-full p-2 border rounded-lg text-sm" />
                    
                    <div className="mt-2 pt-2 border-t border-blue-200">
                      <label className="text-[10px] font-bold text-blue-800 block mb-1">MÉTODO DE PAGO</label>
                      <select value={saleData.paymentMethod} onChange={e=>setSaleData({...saleData, paymentMethod: e.target.value, amountCash: '', amountTransfer: ''})} className="w-full p-2 border rounded-lg text-sm font-bold bg-white">
                        <option value="Efectivo">💵 Efectivo</option>
                        <option value="Transferencia">💳 Transferencia / Tarjeta</option>
                        <option value="Mixto">💵+💳 Pago Mixto</option>
                      </select>
                    </div>
                  </div>

                  {/* Finanzas y Montos */}
                  <div className="bg-green-50 p-4 rounded-xl border border-green-200 space-y-2">
                    <h3 className="text-xs font-bold text-green-800"><Percent className="w-4 h-4 inline"/> Finanzas</h3>
                    <div><label className="text-[10px] font-bold">Precio Orig.</label><input required type="number" step="0.01" value={saleData.precio} onChange={e=>setSaleData({...saleData, precio: e.target.value})} className="w-full p-2 border rounded-lg text-green-700 font-bold text-sm" /></div>
                    <div><label className="text-[10px] font-bold text-red-600">Descuento ($)</label><input type="number" step="0.01" value={saleData.descuento} onChange={e=>setSaleData({...saleData, descuento: e.target.value})} className="w-full p-2 border rounded-lg text-red-600 font-bold text-sm" /></div>
                    
                    {saleData.paymentMethod === 'Mixto' && (
                      <div className="flex gap-2 mt-2 pt-2 border-t border-green-200">
                        <div className="w-1/2"><label className="text-[9px] font-bold">Efectivo ($)</label><input required type="number" step="0.01" value={saleData.amountCash} onChange={e=>setSaleData({...saleData, amountCash: e.target.value})} className="w-full p-1 border rounded text-xs font-bold" /></div>
                        <div className="w-1/2"><label className="text-[9px] font-bold">Transf. ($)</label><input required type="number" step="0.01" value={saleData.amountTransfer} onChange={e=>setSaleData({...saleData, amountTransfer: e.target.value})} className="w-full p-1 border rounded text-xs font-bold" /></div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="w-1/2">
                    {saleData.color === '#00fcff' && (
                      <label className="flex items-center gap-2 cursor-pointer bg-slate-900 text-white px-3 py-2 rounded-lg border w-max animate-fade-in"><input type="checkbox" checked={saleData.isHidden} onChange={(e) => setSaleData({...saleData, isHidden: e.target.checked})} className="w-4 h-4 rounded text-slate-900" /><span className="text-xs font-bold"><EyeOff className="w-3 h-3 inline text-red-400"/> Venta Fantasma</span></label>
                    )}
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-xs text-slate-500 font-bold uppercase">Total a Cobrar</div>
                      <div className="text-3xl font-black text-slate-900">${(parseFloat(saleData.precio || 0) - parseFloat(saleData.descuento || 0)).toFixed(2)}</div>
                    </div>
                    <button disabled={loading} type="submit" className="px-8 py-4 bg-slate-900 text-white font-bold rounded-xl shadow-lg hover:bg-slate-800 flex items-center gap-2"><CheckCircle className="w-5 h-5"/> Procesar Venta</button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* --- TICKET TÉRMICO PROFESIONAL --- */}
      {ticket && (
        <div className="animate-fade-in space-y-4 max-w-sm mx-auto">
          <div id="ticket-visual" className="bg-white p-6 shadow-2xl border flex flex-col items-stretch text-center font-mono relative overflow-hidden" style={{ width: '320px', margin: '0 auto' }}>
            {/* Borde dentado estilo ticket */}
            <div className="absolute top-0 left-0 right-0 h-2 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxwb2x5Z29uIHBvaW50cz0iMCwwIDQsOCA4LDAiIGZpbGw9IiNmOGZhZmMiLz48L3N2Zz4=')] rotate-180"></div>
            
            <Store className="w-12 h-12 text-slate-900 mx-auto mb-2 mt-2"/>
            <h2 className="text-2xl font-black uppercase text-slate-900 tracking-tighter">La Elegancia</h2>
            <h3 className="text-sm font-bold text-slate-600 uppercase mb-2">Zapaterías</h3>
            <p className="text-[10px] text-slate-600 leading-tight mb-4">Av. Felipe Berriozabal Mz 6 Lt 10 Bo,<br/>Alfareros Col Santa Elena<br/>Chimalhuacán, Edo de Méx.</p>
            
            <div className="border-t-2 border-b-2 border-dashed border-slate-300 py-2 mb-4 text-left text-[11px] space-y-1">
                <div className="flex justify-between font-bold"><span>NOTA DE VENTA</span><span className="text-red-600 text-sm">Nº 0{ticket.sale_id.split('-')[0].substring(0,4).toUpperCase()}</span></div>
                <div className="flex justify-between"><span>FECHA:</span><span>{ticket.date}</span></div>
                <div className="flex justify-between"><span>CLIENTE:</span><span>{ticket.customer_name || 'MOSTRADOR'}</span></div>
                <div className="flex justify-between items-start"><span>DIR:</span><span className="text-right w-32 truncate">{ticket.customer_address || 'N/A'}</span></div>
                <div className="flex justify-between"><span>TEL:</span><span>{ticket.customer_phone || 'N/A'}</span></div>
            </div>
            
            <table className="w-full text-left text-[11px] mb-4">
              <thead className="border-b border-slate-300 font-bold uppercase">
                <tr><th className="pb-1 w-8">Cant</th><th className="pb-1">Descripción</th><th className="pb-1 text-right">Importe</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 align-top font-bold text-center">1</td>
                  <td className="py-2 pr-2">
                      <span className="font-bold block uppercase">{ticket.brand} {ticket.model}</span>
                      <span className="text-[9px] text-slate-500">Talla: {ticket.size} | Color: {ticket.colorName}</span>
                  </td>
                  <td className="py-2 font-bold text-right align-top">${ticket.original_price.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>

            <div className="border-t border-slate-300 pt-2 mb-4 text-left text-[11px] space-y-1">
              {ticket.discount > 0 && <div className="flex justify-between text-red-600"><span>DESCUENTO:</span><span>-${ticket.discount.toFixed(2)}</span></div>}
              <div className="flex justify-between text-sm font-black mt-1 pt-1 border-t border-slate-300"><span>TOTAL A PAGAR:</span><span>${ticket.final_price.toFixed(2)}</span></div>
            </div>

            <div className="border-t border-slate-300 pt-2 mb-4 text-left text-[10px] space-y-1">
              <div className="flex justify-between font-bold text-slate-700"><span>MÉTODO DE PAGO:</span><span className="uppercase">{ticket.payment_method}</span></div>
              {ticket.payment_method === 'Mixto' && (
                <>
                  <div className="flex justify-between text-slate-500"><span>Efectivo:</span><span>${ticket.amount_cash.toFixed(2)}</span></div>
                  <div className="flex justify-between text-slate-500"><span>Transferencia:</span><span>${ticket.amount_transfer.toFixed(2)}</span></div>
                </>
              )}
            </div>

            <div className="text-[8px] text-slate-500 leading-tight space-y-0.5 text-left bg-slate-100 p-2 rounded">
                <p className="font-bold text-center mb-1">* GRACIAS POR SU COMPRA *</p>
                <p>• SALIDA LA MERCANCÍA NO SE ACEPTAN CAMBIOS</p>
                <p>• NO SE HACEN DEVOLUCIONES EN EFECTIVO</p>
                <p>• ESTA NOTA ES EL COMPROBANTE DE SU COMPRA</p>
                <p>• GARANTÍA POR 15 DÍAS</p>
                <p>• NO GARANTIZAMOS TACONES, TAPAS, DECOLORACIONES</p>
            </div>
            
            <div className="absolute bottom-0 left-0 right-0 h-2 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxwb2x5Z29uIHBvaW50cz0iMCwwIDQsOCA4LDAiIGZpbGw9IiNmOGZhZmMiLz48L3N2Zz4=')]"></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => window.print()} className="py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg">Imprimir PDF</button>
            <a href={`https://wa.me/${customer.phone?.replace(/\D/g,'')}?text=${encodeURIComponent(`¡Hola ${customer.name}! Gracias por tu compra en Zapatería La Elegancia. Tu resumen: ${ticket.brand} ${ticket.model}, Talla ${ticket.size}. Total pagado (${ticket.payment_method}): $${ticket.final_price}`)}`} target="_blank" className="py-3 bg-green-600 text-white font-bold rounded-xl text-center shadow-lg">WhatsApp</a>
          </div>
          <button onClick={resetPOS} className="w-full py-3 bg-slate-200 text-slate-800 font-bold rounded-xl">Nueva Venta</button>
        </div>
      )}

      {/* PESTAÑA HISTORIAL */}
      {activeTab === 'history' && !voucherTicket && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-6">
          <div className="flex justify-between border-b pb-4"><h2 className="text-xl font-black">Historial</h2><div className="flex bg-slate-100 rounded-lg p-1"><button onClick={() => setTimeFilter('day')} className={`px-3 py-1 text-xs font-bold ${timeFilter === 'day' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>Hoy</button><button onClick={() => setTimeFilter('week')} className={`px-3 py-1 text-xs font-bold ${timeFilter === 'week' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>Sem.</button></div></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap"><thead className="bg-slate-50 text-slate-500 text-xs"><tr><th className="p-3">Ticket</th><th className="p-3">Cliente</th><th className="p-3">Artículo</th><th className="p-3">Total / Pago</th><th className="p-3">Acciones</th></tr></thead>
              <tbody>
                {salesHistory.filter(s => !s.is_hidden && !s.is_exchanged).map(sale => (
                  <tr key={sale.id} className="border-b hover:bg-slate-50">
                    <td className="p-3 font-bold text-xs">0{sale.id.split('-')[0].substring(0,4).toUpperCase()}<br/><span className="text-[9px] text-slate-400 font-normal">{new Date(sale.created_at).toLocaleDateString()}</span></td>
                    <td className="p-3 font-bold">{sale.customers?.name || 'Mostrador'}<br/><span className="text-[10px] text-slate-400 font-normal">{sale.customers?.phone}</span></td>
                    <td className="p-3"><span className="font-bold">{sale.brand} {sale.model}</span> <span className="text-xs text-slate-500">T:{sale.size}</span></td>
                    <td className="p-3"><span className="font-black text-green-700">${sale.final_price.toFixed(2)}</span><br/><span className="text-[9px] uppercase font-bold text-slate-500 bg-slate-200 px-1 rounded">{sale.payment_method}</span></td>
                    <td className="p-3 flex gap-2">
                      <button onClick={() => { setExchangeData({ oldSale: sale, reason: '', newProduct: null, newSize: '' }); setShowExchangeModal(true); }} className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded border border-blue-200">Cambio</button>
                      <button onClick={() => handleReturnSale(sale)} className="text-xs font-bold text-red-500 bg-red-50 px-2 py-1 rounded border border-red-200">Cancelar/Dev.</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}