import React, { useState, useEffect } from 'react';
import { useStore } from '@/src/store';
import { Card } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { Link } from 'react-router-dom';
import { Search, Trash2, ExternalLink, BarChart3, Users, CheckCircle, AlertTriangle, Loader2, LogOut, RefreshCw, UploadCloud } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/src/lib/supabase';
import type { DiagnosticResult } from '@/src/store';

const toDbRow = (r: DiagnosticResult) => ({
  id: r.id,
  type: r.type,
  client_name: r.clientName,
  company_name: r.companyName,
  email: r.email,
  phone: r.phone,
  city: r.city,
  segment: r.segment,
  operation_time: r.operationTime,
  own_units: r.ownUnits,
  revenue: r.revenue,
  date: r.date,
  score: r.score,
  category_scores: r.categoryScores,
  category_max_scores: r.categoryMaxScores,
  answers: r.answers,
  feedback_rating: r.feedbackRating ?? null,
});

const explainDbError = (err: { message?: string; code?: string } | null | undefined) => {
  const msg = err?.message || 'Erro desconhecido';
  if (err?.code === '42P01' || err?.code === 'PGRST205' || /does not exist|could not find the table/i.test(msg)) {
    return `A tabela "diagnostics" não existe no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor do Supabase. (${msg})`;
  }
  if (err?.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return `O Supabase bloqueou o acesso (RLS/permissões). Rode o arquivo supabase/schema.sql para criar as políticas. (${msg})`;
  }
  if (/invalid api key|jwt/i.test(msg)) {
    return `Chave do Supabase inválida. Confira VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY na Vercel e faça um novo deploy. (${msg})`;
  }
  return msg;
};

