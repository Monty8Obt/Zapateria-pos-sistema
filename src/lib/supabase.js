import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// 1. SEMÁFORO DE AUDITORÍA: Verificamos qué lee Vite realmente
console.log("🛠️ AUDITORÍA DE INFRAESTRUCTURA:");
console.log("URL Detectada:", supabaseUrl ? "✅ SÍ" : "❌ VACÍA");
console.log("Llave Detectada:", supabaseAnonKey ? `✅ SÍ (${supabaseAnonKey.length} caracteres)` : "❌ VACÍA");

// 2. POKA-YOKE ESTRICTO
if (!supabaseUrl || !supabaseAnonKey) {
  // Si falta la llave, detenemos la app y mandamos una alerta visible en pantalla
  alert(
    "🚨 ERROR DE INFRAESTRUCTURA: Vite no está leyendo tu archivo .env\n\n" +
    "1. Asegúrate de que el archivo se llame exactamente '.env'\n" +
    "2. Asegúrate de que NO esté dentro de la carpeta 'src'\n" +
    "3. Detén la terminal (Ctrl+C) y vuelve a correr 'npm run dev'"
  );
  throw new Error("Deteniendo ejecución: Llaves de Supabase no encontradas.");
}

// 3. Conexión autorizada
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true 
  }
});