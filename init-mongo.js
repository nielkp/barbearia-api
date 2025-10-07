// Script de inicialização do MongoDB
db = db.getSiblingDB('barbearia_vaillant');

// Criar usuário para a aplicação
db.createUser({
  user: 'app_user',
  pwd: 'app_password',
  roles: [
    {
      role: 'readWrite',
      db: 'barbearia_vaillant'
    }
  ]
});

// Criar coleções iniciais
db.createCollection('clientes');
db.createCollection('servicos');
db.createCollection('agendamentos');
db.createCollection('admins');

// Inserir serviços padrão
db.servicos.insertMany([
  {
    nome: 'Corte Masculino',
    descricao: 'Corte de cabelo masculino tradicional',
    preco: 25.00,
    duracao: 30,
    ativo: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    nome: 'Barba',
    descricao: 'Aparar e modelar barba',
    preco: 20.00,
    duracao: 20,
    ativo: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    nome: 'Corte + Barba',
    descricao: 'Corte de cabelo + barba completo',
    preco: 40.00,
    duracao: 45,
    ativo: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    nome: 'Sobrancelha',
    descricao: 'Aparar e modelar sobrancelha',
    preco: 15.00,
    duracao: 15,
    ativo: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    nome: 'Lavagem',
    descricao: 'Lavagem e hidratação capilar',
    preco: 10.00,
    duracao: 15,
    ativo: true,
    createdAt: new Date(),
    updatedAt: new Date()
  }
]);

// Criar índices para otimização
db.clientes.createIndex({ telefone: 1 }, { unique: true });
db.agendamentos.createIndex({ dataHora: 1 });
db.agendamentos.createIndex({ cliente: 1 });
db.agendamentos.createIndex({ status: 1 });

print('✅ Banco de dados inicializado com sucesso!');