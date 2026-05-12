import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { UploadCloud, Plus, CheckCircle, Palette, Tag, Trash2, ImageIcon, X, Search, RotateCcw, PlusCircle, Percent } from 'lucide-react';

const MATERIALES_ESTANDAR = ['Piel', 'Sintético', 'Malla (Mesh)', 'Lona', 'Textil', 'Charol de Piel', 'Charol Sintético', 'Nobuck (Piel)', 'Gamuza', 'Carnaza', 'Neopreno', 'EVA/Inyectado'];
const AJUSTES_ESTANDAR = ['Agujeta', 'Contactel (Velcro)', 'Cierre', 'Agujeta y Cierre', 'Slip-on (Sin ajuste)', 'Sistema BOA', 'Hebilla', 'Elástico'];
const HORMA_ESTANDAR = ['Normal', 'Reducida', 'Amplia']; // NUEVO
const TODOS_LOS_ESTILOS = ['Bota', 'Tenis', 'Zapato', 'Huarache', 'Zapatilla', 'Sandalia'];

export default function InventoryForm() {
  const [formData, setFormData] = useState({
    categoria: 'Dama', estilo: 'Zapato', marca: '', modelo: '', material: 'Piel', ajuste: 'Agujeta', horma: 'Normal', precio: '', 
    isOffer: false, precioOferta: ''
  });
  
  const [selectedColors, setSelectedColors] = useState([]);
  const [stockPorTalla, setStockPorTalla] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isImageUrlExisting, setIsImageUrlExisting] = useState(false);
  const [existingProductId, setExistingProductId] = useState(null);
  const [existingProductWasOffer, setExistingProductWasOffer] = useState(false);

  const [dbBrands, setDbBrands] = useState([]);
  const [dbColors, setDbColors] = useState([]);
  const [materialesList, setMaterialesList] = useState(MATERIALES_ESTANDAR);
  const [ajustesList, setAjustesList] = useState(AJUSTES_ESTANDAR);
  const [loading, setLoading] = useState(false);
  
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [showResurtidoModal, setShowResurtidoModal] = useState(false);
  const [modalMode, setModalMode] = useState('resurtido');
  const [newBrand, setNewBrand] = useState({ name: '', styles: [] });
  const [dbProductsForSearch, setDbProductsForSearch] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // --- FUNCIÓN DE LIMPIEZA TOTAL (RESETEO) ---
  const resetForm = () => {
    // 1. Limpiar datos de texto y checks
    setFormData({
      category: '',
      style: '',
      brand: '',
      model: '',
      material: '',
      fastening_type: '',
      width_type: '',
      sale_price: '',
      purchase_price: '',
      is_offer: false,
      offer_price: '',
      offer_date: ''
    });

    // 2. Limpiar tallas y existencias
    setSizes({});

    // 3. Limpiar selección de colores
    setSelectedColors([]);

    // 4. Limpiar fotografía
    setImageFile(null);
    setImagePreview(null);

    // 5. Opcional: Notificar al usuario
    console.log("🧹 Formulario reseteado para nuevo registro.");
  };

  useEffect(() => { fetchCatalogs(); }, []);

  const fetchCatalogs = async () => {
    const { data: brands } = await supabase.from('brands').select('*');
    const { data: colors } = await supabase.from('colors').select('*');
    const { data: products } = await supabase.from('products').select('material, fastening_type');
    if(brands) setDbBrands(brands);
    if(colors) setDbColors(colors);
    if(products) {
      const dbMats = [...new Set(products.map(p => p.material).filter(Boolean))];
      const dbAjustes = [...new Set(products.map(p => p.fastening_type).filter(Boolean))];
      setMaterialesList([...new Set([...MATERIALES_ESTANDAR, ...dbMats])].sort());
      setAjustesList([...new Set([...AJUSTES_ESTANDAR, ...dbAjustes])].sort());
    }
  };

  const fetchExistingProducts = async (mode) => {
    setLoading(true); setModalMode(mode);
    const { data, error } = await supabase.from('products').select('*, product_variants(*)');
    if (!error) setDbProductsForSearch(data);
    setLoading(false); setShowResurtidoModal(true);
  };

  const estilosDisponibles = ['Bota', 'Tenis', 'Zapato', 'Huarache', 'Sandalia'].concat((formData.categoria === 'Dama' || formData.categoria === 'Niña') ? ['Zapatilla'] : []);
  const marcasFiltradas = dbBrands.filter(b => b.associated_styles?.includes(formData.estilo));

  const obtenerRangoTallas = () => {
    let tallas = [];
    if (formData.categoria === 'Caballero') { for(let i=25; i<=30; i+=0.5) tallas.push(i); } 
    else if (formData.categoria === 'Dama') { for(let i=22; i<=27; i+=0.5) tallas.push(i); } 
    else { for(let i=12; i<=26; i+=0.5) tallas.push(i); }
    return tallas;
  };

  const handleStockChange = (talla, valor) => setStockPorTalla({ ...stockPorTalla, [talla]: valor });

 // --- CEREBRO INTELIGENTE DE COLORES (SSOT) ---

  // 1. Matemáticas para calcular distancia entre dos colores
  const hexToRgb = (hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
  };

  const getColorDistance = (h1, h2) => {
    const r1 = hexToRgb(h1), r2 = hexToRgb(h2);
    return Math.sqrt(Math.pow(r1.r - r2.r, 2) + Math.pow(r1.g - r2.g, 2) + Math.pow(r1.b - r2.b, 2));
  };

  // 2. Control de selección (Máximo 4 colores)
  const handleColorToggle = (hexCode) => {
    const hex = hexCode.toLowerCase();
    if (selectedColors.includes(hex)) {
      setSelectedColors(selectedColors.filter(c => c !== hex)); // Lo deselecciona
    } else {
      if (selectedColors.length >= 4) return alert("Máximo 4 colores por modelo.");
      setSelectedColors([...selectedColors, hex]); // Lo selecciona
    }
  };

  // 3. El Gotero Inteligente (Conectado a Internet)
  const handleSmartColorDropper = async (newHex) => {
    const hex = newHex.toLowerCase();
    
    // A. Filtro Antiduplicados: Buscar colores casi idénticos en TU base de datos
    const matches = dbColors
      .map(c => ({ ...c, distance: getColorDistance(hex, c.hex_code.toLowerCase()) }))
      .filter(c => c.distance < 25) // Si la diferencia matemática es menor a 25, es casi igual
      .sort((a, b) => a.distance - b.distance);

    if (matches.length > 0) {
      const similares = matches.map(m => m.name).join(", ");
      alert(`⚠️ ALTO: Este color es casi idéntico a estos que ya tienes registrados: ${similares}.\nPor favor selecciónalo de la lista para mantener limpia la base de datos.`);
      return; // Detenemos el código aquí para que no cree basura
    }

    // B. Si pasa el filtro, le preguntamos a la API global de colores en Internet
    let sugerenciaInternet = "Color Nuevo";
    try {
      const res = await fetch(`https://www.thecolorapi.com/id?hex=${hex.replace('#', '')}`);
      const data = await res.json();
      sugerenciaInternet = data.name.value; // El nombre oficial mundial (ej. "Deep Sea Blue")
    } catch(e) { console.log("Aviso: Sin conexión a TheColorAPI"); }

    // C. Le pedimos confirmación al usuario
    const name = prompt(`🎨 Se detectó un color totalmente nuevo.\nInternet sugiere llamarlo: "${sugerenciaInternet}"\n\n¿Cómo quieres guardarlo en tu catálogo?`, sugerenciaInternet);
    
    if(name) {
      // Lo guardamos en la base de datos oficial
      await supabase.from('colors').insert([{ name, hex_code: hex }]);
      fetchCatalogs(); // Recarga la base de datos
      handleColorToggle(hex); // Lo auto-selecciona para tu zapato
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) { setImageFile(file); setImagePreview(URL.createObjectURL(file)); setIsImageUrlExisting(false); }
  };

  // --- MOTOR DE CONVERSIÓN WEBP ---
  const convertToWebP = async (file) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1000; // Resolución optimizada para e-commerce
        let width = img.width; let height = img.height;
        if (width > MAX_WIDTH) { height = Math.round((height * MAX_WIDTH) / width); width = MAX_WIDTH; }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(blob => resolve(new File([blob], 'foto.webp', { type: 'image/webp' })), 'image/webp', 0.85);
      };
      img.src = URL.createObjectURL(file);
    });
  };

  const autofillProduct = (product) => {
    setExistingProductId(product.id); setExistingProductWasOffer(product.is_offer);
    const isNowOffer = modalMode === 'oferta' ? true : product.is_offer;
    const calcOfferPrice = modalMode === 'oferta' ? (product.sale_price * 0.8125).toFixed(2) : (product.offer_price || '');
    setFormData({
      categoria: product.category, estilo: product.style, marca: product.brand,
      modelo: product.model, material: product.material, ajuste: product.fastening_type || 'Agujeta', 
      horma: product.width_type || 'Normal', precio: product.sale_price, isOffer: isNowOffer, precioOferta: calcOfferPrice
    });
    setSelectedColors(product.colors || []);
    if (product.image_url) { setImagePreview(product.image_url); setIsImageUrlExisting(true); }
    let prefilledStock = {}; obtenerRangoTallas().forEach(t => prefilledStock[t] = '');
    setStockPorTalla(prefilledStock); setShowResurtidoModal(false);
  };

  const clearForm = () => {
    setExistingProductId(null); setExistingProductWasOffer(false);
    setFormData({...formData, modelo:'', precio:'', isOffer: false, precioOferta: '', horma: 'Normal'});
    setSelectedColors([]); setStockPorTalla({}); setImageFile(null); setImagePreview(null); setIsImageUrlExisting(false);
  };

  const handleToggleOffer = (checked) => {
    setFormData(prev => ({...prev, isOffer: checked, precioOferta: checked && prev.precio ? (parseFloat(prev.precio) * 0.8125).toFixed(2) : ''}));
  };

 const handleSave = async (e) => {
    e.preventDefault();
    
    // Validaciones de Negocio (Módulo 7)
    if (!formData.marca) return alert("⚠️ Error: Selecciona una marca");
    if (selectedColors.length === 0) return alert("⚠️ Error: Selecciona al menos un color");
    if (formData.isOffer && !formData.precioOferta) return alert("⚠️ Error: Indica el precio de la oferta");
    
    setLoading(true);
    try {
      let finalPublicImageUrl = null, bucketPath = null;
      
      // 1. Gestión de Imagen (Compresión WebP)
      if (imageFile && !isImageUrlExisting) {
        const webpFile = await convertToWebP(imageFile);
        bucketPath = `${formData.categoria}/${formData.estilo}/${formData.marca}-${formData.modelo}-${Date.now()}.webp`;
        const { error: upErr } = await supabase.storage.from('Bodega').upload(bucketPath, webpFile);
        if (upErr) throw upErr;
        const { data: { publicUrl } } = supabase.storage.from('Bodega').getPublicUrl(bucketPath);
        finalPublicImageUrl = publicUrl;
      } else if (isImageUrlExisting) {
        finalPublicImageUrl = imagePreview; 
        bucketPath = formData.bucket_path;
      }

      // 2. Preparación de datos de oferta
      const offerData = { 
        is_offer: formData.isOffer, 
        offer_price: formData.isOffer ? parseFloat(formData.precioOferta) : null 
      };
      if (formData.isOffer && !existingProductWasOffer) offerData.offer_date = new Date().toISOString();
      else if (!formData.isOffer) offerData.offer_date = null;

      let productId = existingProductId;

      // 3. Operación en Tabla 'products'
      if (existingProductId) {
        const { error: pErr } = await supabase.from('products').update({
          material: formData.material, 
          fastening_type: formData.ajuste, 
          width_type: formData.horma, 
          colors: selectedColors, 
          sale_price: parseFloat(formData.precio), 
          ...offerData
        }).eq('id', existingProductId);
        if (pErr) throw pErr;
      } else {
        const { data: product, error: pErr } = await supabase.from('products').insert([{
          category: formData.categoria, 
          style: formData.estilo, 
          brand: formData.marca, 
          model: formData.modelo, 
          material: formData.material, 
          fastening_type: formData.ajuste, 
          width_type: formData.horma, 
          colors: selectedColors,
          sale_price: parseFloat(formData.precio), 
          image_url: finalPublicImageUrl, 
          bucket_path: bucketPath, 
          ...offerData
        }]).select().single();
        if (pErr) throw pErr;
        productId = product.id;
      }

      // 4. Gestión de Tallas (SOLO MAYORES A 0)
      const tallasValidas = Object.entries(stockPorTalla).filter(([_, stock]) => stock && parseInt(stock) > 0);
      
      for (let [size, stock] of tallasValidas) {
        const sku = `${formData.categoria.substring(0,3)}-${formData.estilo.substring(0,3)}-${formData.marca.substring(0,3)}-${size}`.toUpperCase();
        
        const { data: exists } = await supabase.from('product_variants')
          .select('id, stock')
          .match({ product_id: productId, size: size })
          .maybeSingle();

        if (exists) {
          // Si ya existe, sumamos al stock actual
          await supabase.from('product_variants').update({ stock: exists.stock + parseInt(stock) }).eq('id', exists.id);
        } else {
          // Si es nueva talla, insertamos
          await supabase.from('product_variants').insert({ 
            product_id: productId, 
            size: size, 
            stock: parseInt(stock), 
            sku: sku 
          });
        }
      }

      alert(existingProductId ? "✅ Inventario actualizado" : "✅ Alta de mercancía exitosa");
      
      // 5. RESET TOTAL (Limpieza de Formulario para el siguiente zapato)
      clearForm(); 
      fetchCatalogs(); // Refrescar marcas y colores

    } catch (error) { 
      alert("🚨 Error en la operación: " + error.message); 
    } finally { 
      setLoading(false); 
    }
  };

  const handleCreateBrand = async () => {

   const marcasFiltradas = dbBrands.filter(b => 
   // Si no hay categoría seleccionada, mostramos todas. 
   // Si hay, solo mostramos las que contienen esa categoría en su lista.
  !formData.categoria || (b.categories && b.categories.includes(formData.categoria))
   );

  if (!newBrand.name || newBrand.styles.length === 0) return alert("⚠️ Completa el nombre y estilos de la marca");
  
  // Verificamos si ya existe para evitar duplicados
  if (dbBrands.find(b => b.name.toLowerCase() === newBrand.name.toLowerCase())) {
    return alert("⚠️ Esta marca ya existe en tu catálogo general");
  }

  // INSERTAMOS CON CATEGORÍA AUTOMÁTICA
  const { error } = await supabase.from('brands').insert([
    { 
      name: newBrand.name, 
      associated_styles: newBrand.styles,
      // 🎯 Aquí la magia: Se guarda asociada a la categoría que tienes seleccionada en el form
      categories: [formData.categoria] 
    }
  ]);

  if (error) {
    alert("Error al guardar marca: " + error.message);
  } else {
    fetchCatalogs(); 
    setShowBrandModal(false); 
    setNewBrand({ name: '', styles: [] });
    // Opcional: Auto-seleccionar la marca recién creada
    setFormData(prev => ({ ...prev, marca: newBrand.name }));
  }
};

  return (
    <div className="relative pb-20">
      {/* PANEL DE MODOS CORPORATIVOS */}
      <div className={`p-4 rounded-xl mb-6 shadow-md transition-colors ${!existingProductId ? 'bg-green-100 border-green-300' : formData.isOffer ? 'bg-red-100 border-red-300' : 'bg-amber-100 border-amber-300'} border`}>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className={`text-sm font-black uppercase tracking-wider ${formData.isOffer && existingProductId ? 'text-red-800' : ''}`}>
              {!existingProductId ? '🆕 Modo: Alta Nueva' : formData.isOffer ? '🏷️ Modo: Declarar Oferta' : '🛠️ Modo: Resurtido Rápido'}
            </h2>
            <p className="text-xs mt-1 text-slate-700">Selecciona el flujo de trabajo para agilizar la captura de datos.</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full md:w-auto">
            {!existingProductId ? (
              <>
                <button type="button" onClick={() => fetchExistingProducts('resurtido')} className="px-3 py-2 bg-slate-900 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow flex-1 md:flex-none justify-center"><Search className="w-4 h-4" /> Resurtir</button>
                <button type="button" onClick={() => fetchExistingProducts('oferta')} className="px-3 py-2 bg-red-600 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow flex-1 md:flex-none justify-center hover:bg-red-700"><Percent className="w-4 h-4" /> Ofertas</button>
              </>
            ) : (
              <button type="button" onClick={clearForm} className="px-4 py-2 bg-white text-slate-800 border text-xs font-bold rounded-lg flex items-center gap-1.5 shadow w-full justify-center"><RotateCcw className="w-4 h-4" /> Cancelar Acción</button>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="max-w-4xl mx-auto p-4 lg:p-6 space-y-6 bg-slate-50 rounded-2xl shadow-sm">
        
        {/* SECCIÓN 1: IDENTIFICACIÓN */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">1. Categoría</label><select className={`w-full p-2.5 border rounded-lg ${existingProductId ? 'bg-slate-100' : 'bg-white'}`} value={formData.categoria} onChange={e => {setFormData({...formData, categoria: e.target.value, marca: ''}); setStockPorTalla({});}} disabled={!!existingProductId}>{['Dama', 'Caballero', 'Niña', 'Niño'].map(c => <option key={c}>{c}</option>)}</select></div>
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">2. Estilo</label><select className={`w-full p-2.5 border rounded-lg ${existingProductId ? 'bg-slate-100' : 'bg-white'}`} value={formData.estilo} onChange={e => setFormData({...formData, estilo: e.target.value, marca: ''})} disabled={!!existingProductId}>{estilosDisponibles.map(e => <option key={e}>{e}</option>)}</select></div>
          <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase">4. Modelo/Clave</label><input required type="text" className={`w-full p-2.5 border rounded-lg font-bold ${existingProductId ? 'bg-slate-100' : 'bg-white'}`} value={formData.modelo} onChange={e=>setFormData({...formData, modelo: e.target.value})} disabled={!!existingProductId}/></div>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase mb-2 flex items-center gap-1">3. Marca</label>
         <div className="flex flex-wrap gap-2 relative">
            {/* Mensaje inteligente si no hay marcas para la categoría seleccionada */}
            {marcasFiltradas.length === 0 && formData.categoria && (
              <span className="text-[10px] text-red-500 italic p-2 bg-red-50 rounded w-full">
                No hay marcas registradas para la categoría "{formData.categoria}".
              </span>
            )}
            
            {/* Mapeo de marcas filtradas */}
            {marcasFiltradas.map(b => (
              <button 
                type="button" 
                key={b.id} 
                onClick={() => !existingProductId && setFormData({...formData, marca: b.name})} 
                className={`px-3 py-1.5 rounded-md text-xs font-bold border transition-all ${
                  formData.marca === b.name 
                    ? 'bg-blue-600 text-white border-blue-700 shadow-md' 
                    : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                } ${existingProductId ? 'opacity-70 cursor-not-allowed' : ''}`} 
                disabled={!!existingProductId}
              >
                {b.name}
              </button>
            ))}

            {/* Botón para añadir nueva marca (solo si no estamos editando) */}
            {!existingProductId && (
              <button 
                type="button" 
                onClick={() => setShowBrandModal(true)} 
                className="px-3 py-1.5 rounded-md text-blue-600 text-xs font-bold border border-blue-200 bg-blue-50 hover:bg-blue-100 transition-colors"
              >
                + Nueva Marca
              </button>
            )}
          </div>
        </div>

        {/* SECCIÓN 2: CARACTERÍSTICAS Y PRECIO */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 bg-white p-4 border rounded-xl">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 block">5. Material</label>
            <div className="flex gap-1"><select className="w-full p-2.5 border rounded-lg text-sm" value={formData.material} onChange={e=>setFormData({...formData, material: e.target.value})}>{materialesList.map(mat => <option key={mat}>{mat}</option>)}</select><button type="button" onClick={() => { const n = prompt("Nuevo:"); if(n) { setMaterialesList([...materialesList, n]); setFormData({...formData, material: n}); } }} className="px-2 bg-blue-50 text-blue-600 rounded border font-bold">+</button></div>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 block">6. Ajuste</label>
            <div className="flex gap-1"><select className="w-full p-2.5 border rounded-lg text-sm" value={formData.ajuste} onChange={e=>setFormData({...formData, ajuste: e.target.value})}>{ajustesList.map(aj => <option key={aj}>{aj}</option>)}</select><button type="button" onClick={() => { const n = prompt("Nuevo:"); if(n) { setAjustesList([...ajustesList, n]); setFormData({...formData, ajuste: n}); } }} className="px-2 bg-blue-50 text-blue-600 rounded border font-bold">+</button></div>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 block">7. Horma</label>
            <select className="w-full p-2.5 border rounded-lg text-sm" value={formData.horma} onChange={e=>setFormData({...formData, horma: e.target.value})}>{HORMA_ESTANDAR.map(h => <option key={h}>{h}</option>)}</select>
          </div>
          
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">8. Precio ($)</label><input required type="number" step="0.01" className={`w-full p-2.5 border rounded-lg font-bold ${formData.isOffer ? 'text-slate-400 line-through bg-slate-50' : 'text-green-700 bg-white'}`} value={formData.precio} onChange={e=> { setFormData({...formData, precio: e.target.value}); if(formData.isOffer) setFormData(p => ({...p, precioOferta: (e.target.value * 0.8125).toFixed(2)})); }} /></div>
          
          <div className={`p-2 rounded-lg border flex flex-col justify-center ${formData.isOffer ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
            <label className="flex items-center gap-2 cursor-pointer mb-1">
              <input type="checkbox" checked={formData.isOffer} onChange={(e) => handleToggleOffer(e.target.checked)} className="w-4 h-4 text-red-600 rounded" />
              <span className="text-[10px] font-black uppercase text-red-600 flex items-center gap-1"><Percent className="w-3 h-3"/> Oferta</span>
            </label>
            {formData.isOffer && <input required type="number" step="0.01" className="w-full p-1 border border-red-300 rounded text-red-700 font-bold text-sm bg-white" value={formData.precioOferta} onChange={e=>setFormData({...formData, precioOferta: e.target.value})} />}
          </div>
        </div>

       {/* SECCIÓN 3: FOTO Y COLOR */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* 9. FOTOGRAFÍA */}
          <div className="bg-white p-4 border rounded-xl flex flex-col items-center justify-center relative">
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-2 block w-full text-left">9. Fotografía (Se guardará como .webp)</label>
            {imagePreview ? (
              <div className="relative w-full h-32">
                <img src={imagePreview} className="w-full h-full rounded-lg object-contain border border-slate-200 bg-slate-50" />
                {!isImageUrlExisting && <button type="button" onClick={() => {setImageFile(null); setImagePreview(null); setSelectedColors([]);}} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-md"><X className="w-4 h-4" /></button>}
                {formData.isOffer && <div className="absolute bottom-2 right-2 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">OFERTA</div>}
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-blue-300 rounded-lg bg-blue-50 cursor-pointer"><ImageIcon className="w-6 h-6 text-blue-500 mb-1"/><span className="text-xs font-bold text-blue-700">Subir / Tomar Foto</span><input type="file" onChange={handleImageSelect} accept="image/*" className="hidden" /></label>
            )}
          </div>

          {/* 10. COLORES (Cerebro de Base de Datos) */}
          <div className="bg-white p-4 border rounded-xl relative">
            <label className="text-[10px] font-bold text-slate-500 uppercase mb-3 flex justify-between">
              <span>10. Selección de Color</span>
              <span className="text-blue-600 font-black">{selectedColors.length} / 4 Seleccionados</span>
            </label>
            
            <div className="flex flex-wrap gap-3 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg shadow-inner">
              
              {dbColors.map(c => {
                const hexLower = c.hex_code.toLowerCase();
                const isSelected = selectedColors.includes(hexLower);
                
                return (
                  <div key={c.id} className="flex flex-col items-center gap-1">
                    <span className="text-[9px] font-bold text-slate-500 uppercase truncate w-12 text-center" title={c.name}>{c.name}</span>
                    <button 
                      type="button" 
                      onClick={() => handleColorToggle(hexLower)} 
                      className={`relative w-10 h-10 rounded-full border-2 transition-all ${isSelected ? 'border-blue-500 scale-110 shadow-lg' : 'border-slate-300 shadow-sm hover:scale-105'}`} 
                      style={{backgroundColor: hexLower}}
                    >
                      {isSelected && <CheckCircle className={`absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white ${hexLower === '#ffffff' ? 'text-black' : 'text-blue-600'}`}/>}
                    </button>
                  </div>
                );
              })}
              
              <div className="flex flex-col items-center gap-1 ml-auto border-l pl-4 border-slate-300">
                <span className="text-[9px] font-bold text-blue-600 uppercase">Gotero API</span>
                <div className="relative w-10 h-10 rounded-full border-2 border-dashed border-blue-400 flex items-center justify-center bg-blue-50 hover:bg-blue-100 transition-colors">
                  <input type="color" onChange={(e) => handleSmartColorDropper(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
                  <Plus className="w-5 h-5 text-blue-600"/>
                </div>
              </div>

            </div>
          </div>

        </div>

        {/* SECCIÓN 4: TALLAS */}
        <div className="bg-white p-4 border rounded-xl">
          <label className="text-[10px] font-bold text-slate-500 uppercase mb-3 block">{existingProductId ? (formData.isOffer ? '11. (Opcional) Ajuste de Stock Nuevo' : '11. Ingresa cantidad de pares nuevos') : '11. Tallas Físicas en Bodega'}</label>
          <div className="grid grid-cols-5 md:grid-cols-10 gap-2">
            {obtenerRangoTallas().map(talla => (
  <div key={talla} className="flex flex-col items-center">
    <span className="text-[10px] font-bold text-slate-700 mb-0.5">{talla}</span>
    <input 
      /* ✅ Eliminamos 'required' para que puedas dejar espacios en blanco */
      type="number" 
      min="0" 
      placeholder="0" 
      className="w-full p-1.5 text-center text-sm border rounded bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-400 font-bold outline-none" 
      value={stockPorTalla[talla] || ''} 
      onChange={(e) => handleStockChange(talla, e.target.value)} 
    />
  </div>
))}
          </div>
        </div> 

        <button disabled={loading} type="submit" className={`w-full py-4 rounded-xl text-white font-bold shadow-lg flex items-center justify-center gap-2 ${loading ? 'bg-slate-400' : formData.isOffer ? 'bg-red-600 hover:bg-red-700' : existingProductId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-slate-900 hover:bg-slate-800'}`}>
          {loading ? 'Procesando...' : formData.isOffer ? <><Percent className="w-5 h-5"/> Guardar Oferta</> : existingProductId ? <><RotateCcw className="w-5 h-5"/> Guardar Resurtido</> : <><PlusCircle className="w-5 h-5"/> Registrar Mercancía</>}
        </button>
      </form>

      {/* MODAL PIP: BUSCADOR */}
      {showResurtidoModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl">
            <div className={`p-4 text-white flex justify-between items-center ${modalMode === 'oferta' ? 'bg-red-600' : 'bg-slate-900'}`}><h3 className="font-bold">{modalMode === 'oferta' ? 'Selecciona modelo para poner en Oferta' : 'Buscador de Resurtido'}</h3><button onClick={() => setShowResurtidoModal(false)}><X className="w-6 h-6"/></button></div>
            <div className="p-4 bg-slate-50 border-b"><div className="relative"><Search className="absolute left-4 top-3 w-5 h-5 text-slate-400" /><input type="text" placeholder="Busca por Marca o Modelo..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full p-3 pl-12 border rounded-full outline-none"/></div></div>
            <div className="flex-1 overflow-y-auto p-4 bg-slate-100">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dbProductsForSearch.filter(p => `${p.brand} ${p.model}`.toLowerCase().includes(searchQuery.toLowerCase())).map(prod => (
                    <button key={prod.id} onClick={() => autofillProduct(prod)} className="bg-white p-3 border rounded-xl text-left flex gap-3 hover:border-blue-400 hover:shadow-md relative">
                      {prod.is_offer && <div className="absolute top-0 right-0 bg-red-500 text-white text-[9px] font-bold px-1.5 rounded-bl shadow">OFERTA</div>}
                      {prod.image_url ? <img src={prod.image_url} className="w-14 h-14 rounded object-contain bg-slate-50 flex-shrink-0" /> : <div className="w-14 h-14 rounded flex items-center justify-center bg-slate-200 text-slate-400 flex-shrink-0"><ImageIcon className="w-6 h-6"/></div>}
                      <div className="flex flex-col justify-center">
                        <span className="text-[10px] font-bold text-blue-600">{prod.category} • {prod.style}</span>
                        <h4 className="font-bold text-sm text-slate-900 leading-tight">{prod.brand} {prod.model}</h4>
                        <div className="text-xs font-bold text-green-700 mt-1">${prod.sale_price}</div>
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

{/* MODAL PIP: NUEVA MARCA */}
      {showBrandModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center"><h3 className="font-bold">Nueva Marca</h3><button onClick={() => setShowBrandModal(false)}><X className="w-6 h-6"/></button></div>
            <div className="p-6 space-y-4">
              <input type="text" placeholder="Nombre de la Marca" value={newBrand.name} onChange={e => setNewBrand({...newBrand, name: e.target.value})} className="w-full p-3 border rounded-xl focus:ring-2 focus:ring-blue-500 outline-none" />
              <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border rounded-lg">
                {TODOS_LOS_ESTILOS.map(estilo => (
                  <button key={estilo} type="button" onClick={() => { newBrand.styles.includes(estilo) ? setNewBrand({...newBrand, styles: newBrand.styles.filter(s=>s!==estilo)}) : setNewBrand({...newBrand, styles: [...newBrand.styles, estilo]})}} className={`px-3 py-1.5 rounded-lg text-sm font-medium border ${newBrand.styles.includes(estilo) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-300'}`}>{estilo}</button>
                ))}
              </div>
              <button onClick={handleCreateBrand} className="w-full mt-4 bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 shadow-lg">Guardar Marca</button>
            </div>
          </div>
        </div>
      )}

{/* --- BUSCA EL FINAL DE TU FORMULARIO --- */}
<div className="space-y-4 mt-8"> {/* Contenedor para apilar botones */}
  
  {/* 1. Botón de Limpieza (Nuevo) */}
  <button
    type="button"
    onClick={clearForm}
    className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold rounded-xl transition-all flex items-center justify-center gap-2 border border-slate-200"
  >
    <Trash2 className="w-4 h-4" />
    LIMPIAR TODO EL FORMULARIO
  </button>

  {/* 2. Tu Botón de Registrar (El que ya tienes) */}
  <button
    type="submit"
    disabled={loading}
    className="w-full py-4 bg-[#1e293b] text-white font-bold rounded-xl flex items-center justify-center gap-2"
  >
    {loading ? 'Guardando...' : (
      <>
        <PlusCircle className="w-5 h-5" />
        Registrar Mercancía
      </>
    )}
  </button>
</div>

    </div>
  );
}