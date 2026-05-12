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
  const [activeTab, setActiveTab] = useState('pos'); // Inicia en POS

  return (
    <div className="min-h-screen bg-slate-200 flex flex-col">
      <header className="bg-slate-900 text-white p-4 px-4 lg:px-8 flex justify-between items-center shadow-md">
        <div className="flex items-center gap-3">
          <Package className="w-6 h-6 text-blue-400" />
          <h1 className="font-bold text-lg hidden sm:block">Zapatería La Elegancia</h1>
          <span className="bg-blue-600/30 text-blue-300 border border-blue-500/50 text-xs px-2 py-0.5 rounded-full uppercase ml-2">{role}</span>
        </div>
        
        <div className="flex bg-slate-800 rounded-lg p-1 overflow-x-auto">
          <button onClick={() => setActiveTab('pos')} className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${activeTab === 'pos' ? 'bg-green-600 text-white' : 'text-slate-400 hover:text-white'}`}>POS y Ventas</button>
          <button onClick={() => setActiveTab('list')} className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${activeTab === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>Bodega</button>
          <button onClick={() => setActiveTab('form')} className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${activeTab === 'form' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>Registrar</button>
        </div>

        <button onClick={() => supabase.auth.signOut()} className="flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 lg:p-8">
        {activeTab === 'form' && <InventoryForm />}
        {activeTab === 'list' && <InventoryList />}
        {activeTab === 'pos' && <PosSystem />}
      </main>
    </div>
  );
};

export default function App() {
  return <AuthProvider><AppContent /></AuthProvider>;
}

const AppContent = () => {
  const { user } = useAuth();
  return !user ? <LoginScreen /> : <MainLayout />;
};