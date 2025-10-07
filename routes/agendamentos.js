const express = require('express');
const { body, validationResult } = require('express-validator');
const moment = require('moment');
const Agendamento = require('../models/Agendamento');
const Cliente = require('../models/Cliente');
const Servico = require('../models/Servico');
const router = express.Router();

// Middleware para validação de erros
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Dados inválidos',
      errors: errors.array()
    });
  }
  next();
};

// Validações para agendamento
const agendamentoValidation = [
  body('cliente')
    .isMongoId()
    .withMessage('ID do cliente inválido'),
  body('servico')
    .isMongoId()
    .withMessage('ID do serviço inválido'),
  body('dataHora')
    .isISO8601()
    .withMessage('Data e hora inválidas')
    .custom((value) => {
      const dataAgendamento = new Date(value);
      const agora = new Date();
      if (dataAgendamento <= agora) {
        throw new Error('Data e hora devem ser futuras');
      }
      return true;
    }),
  body('observacoes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Observações devem ter no máximo 500 caracteres')
];

// GET /api/agendamentos - Listar agendamentos
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      data,
      cliente,
      servico
    } = req.query;
    
    const query = {};
    
    // Filtros
    if (status) {
      query.status = status;
    }
    
    if (data) {
      const inicioData = moment(data).startOf('day').toDate();
      const fimData = moment(data).endOf('day').toDate();
      query.dataHora = { $gte: inicioData, $lte: fimData };
    }
    
    if (cliente) {
      query.cliente = cliente;
    }
    
    if (servico) {
      query.servico = servico;
    }
    
    const agendamentos = await Agendamento.find(query)
      .sort({ dataHora: 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();
    
    const total = await Agendamento.countDocuments(query);
    
    res.json({
      success: true,
      data: agendamentos,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar agendamentos',
      error: error.message
    });
  }
});

// GET /api/agendamentos/hoje - Agendamentos de hoje
router.get('/hoje', async (req, res) => {
  try {
    const hoje = moment().startOf('day');
    const fimHoje = moment().endOf('day');
    
    const agendamentos = await Agendamento.find({
      dataHora: {
        $gte: hoje.toDate(),
        $lte: fimHoje.toDate()
      }
    }).sort({ dataHora: 1 });
    
    res.json({
      success: true,
      data: agendamentos
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar agendamentos de hoje',
      error: error.message
    });
  }
});

// GET /api/agendamentos/disponibilidade - Verificar disponibilidade
router.get('/disponibilidade', async (req, res) => {
  try {
    const { data, servicoId } = req.query;
    
    if (!data || !servicoId) {
      return res.status(400).json({
        success: false,
        message: 'Data e serviço são obrigatórios'
      });
    }
    
    // Buscar informações do serviço
    const servico = await Servico.findById(servicoId);
    if (!servico) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado'
      });
    }
    
    // Verificar se a data é válida (não é domingo e não é passada)
    // Configurar timezone brasileiro (UTC-3)
    const dataVerificacao = moment(data).utcOffset(-3);
    const hoje = moment().utcOffset(-3);
    

    
    if (dataVerificacao.day() === 0) {
      return res.json({
        success: true,
        data: [],
        message: 'Não funcionamos aos domingos'
      });
    }
    
    if (dataVerificacao.isBefore(hoje, 'day')) {
      return res.json({
        success: true,
        data: [],
        message: 'Data já passou'
      });
    }
    
    // Buscar horários disponíveis
    const horariosDisponiveis = await Agendamento.buscarHorariosDisponiveis(
      dataVerificacao.toDate(),
      servico.duracao
    );
    
    res.json({
      success: true,
      data: horariosDisponiveis
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao verificar disponibilidade',
      error: error.message
    });
  }
});

// GET /api/agendamentos/:id - Buscar agendamento por ID
router.get('/:id', async (req, res) => {
  try {
    const agendamento = await Agendamento.findById(req.params.id);
    
    if (!agendamento) {
      return res.status(404).json({
        success: false,
        message: 'Agendamento não encontrado'
      });
    }
    
    res.json({
      success: true,
      data: agendamento
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar agendamento',
      error: error.message
    });
  }
});

