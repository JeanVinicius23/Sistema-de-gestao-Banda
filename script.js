/* =====================================================================
  Painel do Administrador — Banda Marcial Falcão de Azevedo (3º CMPM/AM)
  Vanilla JS + Supabase (conexão direta via SDK)
   ===================================================================== */

// >>> Preencha com os dados do seu projeto (Project Settings > API) <<<
const SUPABASE_URL = 'https://sxzanianwhjwvdasrgko.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4emFuaWFud2hqd3ZkYXNyZ2tvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MTM2NzAsImV4cCI6MjEwNzk4OTY3MH0.MoHiG7TNnpvnToT7QfReuHWtdFV0j9mdaOO3vzMqwaA';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------- Estado ---------- */
const state = {
  alunos: [],
  instrumentos: [],
  abertos: [],     // registros sem devolução
  historico: [],   // últimas movimentações
  filtro: 'Todos',
  busca: '',
};

const FILTROS = ['Todos', 'Metais', 'Madeiras', 'Percussão', 'Acessórios', 'Manutenção'];
const TITULOS = {
  resumo: 'Visão geral',
  emprestimos: 'Retirada / Devolução',
  catalogo: 'Catálogo de instrumentos',
  alunos: 'Alunos',
};
const ICONES = { Metais: '🎺', Madeiras: '🎷', 'Percussão': '🥁', Acessórios: '🎒' };

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtData = (iso) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Manaus', dateStyle: 'short', timeStyle: 'short' })
    : '—';

