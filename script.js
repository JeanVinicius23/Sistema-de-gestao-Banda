/* =====================================================================
   Painel do Administrador — Banda Marcial Falcão de Azevedo (3º CMPM/AM)
   Frontend (Vanilla JS) consuming Node.js API
   ===================================================================== */

const API_URL = 'https://sistema-de-gestao-cmfa.onrender.com/api';

/* ---------- Cliente HTTP Generico ---------- */
async function api(endpoint, options = {}) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const msg = data?.error || `Erro ${res.status}: Rota não encontrada no servidor.`;
    throw new Error(msg);
  }
  return data;
}

/* ---------- Estado ---------- */
const state = {
  alunos: [],
  instrumentos: [],
  abertos: [],
  historico: [],
  filtro: 'Todos',
  busca: '',
  usuarioLogado: null,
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

async function executar(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    console.error(e);
    toast(e.message || 'Erro inesperado', true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Carregar Dados ---------- */
async function carregarTudo() {
  const dados = await api('/dashboard');
  state.alunos = dados.alunos;
  state.instrumentos = dados.instrumentos;
  state.abertos = dados.abertos;
  state.historico = dados.historico;
  renderTudo();
}

async function recarregar() {
  try {
    await carregarTudo();
  } catch (e) {
    toast('Falha ao carregar dados: ' + e.message, true);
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

/* ---------- Funções de Data com Fuso de Manaus ---------- */
// Converte a data para YYYY-MM-DD no fuso de Manaus (compatível com o <input type="date">)
function dataManausISO(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Manaus' });
}

/* ---------- Renderização do Histórico ---------- */
function renderHistorico() {
  const inputData = $('#filtroDataHistorico');
  const dataFiltro = inputData ? inputData.value : '';

  const historicoFiltrado = state.historico.filter((r) => {
    if (!dataFiltro) return true;
    return dataManausISO(r.data_retirada) === dataFiltro;
  });

  if (!historicoFiltrado.length) {
    $('#tblHistorico').innerHTML =
      '<thead><tr><th>Aluno</th><th>Instrumento</th><th>Hora Retirada</th><th>Hora Devolução</th><th>Obs.</th><th style="text-align: right;">Ações</th></tr></thead>' +
      '<tbody><tr><td class="empty" colspan="6">Nenhuma movimentação encontrada para esta data.</td></tr></tbody>';
    return;
  }

  let html = '<thead><tr><th>Aluno</th><th>Instrumento</th><th>Hora Retirada</th><th>Hora Devolução</th><th>Obs.</th><th style="text-align: right;">Ações</th></tr></thead><tbody>';
  let ultimaData = '';

  historicoFiltrado.forEach((r) => {
    const dateRetirada = new Date(r.data_retirada);
    const dataFormatada = dateRetirada.toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' });
    const horaRetirada = dateRetirada.toLocaleTimeString('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit' });

    // Faixa divisória de data
    if (dataFormatada !== ultimaData) {
      ultimaData = dataFormatada;
      html += `<tr class="date-group-row">
        <td colspan="6" style="background-color: #f1f5f9; font-weight: 700; color: #1e293b; padding: 10px 14px; border-top: 2px solid #cbd5e1; border-bottom: 1px solid #e2e8f0;">
          📅 ${dataFormatada}
        </td>
      </tr>`;
    }

    // Formatação simétrica da Devolução
    let horaDevolucao = '<span class="badge emp">Em uso</span>';
    if (r.data_devolucao) {
      const dateDevolucao = new Date(r.data_devolucao);
      const dataDevFormatada = dateDevolucao.toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' });
      const timeDev = dateDevolucao.toLocaleTimeString('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit' });

      // Se a devolução foi no mesmo dia, exibe apenas a hora em negrito (ex: 12:36). Se foi noutro dia, exibe data e hora.
      if (dataDevFormatada === dataFormatada) {
        horaDevolucao = `<strong>${timeDev}</strong>`;
      } else {
        horaDevolucao = `<strong>${dataDevFormatada}, ${timeDev}</strong>`;
      }
    }

    html += `<tr>
      <td>${esc(r.alunos?.nome)}</td>
      <td>${esc(r.instrumentos?.nome)}</td>
      <td><strong>${horaRetirada}</strong></td>
      <td>${horaDevolucao}</td>
      <td class="muted small">${esc(r.observacao || '')}</td>
      <td style="text-align: right;">
        <button class="btn danger sm" data-action="excluir-historico" data-id="${r.id}" title="Excluir movimentação">🗑️ Excluir</button>
      </td>
    </tr>`;
  });

  html += '</tbody>';
  $('#tblHistorico').innerHTML = html;
};



/* ---------- Event Listener do Filtro por Data ---------- */
$('#filtroDataHistorico')?.addEventListener('change', () => {
  renderHistorico();
});
$('#filtroDataHistorico')?.addEventListener('input', () => {
  renderHistorico();
});

/* ---------- Event Listener para Excluir Registro (com Confirmação) ---------- */
$('#tblHistorico').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="excluir-historico"]');
  if (!btn) return;

  const id = Number(btn.dataset.id);
  const registro = state.historico.find((r) => r.id === id);
  
  const alunoNome = registro?.alunos?.nome || 'Aluno não informado';
  const instrNome = registro?.instrumentos?.nome || 'Instrumento não informado';

  // Modal de confirmação do navegador
  const confirmou = confirm(
    `⚠️ ATENÇÃO: Deseja realmente excluir este registro?\n\n` +
    `• Aluno: ${alunoNome}\n` +
    `• Instrumento: ${instrNome}\n\n` +
    `Esta ação não poderá ser desfeita.`
  );

  if (confirmou) {
    executar(btn, async () => {
      await api(`/movimentacoes/${id}`, { method: 'DELETE' });
      toast('Registro de movimentação excluído com sucesso.');
      await recarregar();
    });
  }
});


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

