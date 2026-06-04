import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext'; // IMPORTANTE PARA EL EASTER EGG
import { ShoppingCart, History, CheckCircle, X, Plus, User, EyeOff, Package, Trash2, Store, PlusCircle } from 'lucide-react';
export default function PosSystem() {
  const { role } = useAuth();
  const isAdmin = role === 'admin';

  const [activeTab, setActiveTab] = useState('pos');
  const [products, setProducts] = useState([]);
  const [dbBrands, setDbBrands] = useState([]);
  const [dbColors, setDbColors] = useState([]);
  const [loading, setLoading] = useState(false);

  // ESTADOS DEL CARRITO DE COMPRAS Y PAGOS
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });
  const [paymentData, setPaymentData] = useState({ method: 'Efectivo', amountCash: '', amountTransfer: '' });
  const [ticket, setTicket] = useState(null);

  // ESTADOS PARA AÑADIR UN PRODUCTO (Paso 1 a 5)
  const [step, setStep] = useState(1);
  const [saleData, setSaleData] = useState({ 
    categoria: '', estilo: '', marca: '', modelo: '', size: '', colorHex: '#000000', colorName: 'Negro', 
    precio: '', descuento: 0, image_url: null, variantId: null, fromInventory: false 
  });

  // HISTORIAL
  const [salesHistory, setSalesHistory] = useState([]);
  const [timeFilter, setTimeFilter] = useState('day');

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
    // 👻 SI NO ES ADMIN, FILTRAMOS LAS VENTAS FANTASMA PARA QUE NO LAS VEA
    let query = supabase.from('sales').select('*, customers(name, phone)').order('created_at', { ascending: false });
    if (!isAdmin) query = query.eq('is_ghost', false);

    const now = new Date();
    if (timeFilter === 'day') query = query.gte('created_at', new Date(now.setHours(0,0,0,0)).toISOString());
    else if (timeFilter === 'week') query = query.gte('created_at', new Date(now.setDate(now.getDate() - 7)).toISOString());
    else if (timeFilter === 'month') query = query.gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString());
    
    const { data } = await query;
    if (data) setSalesHistory(data);
    setLoading(false);
  };

  const resetFormAdder = () => {
    setStep(1);
    setSaleData({ categoria: '', estilo: '', marca: '', modelo: '', size: '', colorHex: '#000000', colorName: 'Negro', precio: '', descuento: 0, image_url: null, variantId: null, fromInventory: false });
  };

  const resetPOS = () => {
    resetFormAdder(); setCart([]); setTicket(null); setCustomer({ name: '', phone: '', address: '' });
    setPaymentData({ method: 'Efectivo', amountCash: '', amountTransfer: '' });
  };

  // 🛒 FUNCIÓN PARA AÑADIR AL CARRITO
  const handleAddToCart = () => {
    if(!saleData.size || !saleData.precio) return alert("Completa la talla y el precio.");
    const newItem = {
      ...saleData,
      id: Date.now(), // ID temporal para el carrito
      finalPrice: parseFloat(saleData.precio) - parseFloat(saleData.descuento || 0),
      is_ghost: false // Por defecto es venta normal
    };
    setCart([...cart, newItem]);
    resetFormAdder(); // Limpiamos el formulario para agregar otro zapato
  };

  const removeFromCart = (idToRemove) => {
    setCart(cart.filter(item => item.id !== idToRemove));
  };

  // 👻 EASTER EGG: ACTIVAR/DESACTIVAR VENTA FANTASMA EN UN ARTÍCULO
  const toggleGhostStatus = (id) => {
    setCart(cart.map(item => item.id === id ? { ...item, is_ghost: !item.is_ghost } : item));
  };

  // 💳 PROCESAR TODA LA VENTA (EL CARRITO COMPLETO)
  const handleCheckout = async (e) => {
    e.preventDefault();
    if(cart.length === 0) return alert("El carrito está vacío");

    const totalCobrar = cart.reduce((sum, item) => sum + item.finalPrice, 0);

    if (paymentData.method === 'Mixto') {
      const totalPagado = parseFloat(paymentData.amountCash || 0) + parseFloat(paymentData.amountTransfer || 0);
      if (Math.abs(totalPagado - totalCobrar) > 0.01) return alert(`Pagos mixtos ($${totalPagado}) no coinciden con el total ($${totalCobrar}).`);
    }

    setLoading(true);
    try {
      // 1. Guardar o buscar Cliente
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

      // 2. Procesar cada artículo del carrito
      for (let item of cart) {
        // Descontar inventario SIEMPRE (incluso si es fantasma, para que cuadre la bodega)
        let finalVariantId = item.variantId;
        if (!finalVariantId && item.fromInventory) {
          const matchProd = products.find(p => p.brand === item.marca && p.model === item.modelo);
          if (matchProd) {
            const matchVar = matchProd.product_variants.find(v => v.size === item.size);
            if (matchVar && matchVar.stock > 0) {
              finalVariantId = matchVar.id;
              await supabase.from('product_variants').update({ stock: matchVar.stock - 1 }).eq('id', matchVar.id);
            }
          }
        }

        // Dividir pago proporcional (Aproximación para ventas múltiples)
        const itemCash = paymentData.method === 'Efectivo' ? item.finalPrice : paymentData.method === 'Transferencia' ? 0 : (item.finalPrice / totalCobrar) * parseFloat(paymentData.amountCash || 0);
        const itemTransfer = paymentData.method === 'Transferencia' ? item.finalPrice : paymentData.method === 'Efectivo' ? 0 : (item.finalPrice / totalCobrar) * parseFloat(paymentData.amountTransfer || 0);

        // INSERTAR A LA BASE DE DATOS
        await supabase.from('sales').insert([{ 
          customer_id: customerId, product_variant_id: finalVariantId, 
          category: item.categoria, style: item.estilo, brand: item.marca, model: item.modelo, 
          color: item.colorName, image_url: item.image_url, size: item.size, 
          original_price: parseFloat(item.precio), discount: parseFloat(item.descuento || 0), final_price: item.finalPrice, 
          payment_method: paymentData.method, amount_cash: itemCash, amount_transfer: itemTransfer,
          is_ghost: item.is_ghost // 👻 LÓGICA FANTASMA GUARDADA AQUÍ
        }]);
      }

      // 3. Generar Ticket (El ticket MUESTRA TODOS LOS PRODUCTOS, sin importar si son fantasma)
      const ticketId = `TK-${Date.now().toString().slice(-6)}`;
      setTicket({ 
        sale_id: ticketId, customer_name: customer.name, customer_address: customer.address, customer_phone: customer.phone, 
        date: new Date().toLocaleString(), items: cart, total: totalCobrar, paymentData 
      });
      
    } catch (error) { alert("Error: " + error.message); } finally { setLoading(false); fetchInventory(); }
  };

  const filteredProducts = products.filter(p => p.category === saleData.categoria && p.style === saleData.estilo && p.brand === saleData.marca);
  const cartTotal = cart.reduce((sum, item) => sum + item.finalPrice, 0);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      
      {/* NAVEGACIÓN INTERNA POS */}
      <div className="flex bg-slate-900 rounded-xl p-1 shadow-lg">
        <button onClick={() => setActiveTab('pos')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-colors ${activeTab === 'pos' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}><ShoppingCart className="w-5 h-5 mx-auto"/></button>
        <button onClick={() => setActiveTab('history')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-colors ${activeTab === 'history' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}><History className="w-5 h-5 mx-auto"/></button>
      </div>

      {activeTab === 'pos' && !ticket && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          
          {/* ================= COLUMNA IZQUIERDA: AGREGAR PRODUCTOS ================= */}
          <div className="lg:col-span-3 bg-white p-6 rounded-2xl shadow-sm border space-y-6">
            <div className="flex justify-between items-center border-b pb-4">
              <h2 className="text-lg font-black text-slate-800 flex items-center gap-2"><PlusCircle className="w-5 h-5 text-blue-600"/> Agregar al Carrito</h2>
              <div className="text-xs font-bold bg-slate-100 px-3 py-1.5 rounded-full text-slate-500">Paso {step}/5</div>
            </div>
            
            <div className="space-y-6">
              {step >= 1 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">1. Categoría</label><div className="flex flex-wrap gap-2">{['Dama', 'Caballero', 'Niña', 'Niño'].map(c => (<button type="button" key={c} onClick={() => { setSaleData({...saleData, categoria: c}); setStep(2); }} className={`px-4 py-2 rounded-lg font-bold border transition-colors ${saleData.categoria === c ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 hover:bg-slate-100'}`}>{c}</button>))}</div></div>)}
              {step >= 2 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">2. Estilo</label><div className="flex flex-wrap gap-2">{['Zapato', 'Tenis', 'Bota', 'Huarache', 'Zapatilla', 'Sandalia'].map(e => (<button type="button" key={e} onClick={() => { setSaleData({...saleData, estilo: e}); setStep(3); }} className={`px-4 py-2 rounded-lg font-bold border transition-colors ${saleData.estilo === e ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 hover:bg-slate-100'}`}>{e}</button>))}</div></div>)}
              {step >= 3 && (<div><label className="text-xs font-bold text-slate-500 block mb-2">3. Marca</label><div className="flex flex-wrap gap-2">{dbBrands.filter(b => !b.associated_styles || b.associated_styles.includes(saleData.estilo)).map(b => (<button type="button" key={b.id} onClick={() => { setSaleData({...saleData, marca: b.name}); setStep(4); }} className={`px-4 py-2 rounded-lg font-bold border transition-colors ${saleData.marca === b.name ? 'bg-slate-800 text-white' : 'bg-slate-50 hover:bg-slate-100'}`}>{b.name}</button>))}
                <button type="button" onClick={() => { const b = prompt("Marca manual (No registrada):"); if(b){ setSaleData({...saleData, marca: b, fromInventory: false}); setStep(4); } }} className="px-4 py-2 rounded-lg font-bold text-blue-600 bg-blue-50 border border-blue-200 hover:bg-blue-100">+ Manual</button>
              </div></div>)}
              
              {step >= 4 && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <label className="text-xs font-bold text-slate-500 block mb-3">4. Modelo en Bodega</label>
                  {filteredProducts.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
                      {filteredProducts.map(prod => (
                        <button type="button" key={prod.id} onClick={() => { 
                            const hex = Array.isArray(prod.colors) && prod.colors.length > 0 ? prod.colors[0] : '#000000';
                            const cName = dbColors.find(c => c.hex_code.toLowerCase() === hex.toLowerCase())?.name || 'Varios';
                            setSaleData({ ...saleData, modelo: prod.model, precio: prod.sale_price, colorHex: hex, colorName: cName, image_url: prod.image_url, fromInventory: true }); 
                            setStep(5); 
                          }} className={`p-2 text-left rounded-xl border bg-white transition-all flex items-center gap-2 ${saleData.modelo === prod.model ? 'ring-2 ring-blue-500 border-blue-500 shadow-md' : 'border-slate-200 hover:border-blue-300'}`}>
                          {prod.image_url ? <img src={prod.image_url} className="w-10 h-10 object-contain rounded" /> : <Package className="w-8 h-8 text-slate-300"/>}
                          <div><div className="font-black text-xs text-slate-800 leading-tight">{prod.model}</div><div className="text-xs text-green-700 font-bold">${prod.sale_price}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : (<div className="text-[11px] text-amber-600 font-bold mb-4 bg-amber-50 p-2 rounded">No hay productos en bodega. Usa el ingreso manual abajo.</div>)}
                  
                  <div className="flex gap-3 border-t border-slate-200 pt-4">
                    <input type="text" placeholder="Escribir modelo manual..." value={saleData.modelo} onChange={e=>setSaleData({...saleData, modelo: e.target.value, fromInventory: false})} className="p-2 border border-slate-300 rounded-lg text-sm flex-1 outline-none focus:ring-2 focus:ring-blue-500" />
                    <button type="button" onClick={() => { if(saleData.modelo) setStep(5); }} className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg hover:bg-slate-700">Confirmar</button>
                  </div>
                </div>
              )}

              {step >= 5 && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4 animate-fade-in">
                  <h3 className="text-xs font-bold text-slate-500 uppercase border-b pb-2">5. Detalles Finales del Artículo</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div><label className="text-xs font-bold block mb-1">Talla</label><input required type="text" placeholder="Ej. 26" value={saleData.size} onChange={e=>setSaleData({...saleData, size: e.target.value})} className="w-full p-2 border border-slate-300 rounded-lg font-bold" /></div>
                    <div><label className="text-xs font-bold block mb-1 text-green-700">Precio ($)</label><input required type="number" step="0.01" value={saleData.precio} onChange={e=>setSaleData({...saleData, precio: e.target.value})} className="w-full p-2 border border-green-300 rounded-lg font-bold text-green-800" /></div>
                    <div><label className="text-xs font-bold block mb-1 text-red-600">Desc. ($)</label><input type="number" step="0.01" value={saleData.descuento} onChange={e=>setSaleData({...saleData, descuento: e.target.value})} className="w-full p-2 border border-red-300 rounded-lg font-bold text-red-600" /></div>
                    
                    {!saleData.fromInventory && (
                      <div>
                        <label className="text-xs font-bold block mb-1">Color (Manual)</label>
                        <select className="w-full p-2 border rounded-lg text-xs font-bold" onChange={(e) => { const c = dbColors.find(col => col.name === e.target.value); if(c) setSaleData({...saleData, colorName: c.name, colorHex: c.hex_code}); }}>
                          <option>Selecciona...</option>
                          {dbColors.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex justify-end pt-4">
                    <button type="button" onClick={handleAddToCart} className="px-6 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-md hover:bg-blue-700 flex items-center gap-2"><ShoppingCart className="w-4 h-4"/> Añadir a la Cuenta</button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ================= COLUMNA DERECHA: CARRITO Y COBRO ================= */}
          <form onSubmit={handleCheckout} className="lg:col-span-2 bg-slate-100 p-4 rounded-2xl border border-slate-200 flex flex-col h-full">
            <h2 className="text-lg font-black text-slate-800 mb-4 border-b border-slate-300 pb-2 flex justify-between items-center">
              <span>La Cuenta</span>
              <span className="bg-slate-800 text-white text-xs px-2 py-1 rounded-full">{cart.length} art.</span>
            </h2>

            {/* LISTA DEL CARRITO */}
            <div className="flex-1 overflow-y-auto space-y-3 mb-4 min-h-[200px]">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2 opacity-50"><ShoppingCart className="w-12 h-12"/><p className="text-sm font-bold">Carrito vacío</p></div>
              ) : (
                cart.map((item, index) => (
                  <div key={item.id} className={`flex items-center gap-3 p-3 bg-white border rounded-xl shadow-sm relative transition-all ${item.is_ghost ? 'border-purple-400 bg-purple-50 ring-2 ring-purple-200' : 'border-slate-200'}`}>
                    
                    {/* IMAGEN Y DATOS */}
                    {item.image_url ? <img src={item.image_url} className="w-12 h-12 object-contain rounded border p-0.5 bg-white" /> : <div className="w-12 h-12 flex items-center justify-center bg-slate-50 border rounded"><Package className="w-5 h-5 text-slate-300"/></div>}
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-xs text-slate-800 truncate">{item.brand} {item.modelo}</h4>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 font-bold mt-0.5">
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded">T:{item.size}</span>
                        <span className="flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded"><div className="w-2 h-2 rounded-full border border-slate-300" style={{backgroundColor: item.colorHex}}></div> {item.colorName}</span>
                      </div>
                    </div>
                    
                    {/* PRECIO Y ELIMINAR */}
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-black text-green-700 text-sm">${item.finalPrice.toFixed(2)}</span>
                      <button type="button" onClick={() => removeFromCart(item.id)} className="text-slate-300 hover:text-red-500"><Trash2 className="w-4 h-4"/></button>
                    </div>

                    {/* 👻 EASTER EGG ADMIN: BOTÓN FANTASMA */}
                    {isAdmin && (
                      <button type="button" onClick={() => toggleGhostStatus(item.id)} className={`absolute -top-2 -left-2 p-1 rounded-full shadow-md transition-all ${item.is_ghost ? 'bg-purple-600 text-white scale-110' : 'bg-white text-slate-300 hover:text-purple-500 opacity-50 hover:opacity-100'}`} title="Ocultar del reporte fiscal">
                        <EyeOff className="w-4 h-4"/>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* DATOS DE COBRO */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
              <div className="space-y-2">
                <h3 className="text-[11px] font-black text-slate-500 uppercase flex items-center gap-1"><User className="w-3 h-3"/> Cliente (Opcional)</h3>
                <div className="flex gap-2"><input type="text" placeholder="Nombre" value={customer.name} onChange={e=>setCustomer({...customer, name: e.target.value})} className="w-1/2 p-2 border border-slate-300 rounded-lg text-xs" /><input type="tel" placeholder="Teléfono" value={customer.phone} onChange={e=>setCustomer({...customer, phone: e.target.value})} className="w-1/2 p-2 border border-slate-300 rounded-lg text-xs" /></div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="text-[11px] font-black text-slate-500 uppercase">Método de Pago</h3>
                <select value={paymentData.method} onChange={e=>setPaymentData({...paymentData, method: e.target.value, amountCash: '', amountTransfer: ''})} className="w-full p-2 border border-slate-300 rounded-lg text-sm font-bold bg-slate-50">
                  <option value="Efectivo">💵 Pago en Efectivo</option>
                  <option value="Transferencia">💳 Tarjeta / Transferencia</option>
                  <option value="Mixto">💵+💳 Pago Mixto</option>
                </select>
                {paymentData.method === 'Mixto' && (
                  <div className="flex gap-2 mt-2">
                    <div className="w-1/2"><label className="text-[9px] font-bold text-slate-500">Efectivo ($)</label><input required type="number" step="0.01" value={paymentData.amountCash} onChange={e=>setPaymentData({...paymentData, amountCash: e.target.value})} className="w-full p-1.5 border border-slate-300 rounded text-xs font-bold" /></div>
                    <div className="w-1/2"><label className="text-[9px] font-bold text-slate-500">Transf. ($)</label><input required type="number" step="0.01" value={paymentData.amountTransfer} onChange={e=>setPaymentData({...paymentData, amountTransfer: e.target.value})} className="w-full p-1.5 border border-slate-300 rounded text-xs font-bold" /></div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200">
                <div className="flex justify-between items-end mb-4">
                  <span className="text-xs font-bold text-slate-500 uppercase">Total:</span>
                  <span className="text-4xl font-black text-slate-900">${cartTotal.toFixed(2)}</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={resetPOS} className="px-4 py-3 bg-red-50 text-red-600 font-bold rounded-xl border border-red-200 hover:bg-red-100"><Trash2 className="w-5 h-5"/></button>
                  <button disabled={loading || cart.length === 0} type="submit" className={`flex-1 py-3 text-white font-black rounded-xl shadow-lg flex justify-center items-center gap-2 ${cart.length === 0 ? 'bg-slate-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}>
                    {loading ? 'Procesando...' : <><CheckCircle className="w-5 h-5"/> Cobrar e Imprimir</>}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* --- TICKET TÉRMICO (Soporta múltiples artículos) --- */}
      {ticket && (
        <div className="animate-fade-in space-y-4 max-w-sm mx-auto pt-6">
          <div id="ticket-visual" className="bg-white p-6 shadow-2xl border flex flex-col items-stretch text-center font-mono relative overflow-hidden" style={{ width: '320px', margin: '0 auto' }}>
            <div className="absolute top-0 left-0 right-0 h-2 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxwb2x5Z29uIHBvaW50cz0iMCwwIDQsOCA4LDAiIGZpbGw9IiNmOGZhZmMiLz48L3N2Zz4=')] rotate-180"></div>
            
            <Store className="w-12 h-12 text-slate-900 mx-auto mb-2 mt-2"/>
            <h2 className="text-2xl font-black uppercase text-slate-900 tracking-tighter">La Elegancia</h2>
            <h3 className="text-sm font-bold text-slate-600 uppercase mb-2">Zapaterías</h3>
            <p className="text-[10px] text-slate-600 leading-tight mb-4">Av. Felipe Berriozabal Mz 6 Lt 10 Bo,<br/>Alfareros Col Santa Elena<br/>Chimalhuacán, Edo de Méx.</p>
            
            <div className="border-t-2 border-b-2 border-dashed border-slate-300 py-2 mb-4 text-left text-[11px] space-y-1">
                <div className="flex justify-between font-bold"><span>NOTA DE VENTA</span><span className="text-red-600 text-sm">{ticket.sale_id}</span></div>
                <div className="flex justify-between"><span>FECHA:</span><span>{ticket.date}</span></div>
                <div className="flex justify-between"><span>CLIENTE:</span><span>{ticket.customer_name || 'MOSTRADOR'}</span></div>
            </div>
            
            <table className="w-full text-left text-[11px] mb-4">
              <thead className="border-b border-slate-300 font-bold uppercase">
                <tr><th className="pb-1 w-8">Cant</th><th className="pb-1">Desc</th><th className="pb-1 text-right">Imp</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ticket.items.map((item, i) => (
                  <tr key={i}>
                    <td className="py-2 align-top font-bold text-center">1</td>
                    <td className="py-2 pr-1">
                        <span className="font-bold block uppercase leading-tight">{item.brand} {item.modelo}</span>
                        <span className="text-[9px] text-slate-500">T:{item.size} | C:{item.colorName}</span>
                    </td>
                    <td className="py-2 font-bold text-right align-top">${item.precio}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-slate-300 pt-2 mb-4 text-left text-[11px] space-y-1">
              <div className="flex justify-between text-sm font-black mt-1 pt-1 border-t border-slate-300"><span>TOTAL A PAGAR:</span><span>${ticket.total.toFixed(2)}</span></div>
            </div>

            <div className="border-t border-slate-300 pt-2 mb-4 text-left text-[10px] space-y-1">
              <div className="flex justify-between font-bold text-slate-700"><span>MÉTODO DE PAGO:</span><span className="uppercase">{ticket.paymentData.method}</span></div>
            </div>

            <div className="text-[8px] text-slate-500 leading-tight space-y-0.5 text-left bg-slate-100 p-2 rounded">
                <p className="font-bold text-center mb-1">* GRACIAS POR SU COMPRA *</p>
                <p>• SALIDA LA MERCANCÍA NO SE ACEPTAN CAMBIOS</p>
                <p>• NO SE HACEN DEVOLUCIONES EN EFECTIVO</p>
                <p>• GARANTÍA POR 15 DÍAS</p>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-2 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxwb2x5Z29uIHBvaW50cz0iMCwwIDQsOCA4LDAiIGZpbGw9IiNmOGZhZmMiLz48L3N2Zz4=')]"></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => window.print()} className="py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg">Imprimir PDF</button>
            <button onClick={resetPOS} className="py-3 bg-slate-200 text-slate-800 font-bold rounded-xl shadow-lg">Nueva Venta</button>
          </div>
        </div>
      )}

      {/* PESTAÑA HISTORIAL */}
      {activeTab === 'history' && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-6">
          <div className="flex justify-between border-b pb-4"><h2 className="text-xl font-black">Historial</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap"><thead className="bg-slate-50 text-slate-500 text-xs"><tr><th className="p-3">Ticket</th><th className="p-3">Artículo</th><th className="p-3">Total / Pago</th></tr></thead>
              <tbody>
                {salesHistory.map(sale => (
                  <tr key={sale.id} className="border-b hover:bg-slate-50">
                    <td className="p-3 font-bold text-xs">{sale.id.split('-')[0].substring(0,8).toUpperCase()}</td>
                    <td className="p-3"><span className="font-bold flex items-center gap-1">{sale.is_ghost && <EyeOff className="w-3 h-3 text-purple-500"/>} {sale.brand} {sale.model}</span> <span className="text-xs text-slate-500">T:{sale.size} | C:{sale.color}</span></td>
                    <td className="p-3"><span className="font-black text-green-700">${sale.final_price.toFixed(2)}</span></td>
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