function tempoDecorrido(iso) {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

function toast(msg, erro = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (erro ? ' err' : '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), erro ? 6000 : 3500);
}

function mensagemErro(error) {
  if (!error) return 'Erro desconhecido';
  if (error.code === '23505') return 'Já existe um registro com esse valor único (matrícula ou nº de série).';
  return error.message || 'Erro inesperado';
}

/** Executa uma ação assíncrona desabilitando o botão e tratando erros. */
async function executar(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    console.error(e);
    toast(mensagemErro(e), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/** Lança o erro do Supabase, se houver, e devolve os dados. */
function ok({ data, error }) {
  if (error) throw error;
  return data;
}

/* ---------- Dados ---------- */
async function carregarTudo() {
  const [alunos, instrumentos, abertos, historico] = await Promise.all([
    sb.from('alunos').select('*').order('nome'),
    sb.from('instrumentos').select('*').order('nome'),
    sb
      .from('registros_ensaio')
      .select('id, data_retirada, aluno_id, alunos(nome, matricula), instrumentos(nome, numero_serie, naipe)')
      .is('data_devolucao', null)
      .order('data_retirada', { ascending: false }),
    sb
      .from('registros_ensaio')
      .select('id, data_retirada, data_devolucao, observacao, alunos(nome), instrumentos(nome)')
      .order('created_at', { ascending: false })
      .limit(12),
  ]);
  state.alunos = ok(alunos);
  state.instrumentos = ok(instrumentos);
  state.abertos = ok(abertos);
  state.historico = ok(historico);
  renderTudo();
}

async function recarregar() {
  try {
    await carregarTudo();
  } catch (e) {
    console.error(e);
    toast('Falha ao carregar dados: ' + mensagemErro(e), true);
  }
}

/* ---------- Renderização ---------- */
function renderTudo() {
  renderStats();
  renderHistorico();
  renderSelects();
  renderAbertos();
  renderChips();
  renderCatalogo();
  renderAlunos();
}

function renderStats() {
  const i = state.instrumentos;
  const cont = (s) => i.filter((x) => x.status === s).length;
  const cards = [
    ['Total no acervo', i.length, ''],
    ['Disponíveis', cont('Disponível'), 'ok'],
    ['Emprestados', cont('Emprestado'), ''],
    ['Em manutenção', cont('Em Manutenção'), 'bad'],
  ];
  $('#stats').innerHTML = cards
    .map(([l, n, c]) => `<div class="stat ${c}"><div class="n">${n}</div><div class="l">${l}</div></div>`)
    .join('');
}

function renderHistorico() {
  const linhas = state.historico.map((r) => {
    const devolvido = !!r.data_devolucao;
    return `<tr>
      <td>${esc(r.alunos?.nome)}</td>
      <td>${esc(r.instrumentos?.nome)}</td>
      <td>${fmtData(r.data_retirada)}</td>
      <td>${devolvido ? fmtData(r.data_devolucao) : '<span class="badge emp">Em uso</span>'}</td>
      <td class="muted small">${esc(r.observacao || '')}</td>
    </tr>`;
  });
  $('#tblHistorico').innerHTML =
    '<thead><tr><th>Aluno</th><th>Instrumento</th><th>Retirada</th><th>Devolução</th><th>Obs.</th></tr></thead><tbody>' +
    (linhas.join('') || '<tr><td class="empty" colspan="5">Nenhuma movimentação registrada.</td></tr>') +
    '</tbody>';
}

function renderSelects() {
  const selA = $('#selAluno');
  const selI = $('#selInstrumento');
  const valA = selA.value;
  const valI = selI.value;
  selA.innerHTML =
    '<option value="">Selecione o aluno…</option>' +
    state.alunos.map((a) => `<option value="${a.id}">${esc(a.nome)}${a.matricula ? ' — ' + esc(a.matricula) : ''}</option>`).join('');
  const disp = state.instrumentos.filter((x) => x.status === 'Disponível');
  selI.innerHTML =
    '<option value="">Selecione o instrumento…</option>' +
    disp.map((x) => `<option value="${x.id}">${esc(x.nome)}${x.numero_serie ? ' — nº ' + esc(x.numero_serie) : ''} (${esc(x.naipe)})</option>`).join('');
  if ([...selA.options].some((o) => o.value === valA)) selA.value = valA;
  if ([...selI.options].some((o) => o.value === valI)) selI.value = valI;
}

function renderAbertos() {
  $('#countAbertos').textContent = state.abertos.length;
  const linhas = state.abertos.map(
    (r) => `<tr>
      <td>${esc(r.alunos?.nome)}<div class="muted small">${esc(r.alunos?.matricula || '')}</div></td>
      <td>${esc(r.instrumentos?.nome)}<div class="muted small">${r.instrumentos?.numero_serie ? 'nº ' + esc(r.instrumentos.numero_serie) : ''}</div></td>
      <td>${fmtData(r.data_retirada)}</td>
      <td>${tempoDecorrido(r.data_retirada)}</td>
      <td><button class="btn ok sm" data-action="devolver" data-id="${r.id}">Devolver</button></td>
    </tr>`
  );
  $('#tblAbertos').innerHTML =
    '<thead><tr><th>Aluno</th><th>Instrumento</th><th>Retirada</th><th>Tempo</th><th></th></tr></thead><tbody>' +
    (linhas.join('') || '<tr><td class="empty" colspan="5">Nenhum instrumento emprestado no momento.</td></tr>') +
    '</tbody>';
}

function renderChips() {
  $('#chips').innerHTML = FILTROS.map((f) => {
    const label = f === 'Manutenção' ? '⚠ Manutenção / Com problema' : f;
    const cls = ['chip', f === 'Manutenção' ? 'warn' : '', state.filtro === f ? 'active' : ''].join(' ');
    return `<button type="button" class="${cls}" data-filtro="${f}">${label}</button>`;
  }).join('');
}

function instrumentosFiltrados() {
  const termo = state.busca.trim().toLowerCase();
  return state.instrumentos.filter((x) => {
    if (state.filtro === 'Manutenção' && x.status !== 'Em Manutenção') return false;
    if (!['Todos', 'Manutenção'].includes(state.filtro) && x.naipe !== state.filtro) return false;
    if (termo && !(`${x.nome} ${x.numero_serie || ''}`.toLowerCase().includes(termo))) return false;
    return true;
  });
}
let instrEmEdicao = null;

function renderCatalogo() {
  const lista = instrumentosFiltrados();
  if (!lista.length) {
    $('#gridInstr').innerHTML = '<div class="empty-block">Nenhum instrumento encontrado com esses filtros.</div>';
    return;
  }
  $('#gridInstr').innerHTML = lista
    .map((x) => {
      const cls = x.status === 'Emprestado' ? 'Emprestado' : x.status === 'Em Manutenção' ? 'Manut' : '';
      const badge =
        x.status === 'Disponível'
          ? '<span class="badge disp">Disponível</span>'
          : x.status === 'Emprestado'
          ? '<span class="badge emp">Emprestado</span>'
          : '<span class="badge man">Em Manutenção</span>';
      
      let acao = '';
      if (x.status === 'Disponível')
        acao = `<button class="btn ghost sm" data-action="manutencao" data-id="${x.id}">Reportar defeito</button>`;
      else if (x.status === 'Em Manutenção')
        acao = `<button class="btn ok sm" data-action="liberar" data-id="${x.id}">Marcar como disponível</button>`;
      else acao = '<span class="muted small">Devolva para alterar o status.</span>';

      return `<article class="icard ${cls}">
        <div class="top"><h4>${ICONES[x.naipe] || ''} ${esc(x.nome)}</h4>${badge}</div>
        <div class="meta">${esc(x.naipe)} · ${x.numero_serie ? 'nº ' + esc(x.numero_serie) : 'sem nº de série'}</div>
        ${x.status === 'Em Manutenção' && x.problema ? `<div class="problema"><strong>Problema:</strong> ${esc(x.problema)}</div>` : ''}
        <div class="actions">
          ${acao}
          <button class="btn ghost sm" data-action="editar-instr" data-id="${x.id}" title="Editar">✏️</button>
          <button class="btn danger sm" data-action="excluir-instr" data-id="${x.id}" title="Excluir">🗑️</button>
        </div>
      </article>`;
    })
    .join('');
}
let alunoEmEdicao = null;

function renderAlunos() {
  $('#countAlunos').textContent = state.alunos.length;
  
  const linhas = state.alunos.map(
    (a) => `<tr>
      <td>${esc(a.nome)}</td>
      <td>${esc(a.matricula || '—')}</td>
      <td>${esc(a.turma || '—')}</td>
      <td style="text-align: right;">
        <button class="btn ghost sm" data-action="editar-aluno" data-id="${a.id}">✏️ Editar</button>
        <button class="btn danger sm" data-action="excluir-aluno" data-id="${a.id}">🗑️ Excluir</button>
      </td>
    </tr>`
  );
  
  $('#tblAlunos').innerHTML =
    '<thead><tr><th>NOME</th><th>MATRÍCULA</th><th>SÉRIE / TURMA</th><th style="text-align: right;">AÇÕES</th></tr></thead><tbody>' +
    (linhas.join('') || '<tr><td class="empty" colspan="4">Nenhum aluno cadastrado.</td></tr>') +
    '</tbody>';
}
// Eventos de clique nas ações dos alunos (Editar e Excluir)
$('#tblAlunos').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  
  const id = Number(btn.dataset.id);
  const aluno = state.alunos.find((a) => a.id === id);
  if (!aluno) return;

  // EXCLUIR ALUNO
  if (btn.dataset.action === 'excluir-aluno') {
    if (confirm(`Tem certeza que deseja excluir o aluno "${aluno.nome}"?`)) {
      executar(btn, async () => {
        ok(await sb.from('alunos').delete().eq('id', id));
        toast('Aluno excluído com sucesso.');
        await recarregar();
      });
    }
  }

  // ABRIR MODAL PARA EDITAR ALUNO
  if (btn.dataset.action === 'editar-aluno') {
    alunoEmEdicao = aluno;
    $('#editAlunoNome').value = aluno.nome;
    $('#editAlunoMatricula').value = aluno.matricula || '';
    $('#editAlunoTurma').value = aluno.turma || '';
    $('#dlgEditAluno').showModal();
  }
});

// Submissão do formulário de Edição de Aluno
// Submissão do formulário de Edição de Aluno
$('#formEditAluno').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!alunoEmEdicao) return;

  executar($('button[type=submit]', e.target), async () => {
    ok(
      await sb
        .from('alunos')
        .update({
          nome: $('#editAlunoNome').value.trim(),
          matricula: $('#editAlunoMatricula').value.trim() || null,
          turma: $('#editAlunoTurma').value.trim() || null, // <-- Adicione esta linha
        })
        .eq('id', alunoEmEdicao.id)
    );

    $('#dlgEditAluno').close();
    toast('Dados do aluno atualizados!');
    alunoEmEdicao = null;
    await recarregar();
  });
});
/* ---------- Navegação ---------- */
function irPara(view) {
  if (!TITULOS[view]) view = 'resumo';
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
  $('#pageTitle').textContent = TITULOS[view];
  fecharMenu();
}
const viewDoHash = () => location.hash.replace('#', '') || 'resumo';
window.addEventListener('hashchange', () => irPara(viewDoHash()));

