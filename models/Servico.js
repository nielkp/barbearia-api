const mongoose = require('mongoose');

const servicoSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: [true, 'Nome do serviço é obrigatório'],
    trim: true,
    unique: true,
    minlength: [2, 'Nome deve ter pelo menos 2 caracteres'],
    maxlength: [100, 'Nome deve ter no máximo 100 caracteres']
  },
  descricao: {
    type: String,
    required: [true, 'Descrição é obrigatória'],
    trim: true,
    maxlength: [500, 'Descrição deve ter no máximo 500 caracteres']
  },
  preco: {
    type: Number,
    required: [true, 'Preço é obrigatório'],
    min: [0, 'Preço deve ser maior que zero']
  },
  duracao: {
    type: Number,
    required: [true, 'Duração é obrigatória'],
    min: [5, 'Duração mínima é 5 minutos'],
    max: [240, 'Duração máxima é 240 minutos']
  },
  categoria: {
    type: String,
    enum: ['corte', 'barba', 'sobrancelha', 'tratamento', 'combo'],
    default: 'corte'
  },
  ativo: {
    type: Boolean,
    default: true
  },
  ordem: {
    type: Number,
    default: 0
  },
  imagem: {
    type: String,
    trim: true
  },
  promocao: {
    ativa: {
      type: Boolean,
      default: false
    },
    precoPromocional: {
      type: Number,
      min: [0, 'Preço promocional deve ser maior que zero']
    },
    dataInicio: Date,
    dataFim: Date
  },
  totalAgendamentos: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual para preço formatado
servicoSchema.virtual('precoFormatado').get(function() {
  return `R$ ${this.preco.toFixed(2).replace('.', ',')}`;
});

// Virtual para duração formatada
servicoSchema.virtual('duracaoFormatada').get(function() {
  const horas = Math.floor(this.duracao / 60);
  const minutos = this.duracao % 60;
  
  if (horas > 0) {
    return minutos > 0 ? `${horas}h ${minutos}min` : `${horas}h`;
  }
  return `${minutos}min`;
});

// Virtual para verificar se está em promoção
servicoSchema.virtual('emPromocao').get(function() {
  if (!this.promocao.ativa) return false;
  
  const agora = new Date();
  const inicio = this.promocao.dataInicio;
  const fim = this.promocao.dataFim;
  
  return (!inicio || agora >= inicio) && (!fim || agora <= fim);
});

// Virtual para preço atual (considerando promoção)
servicoSchema.virtual('precoAtual').get(function() {
  return this.emPromocao ? this.promocao.precoPromocional : this.preco;
});

// Método estático para buscar serviços ativos
servicoSchema.statics.findAtivos = function() {
  return this.find({ ativo: true }).sort({ ordem: 1, nome: 1 });
};

// Método para incrementar contador de agendamentos
servicoSchema.methods.incrementarAgendamentos = function() {
  this.totalAgendamentos += 1;
  return this.save();
};

module.exports = mongoose.model('Servico', servicoSchema);