const express = require('express');
const { body, validationResult } = require('express-validator');
const Cliente = require('../models/Cliente');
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

// Validações para cliente
const clienteValidation = [
  body('nome')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Nome deve ter entre 2 e 100 caracteres'),
  body('telefone')
    .trim()
    .matches(/^\(?\d{2}\)?[\s-]?\d{4,5}[\s-]?\d{4}$/)
    .withMessage('Formato de telefone inválido'),
  body('email')
    .optional()
    .isEmail()
    .withMessage('Email inválido'),
  body('observacoes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Observações devem ter no máximo 500 caracteres')
];

// GET /api/clientes - Listar todos os clientes
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, search = '', ativo } = req.query;
    
    const query = {};
    
    // Filtro por status ativo
    if (ativo !== undefined) {
      query.ativo = ativo === 'true';
    }
    
    // Busca por nome ou telefone
    if (search) {
      query.$or = [
        { nome: { $regex: search, $options: 'i' } },
        { telefone: { $regex: search, $options: 'i' } }
      ];
    }
    
    const clientes = await Cliente.find(query)
      .sort({ nome: 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();
    
    const total = await Cliente.countDocuments(query);
    
    res.json({
      success: true,
      data: clientes,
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
      message: 'Erro ao buscar clientes',
      error: error.message
    });
  }
});

// GET /api/clientes/:id - Buscar cliente por ID
router.get('/:id', async (req, res) => {
  try {
    const cliente = await Cliente.findById(req.params.id);
    
    if (!cliente) {
      return res.status(404).json({
        success: false,
        message: 'Cliente não encontrado'
      });
    }
    
    res.json({
      success: true,
      data: cliente
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar cliente',
      error: error.message
    });
  }
});

// POST /api/clientes - Criar novo cliente
router.post('/', clienteValidation, handleValidationErrors, async (req, res) => {
  try {
    const { nome, telefone, email, dataNascimento, observacoes } = req.body;
    
    // Verificar se já existe cliente com este telefone
    const clienteExistente = await Cliente.findOne({ telefone: telefone.replace(/\D/g, '') });
    if (clienteExistente) {
      return res.status(400).json({
        success: false,
        message: 'Já existe um cliente com este telefone'
      });
    }
    
    const cliente = new Cliente({
      nome,
      telefone,
      email,
      dataNascimento,
      observacoes
    });
    
    await cliente.save();
    
    res.status(201).json({
      success: true,
      message: 'Cliente criado com sucesso',
      data: cliente
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao criar cliente',
      error: error.message
    });
  }
});

// PUT /api/clientes/:id - Atualizar cliente
router.put('/:id', clienteValidation, handleValidationErrors, async (req, res) => {
  try {
    const { nome, telefone, email, dataNascimento, observacoes } = req.body;
    
    // Verificar se já existe outro cliente com este telefone
    const clienteExistente = await Cliente.findOne({ 
      telefone: telefone.replace(/\D/g, ''),
      _id: { $ne: req.params.id }
    });
    
    if (clienteExistente) {
      return res.status(400).json({
        success: false,
        message: 'Já existe outro cliente com este telefone'
      });
    }
    
    const cliente = await Cliente.findByIdAndUpdate(
      req.params.id,
      { nome, telefone, email, dataNascimento, observacoes },
      { new: true, runValidators: true }
    );
    
    if (!cliente) {
      return res.status(404).json({
        success: false,
        message: 'Cliente não encontrado'
      });
    }
    
    res.json({
      success: true,
      message: 'Cliente atualizado com sucesso',
      data: cliente
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao atualizar cliente',
      error: error.message
    });
  }
});

// DELETE /api/clientes/:id - Desativar cliente (soft delete)
router.delete('/:id', async (req, res) => {
  try {
    const cliente = await Cliente.findByIdAndUpdate(
      req.params.id,
      { ativo: false },
      { new: true }
    );
    
    if (!cliente) {
      return res.status(404).json({
        success: false,
        message: 'Cliente não encontrado'
      });
    }
    
    res.json({
      success: true,
      message: 'Cliente desativado com sucesso',
      data: cliente
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao desativar cliente',
      error: error.message
    });
  }
});

// POST /api/clientes/buscar-por-telefone - Buscar cliente por telefone
router.post('/buscar-por-telefone', async (req, res) => {
  try {
    const { telefone } = req.body;
    
    if (!telefone) {
      return res.status(400).json({
        success: false,
        message: 'Telefone é obrigatório'
      });
    }
    
    const telefoneLimpo = telefone.replace(/\D/g, '');
    const cliente = await Cliente.findOne({ telefone: telefoneLimpo });
    
    if (!cliente) {
      return res.status(404).json({
        success: false,
        message: 'Cliente não encontrado'
      });
    }
    
    res.json({
      success: true,
      data: cliente
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar cliente',
      error: error.message
    });
  }
});

module.exports = router;