export function Admin() {
  const { results, deleteResult, isAdminAuthenticated, setAdminAuthenticated } = useStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [password, setPassword] = useState('');
  
  const [dbResults, setDbResults] = useState<DiagnosticResult[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [dbError, setDbError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const fetchDbResults = async () => {
    if (!isAdminAuthenticated || !isSupabaseConfigured || !supabase) return;
    setLoading(true);
    setDbError(null);
    try {
      const { data, error } = await supabase
        .from('diagnostics')
        .select('*')
        .order('date', { ascending: false });

      if (error) {
        console.error('Error fetching admin data:', error);
        setDbError(explainDbError(error));
      } else if (data) {
        const mapped = data.map(item => ({
          id: item.id,
          type: item.type,
          clientName: item.client_name,
          companyName: item.company_name,
          email: item.email,
          phone: item.phone,
          city: item.city,
          segment: item.segment,
          operationTime: item.operation_time,
          ownUnits: item.own_units,
          revenue: item.revenue,
          date: item.date,
          score: Number(item.score),
          categoryScores: item.category_scores,
          categoryMaxScores: item.category_max_scores,
          answers: item.answers,
          feedbackRating: item.feedback_rating
        }));
        setDbResults(mapped);
      }
    } catch (err: any) {
      console.error('Failed to fetch admin data from Supabase:', err);
      setDbError(explainDbError(err));
    } finally {
      setLoading(false);
    }
  };

  // Envia ao Supabase os pré-diagnósticos que só ficaram salvos neste navegador
  const syncLocalToDb = async (items: DiagnosticResult[]) => {
    if (!isSupabaseConfigured || !supabase || items.length === 0) return;
    setSyncing(true);
    try {
      const { error } = await supabase
        .from('diagnostics')
        .upsert(items.map(toDbRow), { onConflict: 'id' });
      if (error) {
        alert('Não foi possível enviar ao banco: ' + explainDbError(error));
      } else {
        await fetchDbResults();
      }
    } catch (err: any) {
      alert('Não foi possível enviar ao banco: ' + explainDbError(err));
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (isAdminAuthenticated) {
      fetchDbResults();
    }
  }, [isAdminAuthenticated]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este pré-diagnóstico do banco de dados?')) {
      return;
    }

    // Delete locally
    deleteResult(id);
    setDbResults(prev => prev.filter(r => r.id !== id));

    // Delete remotely in Supabase
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('diagnostics')
          .delete()
          .eq('id', id);

        if (error) {
          console.error('Error deleting from Supabase:', error);
          alert('Não foi possível excluir no banco: ' + explainDbError(error));
          fetchDbResults();
        }
      } catch (err) {
        console.error('Failed to delete from Supabase:', err);
      }
    }
  };

  if (!isAdminAuthenticated) {
    return (
      <div className="max-w-md mx-auto mt-20">
        <Card className="p-8">
          <h2 className="text-2xl font-bold text-center text-[#1A2840] mb-6">Acesso Administrativo</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Senha de Acesso</label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && password === 'lualyjo@123') {
                    setAdminAuthenticated(true);
                  }
                }}
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-[#1F4761] outline-none transition-all"
                placeholder="Digite a senha"
              />
            </div>
            <Button 
              className="w-full" 
              onClick={() => {
                if (password === 'lualyjo@123') {
                  setAdminAuthenticated(true);
                } else {
                  alert('Senha incorreta!');
                }
              }}
            >
              Acessar
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Junta o que está no banco com o que ficou salvo só neste navegador,
  // para que nenhum relatório "suma" do histórico.
  const dbIds = new Set(dbResults.map(r => r.id));
  const localOnly = isSupabaseConfigured ? results.filter(r => !dbIds.has(r.id)) : [];
  const localOnlyIds = new Set(localOnly.map(r => r.id));
  const displayResults: DiagnosticResult[] = isSupabaseConfigured ? [...dbResults, ...localOnly] : results;

  const term = searchTerm.toLowerCase();
  const filteredResults = displayResults.filter(r =>
    (r.clientName || '').toLowerCase().includes(term) ||
    (r.companyName || '').toLowerCase().includes(term) ||
    (r.type || '').toLowerCase().includes(term)
  ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Stats
  const total = displayResults.length;
  const avgScore = total > 0 ? Math.round(displayResults.reduce((acc, r) => acc + r.score, 0) / total) : 0;
  const readyToExpand = displayResults.filter(r => r.type === 'empresarial' && r.score >= 81).length;
  const franchisable = displayResults.filter(r => r.type === 'franqueabilidade' && r.score >= 81).length;

  return (
    <div className="space-y-8">
      {/* Action Bar with Logout */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1A2840]">Gerenciador de Pré-Diagnósticos</h2>
          <p className="text-xs text-gray-500 mt-1">Acompanhe e analise o desempenho das marcas enviadas pelos clientes.</p>
        </div>
        <Button 
          variant="outline" 
          onClick={() => setAdminAuthenticated(false)}
          className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 font-semibold gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Sair do Painel
        </Button>
      </div>

      {/* Avisos de conexão com o banco */}
      {!isSupabaseConfigured && (
        <div className="flex gap-3 items-start bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-2xl text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Supabase não configurado neste deploy</p>
            <p>O histórico abaixo mostra apenas os pré-diagnósticos feitos <b>neste navegador</b>. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da Vercel e faça um novo deploy para ver os relatórios de todos os clientes.</p>
          </div>
        </div>
      )}
      {dbError && (
        <div className="flex gap-3 items-start bg-red-50 border border-red-200 text-red-800 p-4 rounded-2xl text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Erro ao carregar os pré-diagnósticos do banco</p>
            <p className="break-words">{dbError}</p>
          </div>
        </div>
      )}
      {localOnly.length > 0 && !loading && (
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-blue-50 border border-blue-200 text-blue-800 p-4 rounded-2xl text-sm">
          <p>
            <b>{localOnly.length}</b> pré-diagnóstico(s) estão salvos só neste navegador e não chegaram ao banco.
          </p>
          <Button size="sm" onClick={() => syncLocalToDb(localOnly)} disabled={syncing} className="gap-1.5 cursor-pointer">
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            Enviar ao banco
          </Button>
        </div>
      )}

      {/* Dashboard Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <div className="flex justify-between items-start mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <p className="text-sm text-gray-500 font-medium mb-1">Total de Pré-Diagnósticos</p>
          <h3 className="text-3xl font-bold text-[#1A2840]">{total}</h3>
        </Card>
        
        <Card>
          <div className="flex justify-between items-start mb-4">
            <div className="w-10 h-10 rounded-xl bg-yellow-50 flex items-center justify-center text-yellow-600">
              <BarChart3 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-sm text-gray-500 font-medium mb-1">Média Geral</p>
          <h3 className="text-3xl font-bold text-[#1A2840]">{avgScore}<span className="text-lg text-gray-400">/100</span></h3>
        </Card>

        <Card>
          <div className="flex justify-between items-start mb-4">
            <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-600">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
          <p className="text-sm text-gray-500 font-medium mb-1">Prontas p/ Expansão</p>
          <h3 className="text-3xl font-bold text-[#1A2840]">{readyToExpand}</h3>
        </Card>

        <Card>
          <div className="flex justify-between items-start mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <ExternalLink className="w-5 h-5" />
            </div>
          </div>
          <p className="text-sm text-gray-500 font-medium mb-1">Franqueáveis (Alto Pot.)</p>
          <h3 className="text-3xl font-bold text-[#1A2840]">{franchisable}</h3>
        </Card>
      </div>

      {/* List */}
      <Card className="p-0">
        <div className="p-6 md:p-8 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-[#1A2840]">Histórico</h2>
            {isSupabaseConfigured && (
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 cursor-pointer" onClick={fetchDbResults} title="Recarregar">
                <RefreshCw className={`w-4 h-4 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            )}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Buscar empresa ou tipo..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#1F4761] text-sm transition-all"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-sm uppercase tracking-wider">
                <th className="px-6 md:px-8 py-4 font-medium">Empresa</th>
                <th className="px-6 md:px-8 py-4 font-medium">Tipo</th>
                <th className="px-6 md:px-8 py-4 font-medium">Data</th>
                <th className="px-6 md:px-8 py-4 font-medium text-center">Score</th>
                <th className="px-6 md:px-8 py-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-[#1F4761]" />
                      <span>Carregando pré-diagnósticos do Supabase...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    Nenhum pré-diagnóstico encontrado.
                  </td>
                </tr>
              ) : (
                filteredResults.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 md:px-8 py-4">
                      <div className="font-semibold text-[#1A2840]">{r.clientName}</div>
                      {r.companyName && <div className="text-xs text-gray-500">{r.companyName}</div>}
                      {localOnlyIds.has(r.id) && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-100 text-blue-700">
                          Só neste navegador
                        </span>
                      )}
                    </td>
                    <td className="px-6 md:px-8 py-4">
                      <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-medium ${
                        r.type === 'empresarial' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {r.type === 'empresarial' ? 'Empresarial' : 'Franqueabilidade'}
                      </span>
                    </td>
                    <td className="px-6 md:px-8 py-4 text-gray-500 text-sm">
                      {r.date ? new Date(r.date.length === 10 ? `${r.date}T12:00:00` : r.date).toLocaleDateString('pt-BR') : '-'}
                    </td>
                    <td className="px-6 md:px-8 py-4">
                      <div className="flex justify-center">
                        <span className={`inline-flex items-center justify-center w-10 h-10 rounded-xl font-bold text-sm ${
                          r.score >= 80 ? 'bg-green-100 text-green-700' : 
                          r.score >= 60 ? 'bg-blue-100 text-blue-700' : 
                          r.score >= 30 ? 'bg-yellow-100 text-yellow-700' : 
                          'bg-red-100 text-red-700'
                        }`}>
                          {r.score}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 md:px-8 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <Link to={`/resultado/${r.id}`}>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Ver Resultado">
                            <ExternalLink className="w-4 h-4 text-gray-500 hover:text-[#1F4761]" />
                          </Button>
                        </Link>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0" 
                          onClick={() => handleDelete(r.id)}
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4 text-gray-400 hover:text-red-500" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
