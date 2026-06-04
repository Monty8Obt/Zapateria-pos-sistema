import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import InventoryForm from './components/InventoryForm';
import InventoryList from './components/InventoryList';
import PosSystem from './components/PosSystem';
import { Package, LogOut } from 'lucide-react';

const LoginScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
    <div className="bg-white p-8 rounded-2xl shadow-xl max-w-sm w-full text-center">
      <h1 className="text-3xl font-black text-slate-800 mb-2">ZapaCorp OS</h1>
      <p className="text-sm text-slate-500 mb-8">Acceso corporativo exclusivo</p>
      <button onClick={() => supabase.auth.signInWithOAuth({ provider: 'google' })} className="w-full py-4 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 shadow-lg">
        Ingresar con Google
      </button>
    </div>
  </div>
);

const MainLayout = () => {
  const { role } = useAuth();
  const isAdmin = role === 'admin';
  const [activeTab, setActiveTab] = useState('pos');

  return (
    <div className="min-h-screen bg-slate-200 flex flex-col">
      <header className="bg-slate-900 text-white p-4 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <Package className="w-8 h-8 text-blue-400" />
            <div>
              <h1 className="font-black text-xl leading-none">LA ELEGANCIA</h1>
              <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Zapatería POS</span>
            </div>
          </div>

          <nav className="flex flex-wrap justify-center bg-slate-800 rounded-2xl p-1.5 gap-1 border border-slate-700">
            {/* Botones comunes */}
            <TabButton active={activeTab === 'pos'} onClick={() => setActiveTab('pos')} label="Caja" color="bg-green-600" />
            <TabButton active={activeTab === 'list'} onClick={() => setActiveTab('list')} label="Bodega" color="bg-blue-600" />
            
            {/* Botones exclusivos Admin */}
            {isAdmin && (
              <>
                <div className="w-px h-6 bg-slate-600 mx-1 self-center hidden sm:block"></div>
                <TabButton active={activeTab === 'form'} onClick={() => setActiveTab('form')} label="Registrar" color="bg-indigo-600" />
                <TabButton active={activeTab === 'clients'} onClick={() => setActiveTab('clients')} label="Clientes" color="bg-purple-600" />
                <TabButton active={activeTab === 'finance'} onClick={() => setActiveTab('finance')} label="Finanzas" color="bg-amber-600" />
              </>
            )}
          </nav>

          <button onClick={() => supabase.auth.signOut()} className="text-red-400 hover:text-red-300 transition-colors p-2">
            <LogOut className="w-6 h-6" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full">
        {activeTab === 'pos' && <PosSystem />}
        {activeTab === 'list' && <InventoryList />}
        {activeTab === 'form' && isAdmin && <InventoryForm />}
        {activeTab === 'clients' && isAdmin && <CustomerManager />}
        {/* Aquí irán los otros componentes de finanzas */}
      </main>
    </div>
  );
};

// Componente auxiliar para botones limpios
const TabButton = ({ active, onClick, label, color }) => (
  <button 
    onClick={onClick} 
    className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${active ? `${color} text-white shadow-lg` : 'text-slate-400 hover:text-slate-200'}`}
  >
    {label}
  </button>
);

export default function App() {
  return <AuthProvider><AppContent /></AuthProvider>;
}

const AppContent = () => {
  const { user } = useAuth();
  return !user ? <LoginScreen /> : <MainLayout />;
};