const express = require('express');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const moment = require('moment');
const Admin = require('../models/Admin');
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

// Middleware de autenticação
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token de acesso requerido'
      });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const admin = await Admin.findById(decoded.id).select('-senha');
    
    if (!admin || !admin.ativo) {
      return res.status(401).json({
        success: false,
        message: 'Token inválido ou usuário inativo'
      });
    }
    
    req.admin = admin;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: 'Token inválido',
      error: error.message
    });
  }
};

// Validações para login
const loginValidation = [
  body('email')
    .isEmail()
    .withMessage('Email inválido'),
  body('senha')
    .isLength({ min: 6 })
    .withMessage('Senha deve ter pelo menos 6 caracteres')
];

// POST /api/admin/login - Login do administrador
router.post('/login', loginValidation, handleValidationErrors, async (req, res) => {
  try {
    const { email, senha } = req.body;
    
    // Buscar admin com senha
    const admin = await Admin.findOne({ email }).select('+senha');
    
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Credenciais inválidas'
      });
    }
    
    // Verificar se está bloqueado
    if (admin.estaBloqueado) {
      return res.status(423).json({
        success: false,
        message: 'Conta temporariamente bloqueada. Tente novamente mais tarde.'
      });
    }
    
    // Verificar senha
    const senhaValida = await admin.verificarSenha(senha);
    
    if (!senhaValida) {
      await admin.registrarTentativaLogin(false);
      return res.status(401).json({
        success: false,
        message: 'Credenciais inválidas'
      });
    }
    
    // Login bem-sucedido
    await admin.registrarTentativaLogin(true);
    
    // Gerar token JWT
    const token = jwt.sign(
      { id: admin._id, email: admin.email, role: admin.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    
    res.json({
      success: true,
      message: 'Login realizado com sucesso',
      data: {
        token,
        admin: {
          id: admin._id,
          nome: admin.nome,
          email: admin.email,
          role: admin.role
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro no login',
      error: error.message
    });
  }
});

// GET /api/admin/me - Dados do admin logado
router.get('/me', authMiddleware, async (req, res) => {
  res.json({
    success: true,
    data: req.admin
  });
});

// GET /api/admin/dashboard - Dados do dashboard
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const hoje = moment().startOf('day');
    const fimHoje = moment().endOf('day');
    const inicioMes = moment().startOf('month');
    const fimMes = moment().endOf('month');
    
    // Estatísticas do dia
    const agendamentosHoje = await Agendamento.countDocuments({
      dataHora: { $gte: hoje.toDate(), $lte: fimHoje.toDate() }
    });
    
    const agendamentosConfirmadosHoje = await Agendamento.countDocuments({
      dataHora: { $gte: hoje.toDate(), $lte: fimHoje.toDate() },
      status: 'confirmado'
    });
    
    const agendamentosPendentesHoje = await Agendamento.countDocuments({
      dataHora: { $gte: hoje.toDate(), $lte: fimHoje.toDate() },
      status: 'pendente'
    });
    
    // Estatísticas do mês
    const agendamentosMes = await Agendamento.countDocuments({
      dataHora: { $gte: inicioMes.toDate(), $lte: fimMes.toDate() }
    });
    
    const receitaMes = await Agendamento.aggregate([
      {
        $match: {
          dataHora: { $gte: inicioMes.toDate(), $lte: fimMes.toDate() },
          status: { $in: ['concluido'] }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$preco' }
        }
      }
    ]);
    
    // Clientes totais
    const totalClientes = await Cliente.countDocuments({ ativo: true });
    
    // Serviços mais populares
    const servicosPopulares = await Agendamento.aggregate([
      {
        $match: {
          dataHora: { $gte: inicioMes.toDate(), $lte: fimMes.toDate() }
        }
      },
      {
        $group: {
          _id: '$servico',
          total: { $sum: 1 },
          receita: { $sum: '$preco' }
        }
      },
      {
        $lookup: {
          from: 'servicos',
          localField: '_id',
          foreignField: '_id',
          as: 'servico'
        }
      },
      {
        $unwind: '$servico'
      },
      {
        $sort: { total: -1 }
      },
      {
        $limit: 5
      }
    ]);
    
    // Próximos agendamentos
    const proximosAgendamentos = await Agendamento.find({
      dataHora: { $gte: new Date() },
      status: { $in: ['pendente', 'confirmado'] }
    })
    .sort({ dataHora: 1 })
    .limit(10);
    
    res.json({
      success: true,
      data: {
        hoje: {
          agendamentos: agendamentosHoje,
          confirmados: agendamentosConfirmadosHoje,
          pendentes: agendamentosPendentesHoje
        },
        mes: {
          agendamentos: agendamentosMes,
          receita: receitaMes[0]?.total || 0
        },
        totais: {
          clientes: totalClientes
        },
        servicosPopulares,
        proximosAgendamentos
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar dados do dashboard',
      error: error.message
    });
  }
});