/* ---------- Ações de Alunos ---------- */
$('#tblAlunos').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const aluno = state.alunos.find((a) => a.id === id);
  if (!aluno) return;

  if (btn.dataset.action === 'excluir-aluno') {
    if (confirm(`Tem certeza que deseja excluir o aluno "${aluno.nome}"?`)) {
      executar(btn, async () => {
        await api(`/alunos/${id}`, { method: 'DELETE' });
        toast('Aluno excluído com sucesso.');
        await recarregar();
      });
    }
  }

  if (btn.dataset.action === 'editar-aluno') {
    alunoEmEdicao = aluno;
    $('#editAlunoNome').value = aluno.nome;
    $('#editAlunoMatricula').value = aluno.matricula || '';
    $('#editAlunoTurma').value = aluno.turma || '';
    $('#dlgEditAluno').showModal();
  }
});

$('#formEditAluno').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!alunoEmEdicao) return;
  executar($('button[type=submit]', e.target), async () => {
    await api(`/alunos/${alunoEmEdicao.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        nome: $('#editAlunoNome').value.trim(),
        matricula: $('#editAlunoMatricula').value.trim() || null,
        turma: $('#editAlunoTurma').value.trim() || null,
      }),
    });
    $('#dlgEditAluno').close();
    toast('Dados do aluno atualizados!');
    alunoEmEdicao = null;
    await recarregar();
  });
});

$('#formAluno').addEventListener('submit', (e) => {
  e.preventDefault();
  executar($('button[type=submit]', e.target), async () => {
    await api('/alunos', {
      method: 'POST',
      body: JSON.stringify({
        nome: $('#alunoNome').value.trim(),
        matricula: $('#alunoMatricula').value.trim() || null,
        turma: $('#alunoTurma').value.trim() || null,
      }),
    });
    toast('Aluno cadastrado com sucesso!');
    $('#formAluno').reset();
    await recarregar();
  });
});

/* ---------- Instrumentos ---------- */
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

  if (btn.dataset.action === 'excluir-instr') {
    if (instr.status === 'Emprestado') return toast('Devolva o instrumento antes de excluir.', true);
    if (confirm(`Excluir "${instr.nome}"?`)) {
      executar(btn, async () => {
        await api(`/instrumentos/${id}`, { method: 'DELETE' });
        toast('Instrumento excluído.');
        await recarregar();
      });
    }
  }

  if (btn.dataset.action === 'editar-instr') {
    instrEmEdicao = instr;
    $('#instrNome').value = instr.nome;
    $('#instrSerie').value = instr.numero_serie || '';
    $('#instrNaipe').value = instr.naipe;
    $('#dlgInstr h3').textContent = 'Editar Instrumento';
    $('#dlgInstr').showModal();
  }

  if (btn.dataset.action === 'manutencao') {
    instrEmManutencao = instr;
    $('#manutInfo').textContent = `${instr.nome}${instr.numero_serie ? ' — nº ' + instr.numero_serie : ''}`;
    $('#formManut').reset();
    $('#dlgManut').showModal();
  }

  if (btn.dataset.action === 'liberar') {
    executar(btn, async () => {
      await api(`/instrumentos/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Disponível' }),
      });
      toast('Instrumento disponível novamente.');
      await recarregar();
    });
  }
});

