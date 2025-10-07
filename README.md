# Backend - Barbearia Knaip

Backend do sistema de agendamento desenvolvido em Node.js com Express e MongoDB.

## 🚀 Tecnologias

- Node.js + Express
- MongoDB + Mongoose
- JWT para autenticação
- bcrypt para senhas

## 🔧 Instalação

1. **Instale as dependências:**
   ```bash
   cd backend
   npm install
   ```

2. **Configure o arquivo .env:**
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/barbearia_knaip
   JWT_SECRET=sua_chave_secreta_aqui
   FRONTEND_URL=http://localhost:5173
   ```

3. **Inicie o MongoDB:**
   ```bash
   docker-compose up -d mongodb
   ```

4. **Inicie o servidor:**
   ```bash
   npm run dev
   ```

## 📁 Estrutura

```
backend/
├── models/          # Modelos MongoDB
├── routes/          # Rotas da API
├── server.js        # Arquivo principal
└── .env            # Variáveis de ambiente
```

## 🔗 API Principal

- **Agendamentos**: `/api/agendamentos`
- **Serviços**: `/api/servicos`
- **Admin**: `/api/admin`

## 🔐 Login Admin

```
Email: admin@knaip.com
Senha: Senha@123
```

## 🐳 Docker

```bash
docker-compose up -d
```
