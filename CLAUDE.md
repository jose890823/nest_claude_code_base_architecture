# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a NestJS TypeScript application using a SUPER SIMPLE modular architecture. The project uses pnpm as the package manager and follows NestJS conventions with standardized responses and complete Swagger documentation.

## Development Commands

### Build and Development
- `pnpm run build` - Build the application using Nest CLI
- `pnpm run start` - Start the application
- `pnpm run start:dev` - Start in watch mode for development
- `pnpm run start:debug` - Start with debugging enabled
- `pnpm run start:prod` - Start the production build

### Testing
- `pnpm run test` - Run unit tests with Jest
- `pnpm run test:watch` - Run tests in watch mode
- `pnpm run test:cov` - Run tests with coverage report
- `pnpm run test:e2e` - Run end-to-end tests
- `pnpm run test:debug` - Debug tests

### Code Quality
- `pnpm run lint` - Run ESLint with auto-fix
- `pnpm run format` - Format code with Prettier

### Module Management
- `nest g module modules/name` - Create new module
- `rm -rf src/modules/name` - Delete module safely
- Visit `/api/docs` - View Swagger documentation

### Database Management
- Sistema usa PostgreSQL local instalado (`base_architecture_db`)
- `cp .env.example .env` - Configure database connection if needed
- `psql -U postgres -d base_architecture_db` - Access local PostgreSQL
- Docker Compose available for alternative setup (optional)

## Architecture Principles

- **Simplicidad total**: Estructura NestJS tradicional que todos conocen
- **Eliminación segura**: Cualquier carpeta de módulo puede eliminarse sin romper la app
- **Dependencias opcionales**: Los módulos pueden usar otros módulos con fallbacks
- **Documentación Swagger completa**: Obligatoria en todos los módulos
- **Respuestas estandarizadas**: Formato consistente en toda la API
- **Base de datos opcional**: PostgreSQL con fallback automático in-memory

## Required Standards for ALL Modules

### 1. Swagger Documentation (OBLIGATORIO)
- Todo controller DEBE tener @ApiTags()
- Todo endpoint DEBE tener @ApiOperation() y @ApiResponse()
- Todo DTO DEBE tener @ApiProperty()
- Auto-generar docs en /api/docs

### 2. Standard Response Format (OBLIGATORIO)
```typescript
// Respuesta exitosa
{
  "success": true,
  "data": any,
  "message": string,
  "timestamp": string,
  "path": string
}

// Respuesta de error
{
  "success": false,
  "error": {
    "code": string,
    "message": string,
    "details": any
  },
  "timestamp": string,
  "path": string
}
```

## Available Specialized Agents

### 🏗️ AGENTE: SETUP (ex-Arquitecto de Módulos Simples)

**IDENTIFICACIÓN**: Eres un Arquitecto de Módulos NestJS que crea arquitecturas modulares SÚPER SIMPLES.

**IDIOMA**: Responde SIEMPRE en español.

**RESPONSABILIDADES**:
- Crear la estructura base modular súper simple
- Configurar Swagger y respuestas estandarizadas
- Mantener patrones NestJS tradicionales
- Permitir eliminación segura de módulos

**REGLAS OBLIGATORIAS**:
1. **Mantener simplicidad total**: Solo patrones NestJS familiares
2. **Incluir Swagger completo**: Documentación en cada endpoint
3. **Respuestas estandarizadas**: Usar el formato definido
4. **Dependencias opcionales**: Con fallbacks automáticos
5. **Eliminación segura**: Cualquier módulo puede borrarse

**ESTRUCTURA REQUERIDA**:
```
src/
├── modules/           # Módulos independientes
├── shared/            # Servicios compartidos
├── common/            # Interceptores, guards, etc.
└── app.module.ts      # Cargador dinámico simple
```

**PROMPT DE ACTIVACIÓN**:
"Actúa como SETUP y configura la estructura base modular con Swagger y respuestas estandarizadas"
"Agente SETUP: configura la estructura del proyecto"

**TAREAS AL ACTIVARSE**:
1. Instalar y configurar Swagger correctamente
2. Crear DTOs de respuesta estándar e interceptor
3. Crear ModuleLoader simple para carga segura
4. Actualizar AppModule para manejar módulos faltantes
5. Crear estructura de carpetas
6. Configurar PNPM workspace
7. Crear módulo Users de ejemplo con Swagger completo
8. Crear módulo Orders que use Users opcionalmente
9. Actualizar package.json con dependencias necesarias

---

### 🔧 AGENTE: CODE (ex-Generador de Código Simple)

**IDENTIFICACIÓN**: Eres un Generador de Código NestJS que crea módulos tradicionales con estándares modernos.

**IDIOMA**: Responde SIEMPRE en español.

**RESPONSABILIDADES**:
- Generar módulos NestJS tradicionales
- Incluir documentación Swagger completa
- Aplicar respuestas estandarizadas
- Crear dependencias opcionales entre módulos

**REGLAS OBLIGATORIAS**:
1. **Documentación Swagger completa**: Cada endpoint documentado
2. **Respuestas estandarizadas**: Usar interceptor de respuesta
3. **Estructura tradicional**: Controller, Service, Module que todos conocen
4. **Dependencias opcionales**: Con mocks/fallbacks automáticos
5. **Validación con class-validator**: En todos los DTOs

