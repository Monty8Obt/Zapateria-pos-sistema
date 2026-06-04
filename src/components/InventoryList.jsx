import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Trash2, Edit, Package, X, Save, Filter, ChevronRight, Percent, Tag } from 'lucide-react';

const MATERIALES_ESTANDAR = ['Piel', 'Sintético', 'Malla (Mesh)', 'Lona', 'Textil', 'Charol de Piel', 'Charol Sintético', 'Nobuck (Piel)', 'Gamuza', 'Carnaza', 'Neopreno', 'EVA/Inyectado'];
const AJUSTES_ESTANDAR = ['Agujeta', 'Contactel (Velcro)', 'Cierre', 'Agujeta y Cierre', 'Slip-on (Sin ajuste)', 'Sistema BOA', 'Hebilla', 'Elástico'];
const HORMA_ESTANDAR = ['Normal', 'Reducida', 'Amplia'];

export default function InventoryList() {

  const { role } = useAuth();
  const isAdmin = role === 'admin';

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalGlobalPairs, setTotalGlobalPairs] = useState(0);
  
  const [materialesList, setMaterialesList] = useState(MATERIALES_ESTANDAR);
  const [ajustesList, setAjustesList] = useState(AJUSTES_ESTANDAR);
  const [editingForm, setEditingForm] = useState(null);

  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [selectedStyle, setSelectedStyle] = useState('Todos');
  const [selectedBrand, setSelectedBrand] = useState('Todas');
  const [showOnlyOffers, setShowOnlyOffers] = useState(false);

  useEffect(() => { fetchInventory(); }, []);

  const fetchInventory = async () => {
    setLoading(true);
    // Traemos productos y sus variantes (tallas/stock) en una sola consulta
    const { data, error } = await supabase
      .from('products')
      .select('*, product_variants(*)')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setProducts(data);
      
      // Cálculo del total global de pares con protección de nulos
      const total = data.reduce((acc, prod) => {
        const stockVariantes = prod.product_variants?.reduce((s, v) => s + (v.stock || 0), 0) || 0;
        return acc + stockVariantes;
      }, 0);
      
      setTotalGlobalPairs(total);

      // Actualización de catálogos dinámicos
      const dbMats = [...new Set(data.map(p => p.material).filter(Boolean))];
      const dbAjustes = [...new Set(data.map(p => p.fastening_type).filter(Boolean))];
      setMaterialesList([...new Set([...MATERIALES_ESTANDAR, ...dbMats])].sort());
      setAjustesList([...new Set([...AJUSTES_ESTANDAR, ...dbAjustes])].sort());
    }
    setLoading(false);
  };

  // LÓGICA DE BORRADO DE DEUDA TÉCNICA (Base de datos + Bucket)
  const handleDelete = async (prod) => {
    if (window.confirm(`¿Estás seguro de ELIMINAR el modelo ${prod.model}?\nEsto también destruirá la foto de la bodega.`)) {
      // 1. Matar la foto del Bucket primero (si existe)
      if (prod.bucket_path) {
        await supabase.storage.from('Bodega').remove([prod.bucket_path]);
      }
      // 2. Matar el registro de la base de datos
      await supabase.from('products').delete().eq('id', prod.id); 
      fetchInventory();
    }
  };

  const startEdit = (prod) => setEditingForm(JSON.parse(JSON.stringify(prod))); 

  const handleSaveEdit = async () => {
    try {
      const offerData = { is_offer: editingForm.is_offer, offer_price: editingForm.is_offer ? parseFloat(editingForm.offer_price) : null };
      await supabase.from('products').update({ 
        material: editingForm.material, fastening_type: editingForm.fastening_type, width_type: editingForm.width_type, ...offerData
      }).eq('id', editingForm.id);

      for (let v of editingForm.product_variants) {
        await supabase.from('product_variants').update({ stock: parseInt(v.stock) }).eq('id', v.id);
      }
      alert("Producto actualizado."); setEditingForm(null); fetchInventory();
    } catch (error) { alert("Error: " + error.message); }
  };

  const categories = ['Todas', ...new Set(products.map(p => p.category))];
  const availableStyles = products.filter(p => selectedCategory === 'Todas' || p.category === selectedCategory).map(p => p.style);
  const styles = ['Todos', ...new Set(availableStyles)];
  const availableBrands = products.filter(p => (selectedCategory === 'Todas' || p.category === selectedCategory) && (selectedStyle === 'Todos' || p.style === selectedStyle)).map(p => p.brand);
  const brands = ['Todas', ...new Set(availableBrands)];

  const filteredProducts = products.filter(p => {
    const matchCat = selectedCategory === 'Todas' || p.category === selectedCategory;
    const matchStyle = selectedStyle === 'Todos' || p.style === selectedStyle;
    const matchBrand = selectedBrand === 'Todas' || p.brand === selectedBrand;
    const matchOffer = showOnlyOffers ? p.is_offer === true : true;
    return matchCat && matchStyle && matchBrand && matchOffer;
  });

  if (loading) return <div className="p-8 text-center text-slate-500 font-bold">Cargando bodega...</div>;

  return (
    <div className="max-w-6xl mx-auto space-y-4 lg:space-y-6 pb-20">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
        <div className="flex justify-between items-center mb-4 border-b pb-2">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm uppercase"><Filter className="w-4 h-4 text-blue-600"/> Bodega</div>
          <button onClick={() => setShowOnlyOffers(!showOnlyOffers)} className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${showOnlyOffers ? 'bg-red-600 text-white border-red-600 shadow-md' : 'bg-red-50 text-red-600 border-red-200'}`}>
            <Percent className="w-3 h-3"/> {showOnlyOffers ? 'Viendo Liquidaciones' : 'Ver Ofertas'}
          </button>
        </div>
        <div className="space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide"><span className="text-xs font-bold text-slate-400 uppercase w-20 flex-shrink-0">Categoría:</span>{categories.map(cat => (<button key={cat} onClick={() => { setSelectedCategory(cat); setSelectedStyle('Todos'); setSelectedBrand('Todas'); }} className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${selectedCategory === cat ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 text-slate-600'}`}>{cat}</button>))}</div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide"><span className="text-xs font-bold text-slate-400 uppercase w-20 flex-shrink-0">Estilo:</span>{styles.map(sty => (<button key={sty} onClick={() => { setSelectedStyle(sty); setSelectedBrand('Todas'); }} className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${selectedStyle === sty ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-600'}`}>{sty}</button>))}</div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide"><span className="text-xs font-bold text-slate-400 uppercase w-20 flex-shrink-0">Marca:</span>{brands.map(br => (<button key={br} onClick={() => setSelectedBrand(br)} className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${selectedBrand === br ? 'bg-slate-800 text-white shadow' : 'bg-slate-100 text-slate-600'}`}>{br}</button>))}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map(prod => {
          const productTotalPairs = prod.product_variants.reduce((sum, v) => sum + v.stock, 0);
          const sortedVariants = [...prod.product_variants].sort((a, b) => parseFloat(a.size) - parseFloat(b.size));

          return (
            <div key={prod.id} className={`bg-white border rounded-2xl overflow-hidden shadow-sm flex flex-col relative ${prod.is_offer ? 'border-red-200' : ''}`}>
              {prod.is_offer && <div className="absolute top-3 right-3 z-10 bg-red-600 text-white text-[10px] font-black px-2 py-1 rounded shadow-md flex items-center gap-1"><Tag className="w-3 h-3"/> OFERTA</div>}
             <div className="flex items-stretch bg-slate-50 relative min-h-[8rem]">
                {prod.image_url ? (
                  <img src={prod.image_url} alt={prod.model} className="w-1/3 object-contain border-r bg-white p-2" />
                ) : (
                  <div className="w-1/3 flex items-center justify-center bg-slate-200 border-r"><Package className="w-8 h-8 text-slate-400"/></div>
                )}
                <div className="w-2/3 p-3 flex flex-col justify-center">
                  <div className="text-[10px] font-bold text-blue-600 mb-0.5">{prod.category} • {prod.style}</div>
                  
                  {/* AQUÍ ESTÁ LA MAGIA: Quitamos el truncate y dejamos que el texto fluya */}
                  <div className="text-sm md:text-base font-black text-slate-800 leading-tight">{prod.brand} {prod.model}</div>
                  
                  <div className="text-[10px] text-slate-500 mt-1.5 leading-snug space-y-0.5">
                    <div className="flex justify-between"><span>Mat: <b>{prod.material}</b></span></div>
                    <div className="flex justify-between"><span>Ajuste: <b>{prod.fastening_type || 'Agujeta'}</b></span></div>
                    <div className="flex justify-between"><span>Horma: <b>{prod.width_type || 'Normal'}</b></span></div>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    {prod.is_offer ? (
                      <><span className="text-sm font-black text-red-600">${prod.offer_price}</span><span className="text-[10px] font-bold text-slate-400 line-through">${prod.sale_price}</span></>
                    ) : (
                      <span className="text-sm font-bold text-green-700">${prod.sale_price}</span>
                    )}
                  </div>
                </div>
              </div>
              
            {/* SECCIÓN DE EXISTENCIAS (Tallas y Stock) */}
              <div className="p-3 bg-white border-t flex-1">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider">Existencias por Talla</span>
                  <span className="text-[9px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-100">
                    Total: {productTotalPairs} pares
                  </span>
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {sortedVariants.length > 0 ? (
                    sortedVariants.map(v => (
                      <div 
                        key={v.id} 
                        className={`flex flex-col items-center border rounded-lg p-1 w-10 transition-colors ${
                          v.stock > 0 
                            ? (prod.is_offer ? 'bg-red-50 border-red-100' : 'bg-white border-slate-200 shadow-sm') 
                            : 'bg-slate-50 border-slate-100 opacity-50'
                        }`}
                      >
                        <span className="text-[9px] font-bold text-slate-400 uppercase">{v.size}</span>
                        <span className={`text-xs font-black ${
                          v.stock > 0 
                            ? (prod.is_offer ? 'text-red-600' : 'text-green-600') 
                            : 'text-slate-300'
                        }`}>
                          {v.stock}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="w-full text-center py-2 bg-amber-50 border border-amber-100 rounded-lg">
                      <span className="text-[10px] text-amber-700 font-bold italic">⚠️ Sin tallas registradas</span>
                    </div>
                  )}
                </div>
              </div>

              {/* ACCIONES PRIVILEGIADAS: Solo el Admin puede ver y usar estos botones */}
              {isAdmin && (
                <div className="p-2 bg-slate-50 border-t flex justify-end gap-2">
                  <button onClick={() => startEdit(prod)} className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg"><Edit className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(prod)} className="p-2 text-slate-400 hover:text-red-500 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editingForm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center"><h3 className="font-bold">Editar: {editingForm.brand}</h3><button onClick={() => setEditingForm(null)}><X className="w-6 h-6"/></button></div>
            <div className="p-6 space-y-4">
              
              <div className="flex items-center gap-4 bg-slate-50 p-3 rounded-lg border">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editingForm.is_offer} onChange={(e) => setEditingForm({...editingForm, is_offer: e.target.checked, offer_price: e.target.checked ? (editingForm.sale_price * 0.8125).toFixed(2) : ''})} className="w-4 h-4 text-red-600 rounded" />
                  <span className="text-xs font-bold text-red-600 uppercase">Oferta</span>
                </label>
                {editingForm.is_offer && <input type="number" step="0.01" value={editingForm.offer_price} onChange={e => setEditingForm({...editingForm, offer_price: e.target.value})} className="flex-1 p-2 border border-red-300 rounded text-red-700 font-bold" />}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Mat</label><select className="w-full p-2 border rounded-lg text-xs" value={editingForm.material} onChange={e => setEditingForm({...editingForm, material: e.target.value})}>{materialesList.map(m => <option key={m}>{m}</option>)}</select></div>
                <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Ajuste</label><select className="w-full p-2 border rounded-lg text-xs" value={editingForm.fastening_type || 'Agujeta'} onChange={e => setEditingForm({...editingForm, fastening_type: e.target.value})}>{ajustesList.map(a => <option key={a}>{a}</option>)}</select></div>
                <div><label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Horma</label><select className="w-full p-2 border rounded-lg text-xs" value={editingForm.width_type || 'Normal'} onChange={e => setEditingForm({...editingForm, width_type: e.target.value})}>{HORMA_ESTANDAR.map(h => <option key={h}>{h}</option>)}</select></div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase mb-2 block">Stock por Talla</label>
                <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-2">
                  {[...editingForm.product_variants].sort((a, b) => parseFloat(a.size) - parseFloat(b.size)).map((v, idx) => (
                    <div key={v.id} className="flex flex-col"><span className="text-[10px] text-center font-bold text-slate-400">T {v.size}</span><input type="number" min="0" value={v.stock} onChange={(e) => { const n = [...editingForm.product_variants]; const o = editingForm.product_variants.findIndex(pv => pv.id === v.id); n[o].stock = e.target.value; setEditingForm({...editingForm, product_variants: n}); }} className="w-full p-1.5 text-center border rounded font-bold outline-none focus:ring-2 focus:ring-blue-500" /></div>
                  ))}
                </div>
              </div>
              <button onClick={handleSaveEdit} className="w-full mt-4 bg-blue-600 text-white font-bold py-3 rounded-xl"><Save className="w-5 h-5 mx-auto"/></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