// GET /api/admin/agendamentos - Listar agendamentos (admin)
router.get('/agendamentos', authMiddleware, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      data,
      periodo = 'todos'
    } = req.query;
    
    const query = {};
    
    // Filtro por status
    if (status && status !== 'todos') {
      query.status = status;
    }
    
    // Filtro por período
    if (periodo !== 'todos') {
      const hoje = moment().startOf('day');
      
      switch (periodo) {
        case 'hoje':
          query.dataHora = {
            $gte: hoje.toDate(),
            $lte: moment().endOf('day').toDate()
          };
          break;
        case 'amanha':
          const amanha = moment().add(1, 'day').startOf('day');
          query.dataHora = {
            $gte: amanha.toDate(),
            $lte: amanha.endOf('day').toDate()
          };
          break;
        case 'semana':
          query.dataHora = {
            $gte: moment().startOf('week').toDate(),
            $lte: moment().endOf('week').toDate()
          };
          break;
        case 'mes':
          query.dataHora = {
            $gte: moment().startOf('month').toDate(),
            $lte: moment().endOf('month').toDate()
          };
          break;
      }
    }
    
    // Filtro por data específica
    if (data) {
      const inicioData = moment(data).startOf('day').toDate();
      const fimData = moment(data).endOf('day').toDate();
      query.dataHora = { $gte: inicioData, $lte: fimData };
    }
    
    // Ordenação customizada: pendentes primeiro, depois confirmados, depois outros
    const agendamentos = await Agendamento.aggregate([
      { $match: query },
      {
        $addFields: {
          statusOrder: {
            $switch: {
              branches: [
                { case: { $eq: ['$status', 'pendente'] }, then: 1 },
                { case: { $eq: ['$status', 'confirmado'] }, then: 2 },
                { case: { $eq: ['$status', 'em_andamento'] }, then: 3 },
                { case: { $eq: ['$status', 'concluido'] }, then: 4 },
                { case: { $eq: ['$status', 'cancelado'] }, then: 5 },
                { case: { $eq: ['$status', 'nao_compareceu'] }, then: 6 }
              ],
              default: 7
            }
          }
        }
      },
      { $sort: { statusOrder: 1, dataHora: 1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit * 1 },
      {
        $lookup: {
          from: 'clientes',
          localField: 'cliente',
          foreignField: '_id',
          as: 'cliente'
        }
      },
      {
        $lookup: {
          from: 'servicos',
          localField: 'servico',
          foreignField: '_id',
          as: 'servico'
        }
      },
      {
        $unwind: '$cliente'
      },
      {
        $unwind: '$servico'
      },
      {
        $project: {
          statusOrder: 0
        }
      }
    ]);
    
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

// PATCH /api/admin/agendamentos/:id - Atualizar agendamento (admin)
router.patch('/agendamentos/:id', authMiddleware, async (req, res) => {
  try {
    const { status, observacoesInternas, motivoCancelamento } = req.body;
    
    const agendamento = await Agendamento.findByIdAndUpdate(
      req.params.id,
      {
        status,
        observacoesInternas,
        motivoCancelamento,
        ...(status === 'confirmado' && { dataConfirmacao: new Date() }),
        ...(status === 'cancelado' && { dataCancelamento: new Date() })
      },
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
      message: 'Agendamento atualizado com sucesso',
      data: agendamento
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao atualizar agendamento',
      error: error.message
    });
  }
});

// GET /api/admin/relatorios/receita - Relatório de receita
router.get('/relatorios/receita', authMiddleware, async (req, res) => {
  try {
    const { periodo = 'mes', ano, mes } = req.query;
    
    let dataInicio, dataFim;
    
    if (periodo === 'ano') {
      dataInicio = moment().year(ano || moment().year()).startOf('year');
      dataFim = moment().year(ano || moment().year()).endOf('year');
    } else {
      dataInicio = moment().year(ano || moment().year()).month((mes || moment().month())).startOf('month');
      dataFim = moment().year(ano || moment().year()).month((mes || moment().month())).endOf('month');
    }
    
    const receita = await Agendamento.aggregate([
      {
        $match: {
          dataHora: { $gte: dataInicio.toDate(), $lte: dataFim.toDate() },
          status: 'concluido'
        }
      },
      {
        $group: {
          _id: {
            dia: { $dayOfMonth: '$dataHora' },
            mes: { $month: '$dataHora' },
            ano: { $year: '$dataHora' }
          },
          receita: { $sum: '$preco' },
          agendamentos: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.ano': 1, '_id.mes': 1, '_id.dia': 1 }
      }
    ]);
    
    res.json({
      success: true,
      data: receita
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao gerar relatório de receita',
      error: error.message
    });
  }
});

module.exports = router;