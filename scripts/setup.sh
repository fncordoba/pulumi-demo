#!/bin/bash

set -e

echo "🚀 Setting up Event-Driven Demo..."

# Verificar que Docker esté corriendo
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker no está corriendo. Por favor inicia Docker primero."
    exit 1
fi

# Levantar LocalStack
echo "📦 Levantando LocalStack..."
docker-compose up -d localstack

echo "⏳ Esperando a que LocalStack esté listo..."
sleep 10

# Verificar salud de LocalStack
until curl -f http://localhost:4566/_localstack/health > /dev/null 2>&1; do
    echo "⏳ Esperando LocalStack..."
    sleep 2
done

echo "✅ LocalStack está listo!"

# Configurar infraestructura con Pulumi
echo "🏗️ Configurando infraestructura con Pulumi..."
cd infra

if [ ! -d "node_modules" ]; then
    echo "📥 Instalando dependencias de Pulumi..."
    npm install
fi

if ! pulumi stack ls | grep -q "dev"; then
    echo "📝 Inicializando stack de Pulumi..."
    pulumi stack init dev
fi

echo "🚀 Aplicando infraestructura..."
pulumi up --yes

cd ..

echo "✅ ¡Setup completo! Ahora puedes ejecutar:"
echo "   docker-compose up -d"
echo ""
echo "Y luego simular un upload:"
echo "   curl -X POST http://localhost:3001/api/simulate-upload \\"
echo "     -H 'Content-Type: application/json' \\"
echo "     -d '{\"fileName\": \"clientes.csv\"}'"