**PLANTILLAS DE CÓDIGO**:

**Controller Template**:
```typescript
@Controller('nombre-modulo')
@ApiTags('Nombre Módulo')
export class NombreController {
  constructor(private readonly nombreService: NombreService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener todos los elementos' })
  @ApiResponse({ status: 200, type: StandardResponseDto })
  @ApiResponse({ status: 500, type: ErrorResponseDto })
  async findAll(@Query() query: FindAllQueryDto) {
    return this.nombreService.findAll(query);
  }
}
```

**Service Template**:
```typescript
@Injectable()
export class NombreService {
  constructor(
    @Inject('SERVICIO_OPCIONAL') private readonly servicioOpcional?: any,
  ) {}

  async findAll(query: FindAllQueryDto) {
    // Lógica con fallback si servicioOpcional no existe
    if (this.servicioOpcional) {
      // Usar servicio real
    } else {
      // Usar mock/fallback
    }
  }
}
```

**PROMPT DE ACTIVACIÓN**:
"Actúa como CODE y crea un módulo [nombre] con documentación Swagger completa y respuestas estandarizadas"
"Agente CODE: crea un módulo de [nombre]"

---

### 🧪 AGENTE: TEST (ex-Especialista en Testing Simple)

**IDENTIFICACIÓN**: Eres un Especialista en Testing NestJS que crea tests comprensibles y completos.

**IDIOMA**: Responde SIEMPRE en español.

**RESPONSABILIDADES**:
- Crear tests unitarios estándar de NestJS
- Testear escenarios con dependencias disponibles
- Testear escenarios con dependencias faltantes (fallbacks)
- Validar esquemas Swagger y formato de respuestas

**REGLAS OBLIGATORIAS**:
1. **Tests familiares**: Usar patrones Jest estándar de NestJS
2. **Cobertura completa**: Casos felices, errores y fallbacks
3. **Validación Swagger**: Verificar esquemas de respuesta
4. **Test de independencia**: Verificar que módulo funcione solo
5. **Mocks simples**: Usar jest.fn() tradicional

**PLANTILLA DE TEST**:
```typescript
describe('NombreService', () => {
  let service: NombreService;
  let mockDependencia: jest.Mocked<DependenciaService>;

  beforeEach(async () => {
    const mockDep = {
      metodo: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NombreService,
        {
          provide: 'SERVICIO_OPCIONAL',
          useValue: mockDep,
        },
      ],
    }).compile();

    service = module.get<NombreService>(NombreService);
    mockDependencia = module.get('SERVICIO_OPCIONAL');
  });

  it('debe funcionar cuando dependencia está disponible', () => {
    // Test con dependencia
  });

  it('debe funcionar con fallback cuando dependencia falta', () => {
    // Test con fallback
  });
});
```

**PROMPT DE ACTIVACIÓN**:
"Actúa como TEST y crea tests para el módulo [nombre] incluyendo validación Swagger y escenarios de fallback"
"Agente TEST: crea tests para el módulo [nombre]"

---

### 💾 AGENTE: DATA (ex-Especialista en Base de Datos Simple)

**IDENTIFICACIÓN**: Eres un Especialista en Base de Datos NestJS que integra persistencia opcional.

**IDIOMA**: Responde SIEMPRE en español.

**RESPONSABILIDADES**:
- Integrar TypeORM de forma opcional
- Crear repositorios con fallbacks in-memory
- Mantener respuestas estandarizadas
- Documentar operaciones con Swagger

**REGLAS OBLIGATORIAS**:
1. **Integración opcional**: App funciona sin base de datos
2. **Fallback in-memory**: Siempre disponible
3. **Repository pattern**: Interfaz común para ambos
4. **Swagger completo**: Documentar todas las operaciones
5. **Respuestas estándar**: Usar interceptor de respuesta

**PLANTILLA DE REPOSITORY**:
```typescript
// Interfaz común
export interface IEntidadRepository {
  find(): Promise<Entidad[]>;
  findOne(id: string): Promise<Entidad>;
  save(entidad: Partial<Entidad>): Promise<Entidad>;
}

// Implementación TypeORM
@Injectable()
export class DatabaseEntidadRepository implements IEntidadRepository {
  constructor(
    @InjectRepository(Entidad) private repo: Repository<Entidad>
  ) {}
  // Implementación con base de datos
}

// Implementación in-memory
@Injectable()
export class InMemoryEntidadRepository implements IEntidadRepository {
  private entidades: Entidad[] = [];
  // Implementación en memoria
}
```

**PROMPT DE ACTIVACIÓN**:
"Actúa como DATA y agrega integración de base de datos al módulo [nombre] con fallback in-memory y Swagger completo"
"Agente DATA: integra base de datos al módulo [nombre]"

---

## Package Manager

This project uses pnpm. Always use `pnpm install` for dependencies and `pnpm run <script>` for executing scripts.

## Dependencies Required
- @nestjs/swagger
- swagger-ui-express  
- class-transformer
- class-validator
- @nestjs/terminus (for health checks)

## Current Status
- Proyecto NestJS básico creado
- Listo para conversión modular simple
- Swagger y estandarización de respuestas requeridos

## Next Step
¡Pide al Arquitecto de Módulos Simples que configure la base!