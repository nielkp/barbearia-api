const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: [true, 'Nome é obrigatório'],
    trim: true,
    minlength: [2, 'Nome deve ter pelo menos 2 caracteres'],
    maxlength: [100, 'Nome deve ter no máximo 100 caracteres']
  },
  email: {
    type: String,
    required: [true, 'Email é obrigatório'],
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email inválido']
  },
  senha: {
    type: String,
    required: [true, 'Senha é obrigatória'],
    minlength: [6, 'Senha deve ter pelo menos 6 caracteres'],
    select: false // Não incluir senha nas consultas por padrão
  },
  role: {
    type: String,
    enum: ['admin', 'barbeiro', 'gerente'],
    default: 'barbeiro'
  },
  ativo: {
    type: Boolean,
    default: true
  },
  ultimoLogin: {
    type: Date
  },
  tentativasLogin: {
    type: Number,
    default: 0
  },
  bloqueadoAte: {
    type: Date
  },
  configuracoes: {
    notificacoes: {
      email: {
        type: Boolean,
        default: true
      },
      novoAgendamento: {
        type: Boolean,
        default: true
      },
      cancelamento: {
        type: Boolean,
        default: true
      }
    },
    tema: {
      type: String,
      enum: ['claro', 'escuro'],
      default: 'claro'
    }
  }
}, {
  timestamps: true,
  toJSON: { 
    virtuals: true,
    transform: function(doc, ret) {
      delete ret.senha;
      return ret;
    }
  },
  toObject: { virtuals: true }
});

// Virtual para verificar se está bloqueado
adminSchema.virtual('estaBloqueado').get(function() {
  return this.bloqueadoAte && this.bloqueadoAte > new Date();
});

// Middleware para hash da senha antes de salvar
adminSchema.pre('save', async function(next) {
  // Só fazer hash se a senha foi modificada
  if (!this.isModified('senha')) return next();
  
  try {
    // Hash da senha com salt de 12
    this.senha = await bcrypt.hash(this.senha, 12);
    next();
  } catch (error) {
    next(error);
  }
});

// Método para verificar senha
adminSchema.methods.verificarSenha = async function(senhaCandidata) {
  return await bcrypt.compare(senhaCandidata, this.senha);
};

// Método para registrar tentativa de login
adminSchema.methods.registrarTentativaLogin = async function(sucesso) {
  if (sucesso) {
    this.tentativasLogin = 0;
    this.ultimoLogin = new Date();
    this.bloqueadoAte = undefined;
  } else {
    this.tentativasLogin += 1;
    
    // Bloquear após 5 tentativas falhadas
    if (this.tentativasLogin >= 5) {
      this.bloqueadoAte = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos
    }
  }
  
  return await this.save();
};

// Método para resetar senha
adminSchema.methods.resetarSenha = async function(novaSenha) {
  this.senha = novaSenha;
  this.tentativasLogin = 0;
  this.bloqueadoAte = undefined;
  return await this.save();
};

// Método estático para criar admin padrão
adminSchema.statics.criarAdminPadrao = async function() {
  const adminExistente = await this.findOne({ email: 'admin@knaip.com' });
  
  if (!adminExistente) {
    const adminPadrao = new this({
      nome: 'Administrador',
      email: 'admin@knaip.com',
      senha: 'Senha@123',
      role: 'admin'
    });
    
    await adminPadrao.save();
    console.log('✅ Admin padrão criado: admin@knaip.com / Senha@123');
  }
};

// Método estático para buscar admins ativos
adminSchema.statics.findAtivos = function() {
  return this.find({ ativo: true }).select('-senha');
};

module.exports = mongoose.model('Admin', adminSchema);