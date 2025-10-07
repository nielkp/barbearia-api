const mongoose = require('mongoose');
const moment = require('moment');

const agendamentoSchema = new mongoose.Schema({
  cliente: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cliente',
    required: [true, 'Cliente é obrigatório']
  },
  servico: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Servico',
    required: [true, 'Serviço é obrigatório']
  },
  dataHora: {
    type: Date,
    required: [true, 'Data e hora são obrigatórias'],
    validate: {
      validator: function(value) {
        return value > new Date();
      },
      message: 'Data e hora devem ser futuras'
    }
  },
  status: {
    type: String,
    enum: ['pendente', 'confirmado', 'em_andamento', 'concluido', 'cancelado', 'nao_compareceu'],
    default: 'pendente'
  },
  preco: {
    type: Number,
    required: [true, 'Preço é obrigatório'],
    min: [0, 'Preço deve ser maior que zero']
  },
  duracao: {
    type: Number,
    required: [true, 'Duração é obrigatória'],
    min: [5, 'Duração mínima é 5 minutos']
  },
  observacoes: {
    type: String,
    maxlength: [500, 'Observações devem ter no máximo 500 caracteres']
  },
  observacoesInternas: {
    type: String,
    maxlength: [500, 'Observações internas devem ter no máximo 500 caracteres']
  },
  dataConfirmacao: Date,
  dataCancelamento: Date,
  motivoCancelamento: {
    type: String,
    maxlength: [200, 'Motivo do cancelamento deve ter no máximo 200 caracteres']
  },
  lembrete: {
    enviado: {
      type: Boolean,
      default: false
    },
    dataEnvio: Date
  },
  avaliacao: {
    nota: {
      type: Number,
      min: 1,
      max: 5
    },
    comentario: {
      type: String,
      maxlength: [300, 'Comentário deve ter no máximo 300 caracteres']
    },
    data: Date
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Índices para otimização
agendamentoSchema.index({ dataHora: 1 });
agendamentoSchema.index({ cliente: 1, dataHora: -1 });
agendamentoSchema.index({ status: 1, dataHora: 1 });

// Virtual para data formatada
agendamentoSchema.virtual('dataFormatada').get(function() {
  return moment(this.dataHora).format('DD/MM/YYYY');
});

// Virtual para hora formatada
agendamentoSchema.virtual('horaFormatada').get(function() {
  return moment(this.dataHora).format('HH:mm');
});

// Virtual para data e hora formatadas
agendamentoSchema.virtual('dataHoraFormatada').get(function() {
  return moment(this.dataHora).format('DD/MM/YYYY [às] HH:mm');
});

// Virtual para verificar se pode ser cancelado
agendamentoSchema.virtual('podeCancelar').get(function() {
  const agora = new Date();
  const duasHorasAntes = new Date(this.dataHora.getTime() - (2 * 60 * 60 * 1000));
  return agora < duasHorasAntes && ['pendente', 'confirmado'].includes(this.status);
});

// Virtual para verificar se está atrasado
agendamentoSchema.virtual('estaAtrasado').get(function() {
  const agora = new Date();
  return agora > this.dataHora && ['pendente', 'confirmado'].includes(this.status);
});

// Método estático para verificar disponibilidade
agendamentoSchema.statics.verificarDisponibilidade = async function(dataHora, duracao, agendamentoId = null) {
  const inicioAgendamento = new Date(dataHora);
  const fimAgendamento = new Date(inicioAgendamento.getTime() + (duracao * 60000));
  
  console.log(`🔍 Verificando disponibilidade para: ${inicioAgendamento.toISOString()} duração: ${duracao}`);
  console.log(`📅 Período solicitado: ${inicioAgendamento.toISOString()} até ${fimAgendamento.toISOString()}`);
  
  // Buscar todos os agendamentos ativos
  const agendamentosAtivos = await this.find({
    status: { $in: ['pendente', 'confirmado', 'em_andamento'] },
    ...(agendamentoId && { _id: { $ne: agendamentoId } })
  });
  
  console.log(`📋 Total de agendamentos ativos: ${agendamentosAtivos.length}`);
  
  // Verificar conflitos manualmente para melhor controle
  const conflitos = [];
  
  for (const agendamento of agendamentosAtivos) {
    const inicioExistente = new Date(agendamento.dataHora);
    const fimExistente = new Date(inicioExistente.getTime() + (agendamento.duracao * 60000));
    
    console.log(`🔍 Verificando agendamento: ${inicioExistente.toISOString()} até ${fimExistente.toISOString()}`);
    
    // Verificar se há sobreposição
    const haConflito = (
      // Novo agendamento começa durante um existente
      (inicioAgendamento >= inicioExistente && inicioAgendamento < fimExistente) ||
      // Novo agendamento termina durante um existente
      (fimAgendamento > inicioExistente && fimAgendamento <= fimExistente) ||
      // Novo agendamento engloba um existente
      (inicioAgendamento <= inicioExistente && fimAgendamento >= fimExistente)
    );
    
    if (haConflito) {
      conflitos.push(agendamento);
      console.log(`❌ CONFLITO DETECTADO com agendamento ${agendamento._id}`);
    } else {
      console.log(`✅ Sem conflito com agendamento ${agendamento._id}`);
    }
  }
  
  console.log(`⚠️ Conflitos encontrados: ${conflitos.length}`);
  conflitos.forEach(conflito => {
    console.log(`- Conflito: ${conflito.dataHora.toISOString()} Status: ${conflito.status}`);
  });
  
  return conflitos.length === 0;
};

// Método estático para buscar horários disponíveis
agendamentoSchema.statics.buscarHorariosDisponiveis = async function(data, duracao) {
  const horariosDisponiveis = [];
  // Configurar timezone brasileiro (UTC-3) - garantir que use a data correta
  // Usar a data diretamente como string se for string, ou formatar se for Date
  const dataStr = typeof data === 'string' ? data : moment(data).format('YYYY-MM-DD');
  const inicioTrabalho = moment(dataStr + ' 08:00', 'YYYY-MM-DD HH:mm').utcOffset(-3); // 08:00 BRT
  const fimTrabalho = moment(dataStr + ' 18:00', 'YYYY-MM-DD HH:mm').utcOffset(-3); // 18:00 BRT
  const intervalo = 30; // 30 minutos
  
  // Obter hora atual em BRT para filtrar horários passados
  const agora = moment().utcOffset(-3);
  const dataHoje = agora.format('YYYY-MM-DD');
  const isHoje = dataStr === dataHoje;
  
  // Ajustar fim do trabalho para considerar a duração do serviço
  const fimTrabalhoAjustado = fimTrabalho.clone().subtract(duracao, 'minutes');
  
  let horarioAtual = inicioTrabalho.clone();
  
  // Se for hoje, ajustar horário inicial para próximo horário disponível
  if (isHoje) {
    // Arredondar para o próximo intervalo de 30 minutos a partir da hora atual
    const minutosAtual = agora.minute();
    const proximoIntervalo = Math.ceil(minutosAtual / 30) * 30;
    const proximoHorario = agora.clone().minute(proximoIntervalo).second(0).millisecond(0);
    
    // Se passou de 60 minutos, avançar para próxima hora
    if (proximoIntervalo >= 60) {
      proximoHorario.add(1, 'hour').minute(0);
    }
    
    // Usar o maior entre o horário inicial de trabalho e o próximo horário disponível
    if (proximoHorario.isAfter(horarioAtual)) {
      horarioAtual = proximoHorario;
    }
  }
  
  while (horarioAtual.isBefore(fimTrabalhoAjustado)) {
    // Converter corretamente para UTC: usar o método utc() do moment
    const horarioUTC = horarioAtual.utc().toDate();
    const disponivel = await this.verificarDisponibilidade(horarioUTC, duracao);
    console.log(`📅 Horário ${horarioAtual.format('HH:mm')} BRT (UTC: ${horarioUTC.toISOString()}) - Disponível: ${disponivel}`);
    
    if (disponivel) {
      horariosDisponiveis.push({
        dataHora: horarioUTC, // Salvar em UTC
        hora: horarioAtual.format('HH:mm') // Exibir em horário local
      });
    }
    
    horarioAtual.add(intervalo, 'minutes');
  }
  
  return horariosDisponiveis;
};

// Middleware para validar data de agendamento
agendamentoSchema.pre('save', async function(next) {
  if (this.isNew || this.isModified('dataHora')) {
    // Verificar se é dia útil (segunda a sábado)
    const diaSemana = this.dataHora.getDay();
    if (diaSemana === 0) { // Domingo
      return next(new Error('Agendamentos não são permitidos aos domingos'));
    }
    
    // Verificar horário de funcionamento (converter UTC para BRT)
    const horaBRT = moment(this.dataHora).utcOffset(-3).hour();
    if (horaBRT < 8 || horaBRT >= 18) {
      return next(new Error('Agendamentos só são permitidos entre 08:00 e 18:00'));
    }
    
    // Verificar disponibilidade
    const disponivel = await this.constructor.verificarDisponibilidade(
      this.dataHora, 
      this.duracao, 
      this._id
    );
    
    if (!disponivel) {
      return next(new Error('Horário não disponível'));
    }
  }
  
  next();
});

// Middleware para popular dados relacionados
agendamentoSchema.pre(/^find/, function(next) {
  this.populate('cliente', 'nome telefone')
      .populate('servico', 'nome preco duracao');
  next();
});

module.exports = mongoose.model('Agendamento', agendamentoSchema);