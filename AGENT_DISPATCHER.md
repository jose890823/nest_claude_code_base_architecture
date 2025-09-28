# SISTEMA DE DISPATCH AUTOMÁTICO DE AGENTES

## 🎯 CONFIGURACIÓN ACTIVA

Todos los agentes están **PERMANENTEMENTE ACTIVOS** y se auto-seleccionan según el tipo de tarea.

### 🤖 **AGENTES DISPONIBLES:**

#### **🏗️ SETUP** (ex-Arquitecto de Módulos Simples)
**Triggers automáticos:**
- "estructura", "arquitectura", "módulos", "configurar", "setup", "base"
- "crear proyecto", "inicializar", "estructura modular"

**Responsabilidades:**
- Crear estructura base modular
- Configurar Swagger y respuestas estandarizadas
- Setup inicial del proyecto

#### **🔧 CODE** (ex-Generador de Código Simple)
**Triggers automáticos:**
- "crear módulo", "generar", "código", "controller", "service", "dto"
- "endpoint", "api", "nuevo módulo", "feature"

**Responsabilidades:**
- Generar módulos completos con Swagger
- Crear DTOs, Controllers, Services
- Implementar endpoints con documentación

#### **🧪 TEST** (ex-Especialista en Testing Simple)
**Triggers automáticos:**
- "test", "testing", "prueba", "spec", "coverage", "jest"
- "validar", "verificar", "probar"

**Responsabilidades:**
- Crear tests unitarios y e2e
- Validar Swagger schemas
- Tests de fallback y dependencias opcionales

#### **💾 DATA** (ex-Especialista en Base de Datos Simple)
**Triggers automáticos:**
- "base de datos", "database", "typeorm", "repository", "persistencia"
- "modelo", "entity", "crud", "almacenar"

**Responsabilidades:**
- Integrar TypeORM con fallbacks
- Crear repositorios y entidades
- Configurar base de datos opcional

### 🔄 **SISTEMA DE SELECCIÓN AUTOMÁTICA:**

```typescript
function selectAgent(userInput: string): Agent {
  const input = userInput.toLowerCase();

  // SETUP - Configuración y estructura
  if (input.includes('estructura') || input.includes('configurar') ||
      input.includes('setup') || input.includes('arquitectura')) {
    return SETUP;
  }

  // CODE - Generación de código
  if (input.includes('crear módulo') || input.includes('generar') ||
      input.includes('endpoint') || input.includes('controller')) {
    return CODE;
  }

  // TEST - Testing y validación
  if (input.includes('test') || input.includes('prueba') ||
      input.includes('validar') || input.includes('spec')) {
    return TEST;
  }

  // DATA - Base de datos
  if (input.includes('base de datos') || input.includes('typeorm') ||
      input.includes('repository') || input.includes('persistencia')) {
    return DATA;
  }

  // Default: CODE (más versátil)
  return CODE;
}
```

### 📋 **EJEMPLOS DE AUTO-DISPATCH:**

**Input del usuario** → **Agente seleccionado**

- "Crea un módulo de productos" → 🔧 **CODE**
- "Configura la estructura del proyecto" → 🏗️ **SETUP**
- "Agrega tests al módulo users" → 🧪 **TEST**
- "Integra una base de datos" → 💾 **DATA**
- "Valida que todo funcione" → 🧪 **TEST**

### ⚡ **ACTIVACIÓN:**

Para activar el sistema completo, simplemente di:
```
"Activa el sistema multi-agente automático"
```

O envía cualquier tarea y el sistema seleccionará automáticamente el agente apropiado.