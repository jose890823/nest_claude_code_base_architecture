import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { FindAllUsersDto } from './dto/find-all-users.dto';
import { User } from './entities/user.entity';
import {
  StandardResponseDto,
  ErrorResponseDto,
} from '../../common/dto/standard-response.dto';

@Controller('users')
@ApiTags('Users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear nuevo usuario',
    description:
      'Crea un nuevo usuario en el sistema con los datos proporcionados. El email debe ser único.',
  })
  @ApiResponse({
    status: 201,
    description: 'Usuario creado exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Juan Pérez',
          email: 'juan.perez@example.com',
          role: 'Developer',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
        message: 'Usuario creado exitosamente',
        timestamp: '2024-01-01T00:00:00.000Z',
        path: '/users',
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Datos de entrada inválidos',
    type: ErrorResponseDto,
  })
  @ApiConflictResponse({
    description: 'Email ya existe en el sistema',
    type: ErrorResponseDto,
  })
  async create(@Body() createUserDto: CreateUserDto) {
    const user = await this.usersService.create(createUserDto);
    return { data: user, message: 'Usuario creado exitosamente' };
  }

  @Get()
  @ApiOperation({
    summary: 'Obtener todos los usuarios',
    description:
      'Obtiene una lista paginada de usuarios con filtros opcionales de búsqueda y rol.',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Buscar por nombre (búsqueda parcial)',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    description: 'Filtrar por rol específico',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Número de página (por defecto: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Elementos por página (por defecto: 10, máximo: 100)',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de usuarios obtenida exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          users: [
            {
              id: '1',
              name: 'Juan Pérez',
              email: 'juan.perez@example.com',
              role: 'Developer',
              createdAt: '2024-01-01T00:00:00.000Z',
              updatedAt: '2024-01-01T00:00:00.000Z',
            },
          ],
          total: 25,
          page: 1,
          limit: 10,
          totalPages: 3,
        },
        message: 'Usuarios obtenidos exitosamente',
        timestamp: '2024-01-01T00:00:00.000Z',
        path: '/users',
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Parámetros de consulta inválidos',
    type: ErrorResponseDto,
  })
  async findAll(@Query() query: FindAllUsersDto) {
    const result = await this.usersService.findAll(query);
    return {
      data: result,
      message: `Se encontraron ${result.total} usuario(s)`,
    };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Obtener usuario por ID',
    description:
      'Obtiene los detalles de un usuario específico mediante su identificador único.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID único del usuario',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiResponse({
    status: 200,
    description: 'Usuario encontrado exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Juan Pérez',
          email: 'juan.perez@example.com',
          role: 'Developer',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
        message: 'Usuario encontrado exitosamente',
        timestamp: '2024-01-01T00:00:00.000Z',
        path: '/users/123e4567-e89b-12d3-a456-426614174000',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Usuario no encontrado',
    type: ErrorResponseDto,
  })
  async findOne(@Param('id') id: string) {
    const user = await this.usersService.findOne(id);
    return { data: user, message: 'Usuario encontrado exitosamente' };
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar usuario',
    description:
      'Actualiza parcialmente los datos de un usuario existente. Solo se actualizarán los campos proporcionados.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID único del usuario a actualizar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiResponse({
    status: 200,
    description: 'Usuario actualizado exitosamente',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Juan Carlos Pérez',
          email: 'juan.carlos@example.com',
          role: 'Senior Developer',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-15T10:30:00.000Z',
        },
        message: 'Usuario actualizado exitosamente',
        timestamp: '2024-01-15T10:30:00.000Z',
        path: '/users/123e4567-e89b-12d3-a456-426614174000',
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Datos de entrada inválidos',
    type: ErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Usuario no encontrado',
    type: ErrorResponseDto,
  })
  @ApiConflictResponse({
    description: 'Email ya existe en el sistema',
    type: ErrorResponseDto,
  })
  async update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    const user = await this.usersService.update(id, updateUserDto);
    return { data: user, message: 'Usuario actualizado exitosamente' };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Eliminar usuario',
    description:
      'Elimina permanentemente un usuario del sistema. Esta acción no puede deshacerse.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID único del usuario a eliminar',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiResponse({
    status: 204,
    description: 'Usuario eliminado exitosamente (sin contenido)',
  })
  @ApiNotFoundResponse({
    description: 'Usuario no encontrado',
    type: ErrorResponseDto,
  })
  async remove(@Param('id') id: string) {
    await this.usersService.remove(id);
    return { message: 'Usuario eliminado exitosamente' };
  }

  @Get('search/by-email/:email')
  @ApiOperation({
    summary: 'Buscar usuario por email',
    description:
      'Busca un usuario específico mediante su dirección de correo electrónico.',
  })
  @ApiParam({
    name: 'email',
    description: 'Dirección de email del usuario',
    example: 'juan.perez@example.com',
  })
  @ApiResponse({
    status: 200,
    description: 'Búsqueda completada',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Juan Pérez',
          email: 'juan.perez@example.com',
          role: 'Developer',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
        message: 'Usuario encontrado por email',
        timestamp: '2024-01-01T00:00:00.000Z',
        path: '/users/search/by-email/juan.perez@example.com',
      },
    },
  })
  async findByEmail(@Param('email') email: string) {
    const user = await this.usersService.findByEmail(email);
    return {
      data: user,
      message: user
        ? 'Usuario encontrado por email'
        : 'No se encontró usuario con este email',
    };
  }

  @Get('filter/by-role/:role')
  @ApiOperation({
    summary: 'Filtrar usuarios por rol',
    description: 'Obtiene todos los usuarios que tienen un rol específico.',
  })
  @ApiParam({
    name: 'role',
    description: 'Rol a filtrar',
    example: 'Developer',
  })
  @ApiResponse({
    status: 200,
    description: 'Usuarios filtrados por rol',
    type: StandardResponseDto,
    schema: {
      example: {
        success: true,
        data: [
          {
            id: '1',
            name: 'Juan Pérez',
            email: 'juan.perez@example.com',
            role: 'Developer',
            createdAt: '2024-01-01T00:00:00.000Z',
            updatedAt: '2024-01-01T00:00:00.000Z',
          },
        ],
        message: 'Se encontraron 1 usuario(s) con el rol Developer',
        timestamp: '2024-01-01T00:00:00.000Z',
        path: '/users/filter/by-role/Developer',
      },
    },
  })
  async findByRole(@Param('role') role: string) {
    const users = await this.usersService.findByRole(role);
    return {
      data: users,
      message: `Se encontraron ${users.length} usuario(s) con el rol ${role}`,
    };
  }
}
