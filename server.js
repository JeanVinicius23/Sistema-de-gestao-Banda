import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';

// Define o __dirname para projetos que usam ES Modules (import)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Servir os ficheiros estáticos da interface (index.html, style.css, script.js, etc.)
app.use(express.static(__dirname));

// Rota principal para entregar o index.html no navegador
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Dados de conexão ao Supabase
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://sxzanianwhjwvdasrgko.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4emFuaWFud2hqd3ZkYXNyZ2tvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MTM2NzAsImV4cCI6MjEwNzk4OTY3MH0.MoHiG7TNnpvnToT7QfReuHWtdFV0j9mdaOO3vzMqwaA';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------- Autenticação ---------- */
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  res.json({ session: data.session, user: data.user });
});

/* ---------- Dashboard e Carregamento Geral ---------- */
app.get('/api/dashboard', async (req, res) => {
  try {
    const [alunos, instrumentos, abertos, historico] = await Promise.all([
      sb.from('alunos').select('*').order('nome'),
      sb.from('instrumentos').select('*').order('nome'),
      sb.from('registros_ensaio')
        .select('id, data_retirada, aluno_id, alunos(nome, matricula), instrumentos(nome, numero_serie, naipe)')
        .is('data_devolucao', null)
        .order('data_retirada', { ascending: false }),
      sb.from('registros_ensaio')
        .select('id, data_retirada, data_devolucao, observacao, alunos(nome), instrumentos(nome)')
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    if (alunos.error) throw alunos.error;
    if (instrumentos.error) throw instrumentos.error;
    if (abertos.error) throw abertos.error;
    if (historico.error) throw historico.error;

    res.json({
      alunos: alunos.data,
      instrumentos: instrumentos.data,
      abertos: abertos.data,
      historico: historico.data,
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Erro ao carregar dados' });
  }
});

/* ---------- Alunos ---------- */
app.post('/api/alunos', async (req, res) => {
  const { nome, matricula, turma } = req.body;
  const { data, error } = await sb.from('alunos').insert({ nome, matricula, turma }).select();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data[0]);
});

app.put('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;
  const { nome, matricula, turma } = req.body;
  const { data, error } = await sb.from('alunos').update({ nome, matricula, turma }).eq('id', id).select();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data[0]);
});

app.delete('/api/alunos/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await sb.from('alunos').delete().eq('id', id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Aluno excluído.' });
});

/* ---------- Instrumentos ---------- */
app.post('/api/instrumentos', async (req, res) => {
  const { nome, numero_serie, naipe } = req.body;
  const { data, error } = await sb.from('instrumentos').insert({ nome, numero_serie, naipe }).select();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data[0]);
});

app.put('/api/instrumentos/:id', async (req, res) => {
  const { id } = req.params;
  const { nome, numero_serie, naipe } = req.body;
  const { data, error } = await sb.from('instrumentos').update({ nome, numero_serie, naipe }).eq('id', id).select();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data[0]);
});

app.delete('/api/instrumentos/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await sb.from('instrumentos').delete().eq('id', id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Instrumento excluído.' });
});

app.patch('/api/instrumentos/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, problema } = req.body;
  
  const payload = status === 'Disponível' 
    ? { status: 'Disponível', problema: null } 
    : { status: 'Em Manutenção', problema };

  const { data, error } = await sb.from('instrumentos').update(payload).eq('id', id).select();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data[0]);
});

/* ---------- Movimentações ---------- */
app.post('/api/movimentacoes/retirada', async (req, res) => {
  const { aluno_id, instrumento_id } = req.body;
  const { data, error } = await sb.rpc('registrar_retirada', { p_aluno_id: aluno_id, p_instrumento_id: instrumento_id });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Retirada registrada.', data });
});

app.post('/api/movimentacoes/devolucao', async (req, res) => {
  const { registro_id, defeito } = req.body;
  const { data, error } = await sb.rpc('registrar_devolucao', { p_registro_id: registro_id, p_defeito: defeito || null });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Devolução registrada.', data });
});

// EXCLUIR MOVIMENTAÇÃO ()
app.delete('/api/movimentacoes/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await sb.from('registros_ensaio').delete().eq('id', id);

  if (error) return res.status(400).json({ error: error.message });
  res.json({ message: 'Movimentação excluída com sucesso.' });
});

/* ---------- INICIALIZAÇÃO DO SERVIDOR (Sempre no final) ---------- */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT} 🚀`);
});