const abrirMenu = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); };
const fecharMenu = () => { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); };
$('#btnMenu').addEventListener('click', abrirMenu);
$('#scrim').addEventListener('click', fecharMenu);

/* ---------- Autenticação ---------- */
function mostrarLogin() {
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
}

async function mostrarApp(session) {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#userEmail').textContent = session.user.email;
  irPara(viewDoHash());
  await recarregar();
}

$('#loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  executar($('button[type=submit]', e.target), async () => {
    const { error } = await sb.auth.signInWithPassword({
      email: $('#loginEmail').value.trim(),
      password: $('#loginSenha').value,
    });
    if (error) throw new Error('E-mail ou senha inválidos.');
    $('#loginSenha').value = '';
  });
});

$('#btnSair').addEventListener('click', () => sb.auth.signOut());

sb.auth.onAuthStateChange((_evento, session) => {
  if (session) mostrarApp(session);
  else mostrarLogin();
});

/* ---------- Diálogos ---------- */
$$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- Retirada ---------- */
$('#formRetirada').addEventListener('submit', (e) => {
  e.preventDefault();
  const aluno = Number($('#selAluno').value);
  const instr = Number($('#selInstrumento').value);
  if (!aluno || !instr) return toast('Selecione o aluno e o instrumento.', true);
  executar($('button[type=submit]', e.target), async () => {
    ok(await sb.rpc('registrar_retirada', { p_aluno_id: aluno, p_instrumento_id: instr }));
    toast('Retirada registrada.');
    e.target.reset();
    await recarregar();
  });
});

