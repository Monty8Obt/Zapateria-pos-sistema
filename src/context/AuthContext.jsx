import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 1. Revisar si ya hay una sesión activa al cargar
    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    });

    // 2. Escuchar cambios (cuando haces login o logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSession = async (session) => {
    if (!session) {
      setUser(null);
      setRole(null);
      setLoading(false);
      return;
    }

    const currentUser = session.user;
    
    // POKA-YOKE: Limpiar el correo (quitar espacios y hacer minúsculas)
    const cleanEmail = currentUser.email.trim().toLowerCase();
    
    console.log("🔍 Buscando empleado con el correo:", cleanEmail);

    try {
      // Usamos .ilike() para que ignore mayúsculas/minúsculas en la base de datos
      const { data, error } = await supabase
        .from('employees')
        .select('role')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        console.log("✅ Empleado encontrado. Rol:", data.role);
        setUser(currentUser);
        setRole(data.role);
      } else {
        console.warn("❌ El correo está autenticado, pero NO existe en la tabla 'employees'.");
        alert(`Tu correo (${cleanEmail}) no está registrado en la lista de empleados autorizados. Contacta al administrador.`);
        // Descomenta la siguiente línea si quieres que expulse al usuario automáticamente
        // await supabase.auth.signOut();
      }
    } catch (error) {
      console.error("🚨 Error al consultar la tabla employees:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, role, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);