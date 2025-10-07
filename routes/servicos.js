const express = require('express');
const { body, validationResult } = require('express-validator');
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

// Validações para serviço
const servicoValidation = [
  body('nome')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Nome deve ter entre 2 e 100 caracteres'),
  body('descricao')
    .trim()
    .isLength({ min: 5, max: 500 })
    .withMessage('Descrição deve ter entre 5 e 500 caracteres'),
  body('preco')
    .isFloat({ min: 0.01 })
    .withMessage('Preço deve ser maior que zero'),
  body('duracao')
    .isInt({ min: 5, max: 240 })
    .withMessage('Duração deve ser entre 5 e 240 minutos'),
  body('categoria')
    .optional()
    .isIn(['corte', 'barba', 'sobrancelha', 'tratamento', 'combo'])
    .withMessage('Categoria inválida')
];

// GET /api/servicos - Listar todos os serviços
router.get('/', async (req, res) => {
  try {
    const { ativo, categoria } = req.query;
    
    const query = {};
    
    // Filtro por status ativo
    if (ativo !== undefined) {
      query.ativo = ativo === 'true';
    }
    
    // Filtro por categoria
    if (categoria) {
      query.categoria = categoria;
    }
    
    const servicos = await Servico.find(query)
      .sort({ ordem: 1, nome: 1 });
    
    res.json({
      success: true,
      data: servicos
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar serviços',
      error: error.message
    });
  }
});

// GET /api/servicos/ativos - Listar apenas serviços ativos (para o frontend)
router.get('/ativos', async (req, res) => {
  try {
    const servicos = await Servico.findAtivos();
    
    res.json({
      success: true,
      data: servicos
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar serviços ativos',
      error: error.message
    });
  }
});

// GET /api/servicos/categorias - Listar categorias disponíveis
router.get('/categorias', async (req, res) => {
  try {
    const categorias = await Servico.distinct('categoria', { ativo: true });
    
    res.json({
      success: true,
      data: categorias
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar categorias',
      error: error.message
    });
  }
});

// GET /api/servicos/:id - Buscar serviço por ID
router.get('/:id', async (req, res) => {
  try {
    const servico = await Servico.findById(req.params.id);
    
    if (!servico) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado'
      });
    }
    
    res.json({
      success: true,
      data: servico
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar serviço',
      error: error.message
    });
  }
});

// POST /api/servicos - Criar novo serviço
router.post('/', servicoValidation, handleValidationErrors, async (req, res) => {
  try {
    const {
      nome,
      descricao,
      preco,
      duracao,
      categoria,
      ordem,
      imagem,
      promocao
    } = req.body;
    
    // Verificar se já existe serviço com este nome
    const servicoExistente = await Servico.findOne({ nome });
    if (servicoExistente) {
      return res.status(400).json({
        success: false,
        message: 'Já existe um serviço com este nome'
      });
    }
    
    const servico = new Servico({
      nome,
      descricao,
      preco,
      duracao,
      categoria,
      ordem,
      imagem,
      promocao
    });
    
    await servico.save();
    
    res.status(201).json({
      success: true,
      message: 'Serviço criado com sucesso',
      data: servico
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao criar serviço',
      error: error.message
    });
  }
});

// PUT /api/servicos/:id - Atualizar serviço
router.put('/:id', servicoValidation, handleValidationErrors, async (req, res) => {
  try {
    const {
      nome,
      descricao,
      preco,
      duracao,
      categoria,
      ordem,
      imagem,
      promocao
    } = req.body;
    
    // Verificar se já existe outro serviço com este nome
    const servicoExistente = await Servico.findOne({ 
      nome,
      _id: { $ne: req.params.id }
    });
    
    if (servicoExistente) {
      return res.status(400).json({
        success: false,
        message: 'Já existe outro serviço com este nome'
      });
    }
    
    const servico = await Servico.findByIdAndUpdate(
      req.params.id,
      {
        nome,
        descricao,
        preco,
        duracao,
        categoria,
        ordem,
        imagem,
        promocao
      },
      { new: true, runValidators: true }
    );
    
    if (!servico) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado'
      });
    }
    
    res.json({
      success: true,
      message: 'Serviço atualizado com sucesso',
      data: servico
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao atualizar serviço',
      error: error.message
    });
  }
});

// PATCH /api/servicos/:id/toggle - Ativar/Desativar serviço
router.patch('/:id/toggle', async (req, res) => {
  try {
    const servico = await Servico.findById(req.params.id);
    
    if (!servico) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado'
      });
    }
    
    servico.ativo = !servico.ativo;
    await servico.save();
    
    res.json({
      success: true,
      message: `Serviço ${servico.ativo ? 'ativado' : 'desativado'} com sucesso`,
      data: servico
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao alterar status do serviço',
      error: error.message
    });
  }
});

// DELETE /api/servicos/:id - Remover serviço (apenas se não houver agendamentos)
router.delete('/:id', async (req, res) => {
  try {
    const Agendamento = require('../models/Agendamento');
    
    // Verificar se existem agendamentos para este serviço
    const agendamentosExistentes = await Agendamento.countDocuments({
      servico: req.params.id
    });
    
    if (agendamentosExistentes > 0) {
      return res.status(400).json({
        success: false,
        message: 'Não é possível remover serviço com agendamentos existentes. Desative o serviço em vez disso.'
      });
    }
    
    const servico = await Servico.findByIdAndDelete(req.params.id);
    
    if (!servico) {
      return res.status(404).json({
        success: false,
        message: 'Serviço não encontrado'
      });
    }
    
    res.json({
      success: true,
      message: 'Serviço removido com sucesso'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao remover serviço',
      error: error.message
    });
  }
});

module.exports = router;