$('#formManut').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!instrEmManutencao) return;
  const problema = $('#manutDesc').value.trim();
  executar($('button[type=submit]', e.target), async () => {
    await api(`/instrumentos/${instrEmManutencao.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Em Manutenção', problema }),
    });
    $('#dlgManut').close();
    toast('Instrumento em manutenção.');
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
    const payload = {
      nome: $('#instrNome').value.trim(),
      numero_serie: $('#instrSerie').value.trim() || null,
      naipe: $('#instrNaipe').value,
    };
    if (instrEmEdicao) {
      await api(`/instrumentos/${instrEmEdicao.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      toast('Instrumento atualizado.');
    } else {
      await api('/instrumentos', { method: 'POST', body: JSON.stringify(payload) });
      toast('Instrumento cadastrado.');
    }
    $('#dlgInstr').close();
    instrEmEdicao = null;
    await recarregar();
  });
});

/* ---------- Retirada / Devolução ---------- */
$('#formRetirada').addEventListener('submit', (e) => {
  e.preventDefault();
  const aluno = Number($('#selAluno').value);
  const instr = Number($('#selInstrumento').value);
  if (!aluno || !instr) return toast('Selecione o aluno e o instrumento.', true);
  executar($('button[type=submit]', e.target), async () => {
    await api('/movimentacoes/retirada', {
      method: 'POST',
      body: JSON.stringify({ aluno_id: aluno, instrumento_id: instr }),
    });
    toast('Retirada registrada.');
    e.target.reset();
    await recarregar();
  });
});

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
    await api('/movimentacoes/devolucao', {
      method: 'POST',
      body: JSON.stringify({ registro_id: registroEmDevolucao.id, defeito }),
    });
    $('#dlgDevolver').close();
    toast(defeito ? 'Devolução registrada (com defeito).' : 'Devolução registrada.');
    registroEmDevolucao = null;
    await recarregar();
  });
});

/* ---------- Autenticação & Navegação ---------- */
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

function mostrarLogin() {
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
}
/* ---------- Login e Transição ---------- */
$('#loginForm')?.addEventListener('submit', (e) => {
  e.preventDefault();

  executar($('button[type=submit]', e.target), async () => {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: $('#loginEmail').value.trim(),
        password: $('#loginSenha').value,
      }),
    });

    state.usuarioLogado = data.user;
    $('#loginSenha').value = '';
    await mostrarApp(data.user);
  });
});

async function mostrarApp(user) {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#userEmail').textContent = user.email;
  irPara(viewDoHash());
  await recarregar();
}