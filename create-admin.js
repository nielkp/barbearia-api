const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Importar o modelo Admin
const Admin = require('./models/Admin');

async function createAdmin() {
  try {
    // Conectar ao MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/barbearia_vaillant');
    console.log('✅ Conectado ao MongoDB');

    // Verificar se já existe um admin
    const existingAdmin = await Admin.findOne({ email: 'admin@knaip.com' });
    if (existingAdmin) {
      console.log('⚠️ Usuário admin já existe!');
      console.log('📧 Email: admin@knaip.com');
      console.log('🔑 Senha: Senha@123');
      process.exit(0);
    }

    // Criar hash da senha
    const senhaHash = await bcrypt.hash('Senha@123', 12);

    // Criar usuário admin
    const admin = new Admin({
      nome: 'Administrador Knaip',
      email: 'admin@knaip.com',
      senha: senhaHash,
      role: 'admin',
      ativo: true
    });

    // Salvar no banco
    await admin.save();
    
    console.log('✅ Usuário admin criado com sucesso!');
    console.log('📧 Email: admin@knaip.com');
    console.log('🔑 Senha: Senha@123');
    console.log('👤 Role: admin');
    
  } catch (error) {
    console.error('❌ Erro ao criar admin:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Conexão com MongoDB fechada');
  }
}

// Executar a função
createAdmin();