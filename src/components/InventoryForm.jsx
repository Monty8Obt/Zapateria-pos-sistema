import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { 
  UploadCloud, Plus, CheckCircle, Palette, Tag, Trash2, ImageIcon, 
  X, Search, RotateCcw, PlusCircle, Percent, Save, Sparkles, Wand2, Camera
} from 'lucide-react';

// URL de la API de Gemini (Usamos Flash 1.5 por ser rápida y gratis)
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";
const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

export default function InventoryForm() {
  const [formData, setFormData] = useState({
    categoria: 'Dama', estilo: '', marca: '', modelo: '', material: '', 
    ajustes: [], horma: 'Normal', precio: '', isOffer: false, precioOferta: '',
    description_ai: ''
  });
  
  const [selectedColors, setSelectedColors] = useState([]);
  const [stockPorTalla, setStockPorTalla] = useState({});
  const [imageFiles, setImageFiles] = useState({ profile: null, sole: null });
  const [previews, setPreviews] = useState({ profile: null, sole: null });
  
  const [loadingAI, setLoadingAI] = useState(false);
  const [loading, setLoading] = useState(false);

  // Catálogos desde BD
  const [dbBrands, setDbBrands] = useState([]);
  const [dbColors, setDbColors] = useState([]);
  const [catMateriales, setCatMateriales] = useState([]);
  const [catAjustes, setCatAjustes] = useState([]);
  const [catEstilos, setCatEstilos] = useState([]);

  useEffect(() => { fetchCatalogs(); }, []);

  const fetchCatalogs = async () => {
    const { data: brands } = await supabase.from('brands').select('*');
    const { data: colors } = await supabase.from('colors').select('*');
    const { data: mats } = await supabase.from('catalog_materials').select('name');
    const { data: fasts } = await supabase.from('catalog_fastenings').select('name');
    const { data: styles } = await supabase.from('catalog_styles').select('name');
    
    if(brands) setDbBrands(brands);
    if(colors) setDbColors(colors);
    if(mats) setCatMateriales(mats.map(m => m.name));
    if(fasts) setCatAjustes(fasts.map(f => f.name));
    if(styles) setCatEstilos(styles.map(s => s.name));
  };

  // --- FUNCIÓN MAESTRA: ANÁLISIS CON IA ---
  const analyzeWithAI = async () => {
    if (!previews.profile) return alert("Sube al menos la foto de perfil.");
    
    setLoadingAI(true);
    try {
      const getBase64 = (file) => new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result.split(',')[1]);
      });

      const profileBase64 = await getBase64(imageFiles.profile);
      const soleBase64 = imageFiles.sole ? await getBase64(imageFiles.sole) : null;

      // 🧠 PROMPT AVANZADO: Inteligencia de Mercado + Colorimetría
      const prompt = `Analiza este calzado de la marca ${formData.marca} modelo ${formData.modelo}.
      Actúa como un experto en calzado y analista de precios.
      
      TAREAS:
      1. Identifica los colores (máximo 4) y su porcentaje de presencia visual.
      2. Basado en tu conocimiento de mercado actual (búsqueda), determina el precio promedio al que se ofrece este producto en tiendas competitivas.
      3. Extrae características técnicas.

      Devuelve ÚNICAMENTE un JSON:
      {
        "categoria": "Dama/Caballero/Niña/Niño",
        "estilo": "Bota/Tenis/Zapato/etc",
        "material_visual": "textura detectada",
        "ajustes": ["lista"],
        "colores_detallados": [
          {"name": "Color1", "percent": 70, "hex": "#hex"},
          {"name": "Color2", "percent": 30, "hex": "#hex"}
        ],
        "referencia_mercado": "Resumen de precios encontrados en web (ej: Encontrado en $800-$950 en tiendas departamentales)",
        "descripcion_vendedora": "frase de marketing",
        "tags": ["10 etiquetas para IA"]
      }`;

      // Configuración de la llamada a Gemini
      const contents = [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: "image/jpeg", data: profileBase64 } }
        ]
      }];

      if (soleBase64) contents[0].parts.push({ inline_data: { mime_type: "image/jpeg", data: soleBase64 } });

      const response = await fetch(`${GEMINI_API_URL}?key=${API_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents })
      });

      const data = await response.json();
      const textResponse = data.candidates[0].content.parts[0].text;
      const cleanJson = JSON.parse(textResponse.replace(/```json|```/g, ""));

      // 🎯 AUTOCOMPLETADO DE DATOS MAESTROS
      setFormData(prev => ({
        ...prev,
        categoria: cleanJson.categoria,
        estilo: cleanJson.estilo,
        material: cleanJson.material_visual,
        ajustes: cleanJson.ajustes,
        description_ai: cleanJson.descripcion_vendedora,
        market_price_ref: cleanJson.referencia_mercado, // NUEVO: Precio de competencia
        ai_tags: cleanJson.tags
      }));

      // Guardamos los colores con sus porcentajes
      setSelectedColors(cleanJson.colores_detallados);

      alert("✨ Análisis de Mercado y Producto completado.");
    } catch (error) {
      console.error("Error AI:", error);
      alert("Error al conectar con el cerebro de IA.");
    } finally {
      setLoadingAI(false);
    }
  };

  // --- MANEJO DE IMÁGENES ---
  const handleImage = (e, type) => {
    const file = e.target.files[0];
    if (file) {
      setImageFiles(prev => ({ ...prev, [type]: file }));
      setPreviews(prev => ({ ...prev, [type]: URL.createObjectURL(file) }));
    }
  };

  const sanitize = (text) => text?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, '_').toLowerCase() || 'desc';

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.marca || !formData.modelo) return alert("Escribe la marca y el modelo.");
    
    setLoading(true);
    try {
      // 1. Subir imagen principal (WebP)
      let finalUrl = null;
      if (imageFiles.profile) {
        const path = `${sanitize(formData.categoria)}/${sanitize(formData.marca)}-${sanitize(formData.modelo)}-${Date.now()}.webp`;
        const { error: upErr } = await supabase.storage.from('Bodega').upload(path, imageFiles.profile);
        if (upErr) throw upErr;
        const { data: { publicUrl } } = supabase.storage.from('Bodega').getPublicUrl(path);
        finalUrl = publicUrl;
      }

      // 2. Insertar Producto
      const { data: product, error: pErr } = await supabase.from('products').insert([{
        category: formData.categoria,
        style: formData.estilo,
        brand: formData.marca,
        model: formData.modelo,
        material: formData.material,
        fastening_type: formData.ajustes.join(' + '),
        width_type: formData.horma,
        sale_price: parseFloat(formData.precio),
        image_url: finalUrl,
        description_ai: formData.description_ai,
        ai_tags: formData.ai_tags,
        colors: selectedColors
      }]).select().single();

      if (pErr) throw pErr;

      // 3. Insertar Tallas (Mayores a 0)
      const variants = Object.entries(stockPorTalla)
        .filter(([_, qty]) => parseInt(qty) > 0)
        .map(([size, qty]) => ({
          product_id: product.id,
          size,
          stock: parseInt(qty),
          sku: `${sanitize(formData.marca).slice(0,3)}-${sanitize(formData.modelo).slice(0,3)}-${size}`.toUpperCase()
        }));

      if (variants.length > 0) await supabase.from('product_variants').insert(variants);

      alert("✅ ¡Mercancía en Bodega!");
      location.reload(); // Limpieza rápida
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 lg:p-8 space-y-8 bg-white rounded-3xl shadow-xl border border-slate-100">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-6">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tighter">Entrada de Mercancía</h1>
          <p className="text-slate-500 font-medium">Captura inteligente asistida por IA.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={analyzeWithAI} disabled={loadingAI || !previews.profile} className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black transition-all shadow-lg ${loadingAI || !previews.profile ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95'}`}>
            {loadingAI ? <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" /> : <Sparkles className="w-5 h-5" />}
            {loadingAI ? 'ANALIZANDO...' : 'AUTOCOMPLETAR CON IA'}
          </button>
        </div>
      </div>

{/* --- BLOQUE DE INTELIGENCIA DE PRECIOS Y COMPETENCIA --- */}
        {formData.market_price_ref && (
          <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-2xl mb-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-amber-800 font-black text-xs uppercase">
                <Search className="w-4 h-4" /> Referencia de Mercado (Web)
              </div>
              
              {/* 🎯 EL NUEVO BOTÓN PARA VALIDAR LA COMPETENCIA */}
              <a 
                href={`https://www.google.com/search?q=${encodeURIComponent('precio zapatos ' + formData.marca + ' ' + formData.modelo)}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
              >
                <Search className="w-3 h-3" /> VER COMPETENCIA EN GOOGLE
              </a>
            </div>
            
            <p className="text-sm text-amber-900 font-medium italic bg-white/50 p-3 rounded-xl border border-amber-200/50">
              "{formData.market_price_ref}"
            </p>
            <p className="text-[9px] text-amber-600 mt-2 uppercase font-bold">
              * Usa esta información y el botón superior para asignar un precio competitivo antes de guardar.
            </p>
          </div>
        )}

{/* --- VISUALIZACIÓN DE COLORES POR PORCENTAJE --- */}
<div className="bg-white p-4 rounded-2xl border border-slate-200">
  <label className="text-[10px] font-black text-slate-400 uppercase block mb-3">Colores Identificados por IA</label>
  <div className="flex flex-col gap-2">
    {selectedColors.map((c, i) => (
      <div key={i} className="flex items-center gap-3">
        <div className="w-6 h-6 rounded-full border shadow-sm" style={{ backgroundColor: c.hex }}></div>
        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden flex">
           <div className="h-full bg-blue-600" style={{ width: `${c.percent}%` }}></div>
        </div>
        <span className="text-[10px] font-black text-slate-700 w-20">{c.name} ({c.percent}%)</span>
      </div>
    ))}
  </div>
</div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* SECCIÓN FOTOS */}
        <div className="space-y-4">
          <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Fotos de Referencia (Obligatorias para IA)</label>
          <div className="grid grid-cols-2 gap-4">
            <div className="relative aspect-square bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center overflow-hidden hover:bg-slate-100 transition-colors">
              {previews.profile ? <img src={previews.profile} className="w-full h-full object-contain p-2" /> : <div className="text-center p-4"><Camera className="w-8 h-8 text-slate-300 mx-auto mb-2"/><span className="text-[10px] font-bold text-slate-400">FOTO PERFIL (3/4)</span></div>}
              <input type="file" onChange={(e) => handleImage(e, 'profile')} className="absolute inset-0 opacity-0 cursor-pointer" />
            </div>
            <div className="relative aspect-square bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center overflow-hidden hover:bg-slate-100 transition-colors">
              {previews.sole ? <img src={previews.sole} className="w-full h-full object-contain p-2" /> : <div className="text-center p-4"><Camera className="w-8 h-8 text-slate-300 mx-auto mb-2"/><span className="text-[10px] font-bold text-slate-400">FOTO SUELA</span></div>}
              <input type="file" onChange={(e) => handleImage(e, 'sole')} className="absolute inset-0 opacity-0 cursor-pointer" />
            </div>
          </div>
        </div>

        {/* SECCIÓN DATOS IA */}
        <div className="bg-indigo-50/50 p-6 rounded-3xl border border-indigo-100 space-y-4">
          <h3 className="text-xs font-black text-indigo-900 uppercase flex items-center gap-2"><Sparkles className="w-4 h-4" /> Sugerencias de la IA</h3>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-[10px] font-bold text-slate-500 uppercase">Estilo</label><div className="p-2 bg-white rounded-lg border font-bold text-sm text-slate-700 min-h-[38px]">{formData.estilo || '---'}</div></div>
            <div><label className="text-[10px] font-bold text-slate-500 uppercase">Material Visual</label><div className="p-2 bg-white rounded-lg border font-bold text-sm text-slate-700 min-h-[38px]">{formData.material || '---'}</div></div>
            <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase">Ajustes Detectados</label><div className="flex gap-1 flex-wrap">{formData.ajustes.map(a => <span key={a} className="bg-indigo-600 text-white text-[10px] px-2 py-1 rounded-full font-bold">{a}</span>)}</div></div>
          </div>
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">Descripción Web Sugerida</label><textarea value={formData.description_ai} readOnly className="w-full bg-white border rounded-xl p-3 text-xs font-medium text-slate-600 italic h-20 resize-none outline-none"></textarea></div>
        </div>
      </div>

      {/* FORMULARIO DE VALIDACIÓN HUMANA */}
      <form onSubmit={handleSave} className="space-y-6 pt-6 border-t">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">Categoría</label><select className="w-full p-3 border rounded-2xl font-bold bg-white" value={formData.categoria} onChange={e => setFormData({...formData, categoria: e.target.value})}>{['Dama','Caballero','Niña','Niño'].map(c=><option key={c}>{c}</option>)}</select></div>
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">Marca</label><input required type="text" className="w-full p-3 border rounded-2xl font-bold uppercase" value={formData.marca} onChange={e=>setFormData({...formData, marca: e.target.value})} placeholder="Ej: DOGI" /></div>
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">Modelo / Clave</label><input required type="text" className="w-full p-3 border rounded-2xl font-bold uppercase" value={formData.modelo} onChange={e=>setFormData({...formData, modelo: e.target.value})} placeholder="Ej: 3611" /></div>
          <div><label className="text-[10px] font-bold text-slate-500 uppercase">Precio Público ($)</label><input required type="number" className="w-full p-3 border rounded-2xl font-black text-green-700 bg-green-50" value={formData.precio} onChange={e=>setFormData({...formData, precio: e.target.value})} placeholder="0.00" /></div>
        </div>

        {/* TALLAS */}
        <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200">
          <label className="text-xs font-black text-slate-400 uppercase tracking-widest block mb-4">Registro de Tallas y Stock</label>
          <div className="grid grid-cols-5 md:grid-cols-10 gap-3">
            {[22, 22.5, 23, 23.5, 24, 24.5, 25, 25.5, 26, 27].map(talla => (
              <div key={talla} className="flex flex-col items-center bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[10px] font-black text-slate-400 mb-1">{talla}</span>
                <input type="number" placeholder="0" className="w-full text-center text-sm font-black outline-none bg-transparent" value={stockPorTalla[talla] || ''} onChange={(e)=>setStockPorTalla({...stockPorTalla, [talla]: e.target.value})} />
              </div>
            ))}
          </div>
        </div>

        <button disabled={loading} type="submit" className={`w-full py-5 rounded-3xl text-white font-black text-lg shadow-2xl transition-all flex justify-center items-center gap-3 ${loading ? 'bg-slate-400' : 'bg-slate-900 hover:bg-blue-600 active:scale-95'}`}>
          {loading ? 'GUARDANDO EN BODEGA...' : <><Save className="w-6 h-6"/> REGISTRAR MERCANCÍA</>}
        </button>
      </form>
    </div>
  );
}