// POST /api/agendamentos - Criar novo agendamento
router.post('/', agendamentoValidation, handleValidationErrors, async (req, res) => {
  try {
    const { cliente, servico, dataHora, observacoes } = req.body;
    
    // Verificar se cliente existe
    const clienteExistente = await Cliente.findById(cliente);
    if (!clienteExistente) {
      return res.status(404).json({
        success: false,
        message: 'Cliente não encontrado'
      });
    }
    
    // Verificar se serviço existe e está ativo
    const servicoExistente = await Servico.findById(servico);
    if (!servicoExistente || !servicoExistente.ativo) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado ou inativo'
      });
    }
    
    // Criar agendamento
    const agendamento = new Agendamento({
      cliente,
      servico,
      dataHora: new Date(dataHora),
      preco: servicoExistente.precoAtual,
      duracao: servicoExistente.duracao,
      observacoes
    });
    
    await agendamento.save();
    
    // Atualizar contadores
    await Promise.all([
      Cliente.findByIdAndUpdate(cliente, {
        $inc: { totalAgendamentos: 1 },
        ultimoAgendamento: new Date()
      }),
      servicoExistente.incrementarAgendamentos()
    ]);
    
    // Buscar agendamento completo para retorno
    const agendamentoCompleto = await Agendamento.findById(agendamento._id);
    
    res.status(201).json({
      success: true,
      message: 'Agendamento criado com sucesso',
      data: agendamentoCompleto
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao criar agendamento',
      error: error.message
    });
  }
});

// PATCH /api/agendamentos/:id/status - Atualizar status do agendamento
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, observacoesInternas, motivoCancelamento } = req.body;
    
    const statusValidos = ['pendente', 'confirmado', 'em_andamento', 'concluido', 'cancelado', 'nao_compareceu'];
    if (!statusValidos.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status inválido'
      });
    }
    
    const updateData = { status };
    
    if (observacoesInternas) {
      updateData.observacoesInternas = observacoesInternas;
    }
    
    if (status === 'confirmado') {
      updateData.dataConfirmacao = new Date();
    }
    
    if (status === 'cancelado') {
      updateData.dataCancelamento = new Date();
      if (motivoCancelamento) {
        updateData.motivoCancelamento = motivoCancelamento;
      }
    }
    
    const agendamento = await Agendamento.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!agendamento) {
      return res.status(404).json({
        success: false,
        message: 'Agendamento não encontrado'
      });
    }
    
    res.json({
      success: true,
      message: 'Status atualizado com sucesso',
      data: agendamento
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao atualizar status',
      error: error.message
    });
  }
});

// POST /api/agendamentos/criar-completo - Criar agendamento com cliente novo
router.post('/criar-completo', async (req, res) => {
  try {
    const {
      nomeCliente,
      telefoneCliente,
      emailCliente,
      servicoId,
      dataHora,
      observacoes
    } = req.body;
    
    // Validações básicas
    if (!nomeCliente || !telefoneCliente || !servicoId || !dataHora) {
      return res.status(400).json({
        success: false,
        message: 'Nome, telefone, serviço e data/hora são obrigatórios'
      });
    }
    
    // Verificar se serviço existe
    const servico = await Servico.findById(servicoId);
    if (!servico || !servico.ativo) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado ou inativo'
      });
    }
    
    // Verificar disponibilidade do horário
    const disponivel = await Agendamento.verificarDisponibilidade(
      new Date(dataHora),
      servico.duracao
    );
    
    if (!disponivel) {
      return res.status(409).json({
        success: false,
        message: 'Horário não disponível. Por favor, escolha outro horário.'
      });
    }
    
    // Buscar ou criar cliente
    const telefoneLimpo = telefoneCliente.replace(/\D/g, '');
    let cliente = await Cliente.findOne({ telefone: telefoneLimpo });
    
    if (!cliente) {
      cliente = new Cliente({
        nome: nomeCliente,
        telefone: telefoneLimpo,
        email: emailCliente
      });
      await cliente.save();
    }
    
    // Criar agendamento
    const agendamento = new Agendamento({
      cliente: cliente._id,
      servico: servicoId,
      dataHora: new Date(dataHora),
      preco: servico.precoAtual,
      duracao: servico.duracao,
      observacoes
    });
    
    await agendamento.save();
    
    // Atualizar contadores
    await Promise.all([
      Cliente.findByIdAndUpdate(cliente._id, {
        $inc: { totalAgendamentos: 1 },
        ultimoAgendamento: new Date()
      }),
      servico.incrementarAgendamentos()
    ]);
    
    // Buscar agendamento completo
    const agendamentoCompleto = await Agendamento.findById(agendamento._id);
    
    res.status(201).json({
      success: true,
      message: 'Agendamento criado com sucesso',
      data: {
        agendamento: agendamentoCompleto,
        cliente: cliente,
        clienteNovo: !cliente.totalAgendamentos
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao criar agendamento',
      error: error.message
    });
  }
});

module.exports = router;