/* ---------- Devolução ---------- */
let registroEmDevolucao = null;

$('#devolverDefeito').addEventListener('change', (e) => {
  $('#devolverDescWrap').classList.toggle('hidden', !e.target.checked);
  $('#devolverDesc').required = e.target.checked;
});

$('#tblAbertos').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="devolver"]');
  if (!btn) return;
  registroEmDevolucao = state.abertos.find((r) => r.id === Number(btn.dataset.id));
  if (!registroEmDevolucao) return;
  $('#devolverInfo').textContent = `${registroEmDevolucao.instrumentos?.nome} — ${registroEmDevolucao.alunos?.nome}`;
  $('#formDevolver').reset();
  $('#devolverDescWrap').classList.add('hidden');
  $('#devolverDesc').required = false;
  $('#dlgDevolver').showModal();
});

$('#formDevolver').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!registroEmDevolucao) return;
  const defeito = $('#devolverDefeito').checked ? $('#devolverDesc').value.trim() : null;
  executar($('button[type=submit]', e.target), async () => {
    ok(await sb.rpc('registrar_devolucao', { p_registro_id: registroEmDevolucao.id, p_defeito: defeito }));
    $('#dlgDevolver').close();
    toast(defeito ? 'Devolução registrada. Instrumento enviado para manutenção.' : 'Devolução registrada.');
    registroEmDevolucao = null;
    await recarregar();
  });
});

/* ---------- Catálogo ---------- */
$('#chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-filtro]');
  if (!chip) return;
  state.filtro = chip.dataset.filtro;
  renderChips();
  renderCatalogo();
});

$('#busca').addEventListener('input', (e) => {
  state.busca = e.target.value;
  renderCatalogo();
});

let instrEmManutencao = null;

