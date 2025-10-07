const mongoose = require('mongoose');

const clienteSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: [true, 'Nome é obrigatório'],
    trim: true,
    minlength: [2, 'Nome deve ter pelo menos 2 caracteres'],
    maxlength: [100, 'Nome deve ter no máximo 100 caracteres']
  },
  telefone: {
    type: String,
    required: [true, 'Telefone é obrigatório'],
    unique: true,
    trim: true,
    match: [/^\(?\d{2}\)?[\s-]?\d{4,5}[\s-]?\d{4}$/, 'Formato de telefone inválido']
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email inválido']
  },
  dataNascimento: {
    type: Date
  },
  observacoes: {
    type: String,
    maxlength: [500, 'Observações devem ter no máximo 500 caracteres']
  },
  ativo: {
    type: Boolean,
    default: true
  },
  totalAgendamentos: {
    type: Number,
    default: 0
  },
  ultimoAgendamento: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual para formatar telefone
clienteSchema.virtual('telefoneFormatado').get(function() {
  if (!this.telefone) return '';
  const cleaned = this.telefone.replace(/\D/g, '');
  if (cleaned.length === 11) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
  } else if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  }
  return this.telefone;
});

// Middleware para limpar telefone antes de salvar
clienteSchema.pre('save', function(next) {
  if (this.telefone) {
    this.telefone = this.telefone.replace(/\D/g, '');
  }
  next();
});

// Método para buscar agendamentos do cliente
clienteSchema.methods.getAgendamentos = function() {
  return mongoose.model('Agendamento').find({ cliente: this._id });
};

module.exports = mongoose.model('Cliente', clienteSchema);