$('#gridInstr').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const id = Number(btn.dataset.id);
  const instr = state.instrumentos.find((x) => x.id === id);
  if (!instr) return;

  // EXCLUIR INSTRUMENTO
  if (btn.dataset.action === 'excluir-instr') {
    if (instr.status === 'Emprestado') {
      return toast('Não é possível excluir um instrumento que está emprestado no momento. Registre a devolução primeiro.', true);
    }
    if (confirm(`Tem certeza que deseja excluir o instrumento "${instr.nome}"?`)) {
      executar(btn, async () => {
        ok(await sb.from('instrumentos').delete().eq('id', id));
        toast('Instrumento excluído com sucesso.');
        await recarregar();
      });
    }
  }

  // EDITAR INSTRUMENTO (Preenche o modal de instrumento já existente)
  if (btn.dataset.action === 'editar-instr') {
    instrEmEdicao = instr;
    $('#instrNome').value = instr.nome;
    $('#instrSerie').value = instr.numero_serie || '';
    $('#instrNaipe').value = instr.naipe;
    $('#dlgInstr h3').textContent = 'Editar Instrumento';
    $('#dlgInstr').showModal();
  }

  // ENVIAR PARA MANUTENÇÃO
  if (btn.dataset.action === 'manutencao') {
    instrEmManutencao = instr;
    $('#manutInfo').textContent = `${instr.nome}${instr.numero_serie ? ' — nº ' + instr.numero_serie : ''}`;
    $('#formManut').reset();
    $('#dlgManut').showModal();
  } 
  
  // MARCAR COMO DISPONÍVEL
  if (btn.dataset.action === 'liberar') {
    executar(btn, async () => {
      ok(
        await sb
          .from('instrumentos')
          .update({ status: 'Disponível', problema: null })
          .eq('id', instr.id)
          .eq('status', 'Em Manutenção')
          .select()
      );
      toast('Instrumento disponível novamente.');
      await recarregar();
    });
  }
});
$('#formManut').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!instrEmManutencao) return;
  const problema = $('#manutDesc').value.trim();
  if (!problema) return;
  executar($('button[type=submit]', e.target), async () => {
    const r = ok(
      await sb
        .from('instrumentos')
        .update({ status: 'Em Manutenção', problema })
        .eq('id', instrEmManutencao.id)
        .eq('status', 'Disponível') // só altera se continuar disponível
        .select()
    );
    if (!r.length) throw new Error('O status do instrumento mudou. Atualize a página e tente novamente.');
    $('#dlgManut').close();
    toast('Instrumento marcado como Em Manutenção.');
    instrEmManutencao = null;
    await recarregar();
  });
});

$('#btnNovoInstr').addEventListener('click', () => {
  instrEmEdicao = null;
  $('#formInstr').reset();
  $('#dlgInstr h3').textContent = 'Novo instrumento';
  $('#dlgInstr').showModal();
});

$('#formInstr').addEventListener('submit', (e) => {
  e.preventDefault();
  executar($('button[type=submit]', e.target), async () => {
    const dados = {
      nome: $('#instrNome').value.trim(),
      numero_serie: $('#instrSerie').value.trim() || null,
      naipe: $('#instrNaipe').value,
    };

    if (instrEmEdicao) {
      // Atualizar instrumento existente
      ok(await sb.from('instrumentos').update(dados).eq('id', instrEmEdicao.id));
      toast('Instrumento atualizado com sucesso.');
    } else {
      // Inserir novo instrumento
      ok(await sb.from('instrumentos').insert(dados));
      toast('Instrumento cadastrado.');
    }

    $('#dlgInstr').close();
    instrEmEdicao = null;
    await recarregar();
  });
});
/* ---------- Alunos ---------- */
$('#formAluno').addEventListener('submit', (e) => {
  e.preventDefault();
  executar($('button[type=submit]', e.target), async () => {
    const nome = $('#alunoNome').value.trim();
    const matricula = $('#alunoMatricula').value.trim() || null;
    const turma = $('#alunoTurma').value.trim() || null;

    ok(await sb.from('alunos').insert({ nome, matricula, turma }));
    toast('Aluno cadastrado com sucesso!');
    $('#formAluno').reset();
    await recarregar();
  });
});
/* ---------- Início ---------- */
(async function init() {
  if (SUPABASE_URL.includes('SEU-PROJETO')) {
    mostrarLogin();
    toast('Configure SUPABASE_URL e SUPABASE_ANON_KEY no início do app.js.', true);
  }
  // onAuthStateChange dispara com a sessão existente (ou sem ela) ao carregar.
})();